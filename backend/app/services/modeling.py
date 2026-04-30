from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import numpy as np
import pandas as pd
from sklearn.linear_model import ElasticNet
from sklearn.metrics import mean_absolute_error, r2_score
from sklearn.neural_network import MLPRegressor
from sklearn.preprocessing import StandardScaler

try:
    from xgboost import XGBRegressor
except ImportError:
    XGBRegressor = None

try:
    from lightgbm import LGBMRegressor
except ImportError:
    LGBMRegressor = None

try:
    from prophet import Prophet
except ImportError:
    Prophet = None

try:
    import torch
    import torch.nn as nn
except ImportError:
    torch = None
    nn = None


if nn is not None:
    class LSTMForecaster(nn.Module):  # type: ignore[misc]
        def __init__(self, feature_count: int) -> None:
            super().__init__()
            self.lstm = nn.LSTM(input_size=feature_count, hidden_size=32, batch_first=True)
            self.head = nn.Sequential(nn.Linear(32, 16), nn.ReLU(), nn.Linear(16, 1))

        def forward(self, x: torch.Tensor) -> torch.Tensor:
            output, _ = self.lstm(x)
            return self.head(output[:, -1, :])


@dataclass
class ModelResult:
    prediction_return: float
    model_scores: dict[str, float]
    confidence: float
    feature_importance: list[dict[str, Any]]
    diagnostics: dict[str, Any]


