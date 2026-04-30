# Rein Trading Intelligence

Professional local MVP for Rein Trading with:

- FastAPI backend for multi-asset analytics
- Ensemble forecasting with XGBoost, LightGBM, Prophet and neural fallback when available
- Technical indicators, macro news research and X sentiment layer
- Next.js + Tailwind multi-page dashboard
- Dark minimal trading workstation with TradingView-style charting
- 1-minute, 1-day, and 1-month prediction views
- Entry/exit guidance with stop, intraday target, day target, and month target
- 1-minute refreshable real-time panel for supported assets
- Visual backtesting in candlesticks with entry/exit markers
- Editable frontend watchlist
- Paper trading mode with operation history
- Local browser notifications for alerts
- SQLite by default for local boot, PostgreSQL ready through Docker Compose
- Public-data mode enabled by default, so you can test without paid or private keys
- Windows one-click launcher for backend + frontend without Docker

## One click on Windows

Double-click:

- [run-rein-trading.bat](</C:/Users/Renan R/Documents/Reron Enterprise/Features Code/TradingBot (v0.1)/run-rein-trading.bat>) to start everything
- [stop-rein-trading.bat](</C:/Users/Renan R/Documents/Reron Enterprise/Features Code/TradingBot (v0.1)/stop-rein-trading.bat>) to stop everything

What the launcher does:

- creates the backend virtualenv if needed
- installs backend dependencies if missing
- installs frontend dependencies if missing
- copies `.env` files from the examples if needed
- starts backend on `127.0.0.1:8000`
- starts frontend on `127.0.0.1:3000`
- opens the dashboard in your browser

Logs stay in `logs/`.

## New trading features

- Watchlist editor: `/markets`
- Alert center + paper trading: `/signals`
- Full trading desk by asset with backtest: `/markets/<SYMBOL>`

To receive local alerts, allow browser notifications when prompted.

## Local run

### 1. Backend

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
uvicorn app.main:app --reload --port 8000
```

### 2. Frontend

```powershell
cd frontend
npm install
Copy-Item .env.local.example .env.local
npm run dev
```

### 3. Open

- API docs: [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)
- Dashboard: [http://127.0.0.1:3000](http://127.0.0.1:3000)

## Notes

- `PUBLIC_DATA_ONLY=true` is the current default. In this mode, prices/news use public sources and X sentiment stays in explicit fallback mode.
- `X_BEARER_TOKEN` is optional. If you disable public-only mode and add a token, the app can switch to official X recent-search reads.
- `DATABASE_URL` defaults to SQLite so you can boot fast without PostgreSQL.
- `BTC/USDT` uses Binance public market data through CCXT. Crypto enrichment also uses CoinGecko public endpoints.
- `docker-compose.yml` is included if you want to switch to PostgreSQL-backed local execution.