class EnsembleModelService:
    def train_and_predict(self, frame: pd.DataFrame, horizon_days: int) -> ModelResult:
        df = frame.copy().dropna().reset_index(drop=True)
        df["target_return"] = df["close"].shift(-horizon_days) / df["close"] - 1
        df = df.dropna().reset_index(drop=True)

        feature_columns = [
            "open",
            "high",
            "low",
            "close",
            "volume",
            "return_1d",
            "return_5d",
            "return_21d",
            "sma_10",
            "sma_20",
            "ema_12",
            "ema_26",
            "macd",
            "macd_signal",
            "rsi_14",
            "atr_14",
            "bb_width",
            "stoch_k",
            "stoch_d",
            "vol_zscore",
            "trend_strength",
            "momentum_score",
            "sentiment_score",
            "macro_score",
        ]

        model_frame = df[feature_columns + ["target_return"]].dropna()
        x = model_frame[feature_columns]
        y = model_frame["target_return"]

        if len(model_frame) < 80:
            baseline = float(y.tail(5).mean()) if not y.empty else 0.0
            return ModelResult(
                prediction_return=baseline,
                model_scores={"fallback_average": baseline},
                confidence=0.35,
                feature_importance=[],
                diagnostics={"warning": "insufficient_history"},
            )

        split_index = int(len(model_frame) * 0.8)
        x_train, x_test = x.iloc[:split_index], x.iloc[split_index:]
        y_train, y_test = y.iloc[:split_index], y.iloc[split_index:]

        scaler = StandardScaler()
        x_train_scaled = scaler.fit_transform(x_train)
        x_test_scaled = scaler.transform(x_test)
        x_latest_scaled = scaler.transform(x.tail(1))

        models: list[tuple[str, Any, bool]] = [
            ("elastic_net", ElasticNet(alpha=0.01, l1_ratio=0.2, max_iter=5000, random_state=42), True),
            (
                "mlp_regressor",
                MLPRegressor(hidden_layer_sizes=(64, 32), activation="relu", max_iter=700, random_state=42),
                True,
            ),
        ]

        if XGBRegressor is not None:
            models.append(
                (
                    "xgboost",
                    XGBRegressor(
                        n_estimators=220,
                        max_depth=4,
                        learning_rate=0.04,
                        subsample=0.9,
                        colsample_bytree=0.9,
                        objective="reg:squarederror",
                        random_state=42,
                    ),
                    False,
                )
            )

        if LGBMRegressor is not None:
            models.append(
                (
                    "lightgbm",
                    LGBMRegressor(
                        n_estimators=260,
                        max_depth=5,
                        learning_rate=0.03,
                        subsample=0.9,
                        colsample_bytree=0.8,
                        random_state=42,
                        verbose=-1,
                    ),
                    False,
                )
            )

        predictions: list[tuple[str, float, float, Any]] = []
        importance: list[dict[str, Any]] = []

        for name, model, use_scaled in models:
            train_x = x_train_scaled if use_scaled else x_train
            test_x = x_test_scaled if use_scaled else x_test
            latest_x = x_latest_scaled if use_scaled else x.tail(1)

            model.fit(train_x, y_train)
            test_pred = model.predict(test_x)
            mae = mean_absolute_error(y_test, test_pred)
            score = max(0.001, 1 / (mae + 1e-6))
            latest_prediction = float(model.predict(latest_x)[0])
            predictions.append((name, latest_prediction, score, model))

            if hasattr(model, "feature_importances_"):
                feature_values = list(model.feature_importances_)
                ranked = sorted(zip(feature_columns, feature_values), key=lambda item: item[1], reverse=True)[:6]
                importance.extend(
                    {"model": name, "feature": feature, "importance": round(float(value), 4)}
                    for feature, value in ranked
                )
            elif hasattr(model, "coef_"):
                coefs = np.abs(model.coef_)
                ranked = sorted(zip(feature_columns, coefs), key=lambda item: item[1], reverse=True)[:6]
                importance.extend(
                    {"model": name, "feature": feature, "importance": round(float(value), 4)}
                    for feature, value in ranked
                )

        if Prophet is not None:
            try:
                prophet_frame = df[["timestamp", "close"]].rename(columns={"timestamp": "ds", "close": "y"}).tail(220)
                prophet_model = Prophet(daily_seasonality=True, weekly_seasonality=True)
                prophet_model.fit(prophet_frame)
                future = prophet_model.make_future_dataframe(periods=horizon_days)
                forecast = prophet_model.predict(future)
                predicted_price = float(forecast.iloc[-1]["yhat"])
                current_price = float(df.iloc[-1]["close"])
                predicted_return = (predicted_price / current_price) - 1
                prophet_score = max(0.001, 1 / (np.std(forecast["yhat"].tail(horizon_days)) + 1e-6))
                predictions.append(("prophet", predicted_return, prophet_score, prophet_model))
            except Exception:
                pass

        if torch is not None and len(model_frame) >= 120:
            try:
                sequence_prediction, sequence_score = self._run_torch_sequence_model(
                    x=x.to_numpy(dtype=np.float32),
                    y=y.to_numpy(dtype=np.float32),
                )
                predictions.append(("torch_lstm", sequence_prediction, sequence_score, None))
            except Exception:
                pass

        weighted_sum = sum(pred * weight for _, pred, weight, _ in predictions)
        weight_total = sum(weight for _, _, weight, _ in predictions)
        ensemble_prediction = weighted_sum / weight_total
        confidence = min(0.92, max(0.28, weight_total / (weight_total + 8)))

        y_test_pred = np.repeat(ensemble_prediction, len(y_test))
        diagnostics = {
            "test_r2_proxy": round(float(r2_score(y_test, y_test_pred)), 4),
            "ensemble_members": [name for name, _, _, _ in predictions],
            "samples": len(model_frame),
        }

        return ModelResult(
            prediction_return=float(ensemble_prediction),
            model_scores={name: round(float(prediction), 5) for name, prediction, _, _ in predictions},
            confidence=round(float(confidence), 4),
            feature_importance=importance[:12],
            diagnostics=diagnostics,
        )

    def _run_torch_sequence_model(self, x: np.ndarray, y: np.ndarray) -> tuple[float, float]:
        feature_count = x.shape[1]
        window = 20
        sequences = []
        targets = []
        for idx in range(window, len(x)):
            sequences.append(x[idx - window : idx])
            targets.append(y[idx])

        seq_x = torch.tensor(np.array(sequences), dtype=torch.float32)
        seq_y = torch.tensor(np.array(targets), dtype=torch.float32).view(-1, 1)

        split_index = int(len(seq_x) * 0.8)
        train_x, test_x = seq_x[:split_index], seq_x[split_index:]
        train_y, test_y = seq_y[:split_index], seq_y[split_index:]

        model = LSTMForecaster(feature_count)
        optimizer = torch.optim.Adam(model.parameters(), lr=0.005)
        criterion = nn.MSELoss()

        for _ in range(25):
            optimizer.zero_grad()
            loss = criterion(model(train_x), train_y)
            loss.backward()
            optimizer.step()

        with torch.no_grad():
            latest_prediction = float(model(seq_x[-1:].clone()).item())
            mae = torch.mean(torch.abs(model(test_x) - test_y)).item()
            score = max(0.001, 1 / (mae + 1e-6))
        return latest_prediction, score


model_service = EnsembleModelService()
