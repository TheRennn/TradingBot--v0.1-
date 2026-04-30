from __future__ import annotations

from collections import Counter
from datetime import UTC, datetime
from typing import Any

import feedparser
import httpx
from vaderSentiment.vaderSentiment import SentimentIntensityAnalyzer

from app.core.config import settings

analyzer = SentimentIntensityAnalyzer()

MACRO_FEEDS = {
    "Reuters Markets": "https://feeds.reuters.com/reuters/businessNews",
    "CNBC Markets": "https://www.cnbc.com/id/100003114/device/rss/rss.html",
    "Federal Reserve": "https://www.federalreserve.gov/feeds/press_monetary.xml",
}


class SentimentResearchService:
    def __init__(self) -> None:
        self.http = httpx.Client(timeout=10.0, follow_redirects=True)

    def score_text(self, text: str) -> float:
        return analyzer.polarity_scores(text)["compound"]

    def fetch_macro_news(self) -> dict[str, Any]:
        items: list[dict[str, Any]] = []
        scores: list[float] = []

        for source, url in MACRO_FEEDS.items():
            feed = feedparser.parse(url)
            for entry in feed.entries[:5]:
                title = entry.get("title", "")
                summary = entry.get("summary", "")
                score = self.score_text(f"{title}. {summary}")
                scores.append(score)
                items.append(
                    {
                        "source": source,
                        "title": title,
                        "summary": summary[:220],
                        "link": entry.get("link"),
                        "published": entry.get("published"),
                        "sentiment": score,
                    }
                )

        avg_score = round(sum(scores) / len(scores), 4) if scores else 0.0
        regime = "risk_on" if avg_score > 0.1 else "risk_off" if avg_score < -0.1 else "balanced"

        return {
            "score": avg_score,
            "regime": regime,
            "items": items[:12],
        }

    def fetch_x_sentiment(self, symbol: str, label: str) -> dict[str, Any]:
        if settings.public_data_only:
            return self._fallback_x_sentiment(symbol=symbol, label=label, reason="public_mode")

        if not settings.x_bearer_token:
            return self._fallback_x_sentiment(symbol=symbol, label=label, reason="missing_token")

        query = f'("{symbol}" OR "{label}") lang:en -is:retweet'
        headers = {"Authorization": f"Bearer {settings.x_bearer_token}"}
        params = {
            "query": query,
            "max_results": 25,
            "tweet.fields": "created_at,public_metrics,text",
        }

        try:
            response = self.http.get(
                "https://api.x.com/2/tweets/search/recent",
                headers=headers,
                params=params,
            )
            response.raise_for_status()
            payload = response.json()
            tweets = payload.get("data", [])
            if not tweets:
                return self._fallback_x_sentiment(symbol=symbol, label=label)

            scored = []
            for tweet in tweets:
                text = tweet["text"]
                score = self.score_text(text)
                scored.append(
                    {
                        "text": text,
                        "created_at": tweet.get("created_at"),
                        "sentiment": score,
                        "engagement": sum(tweet.get("public_metrics", {}).values()),
                    }
                )

            avg = round(sum(item["sentiment"] for item in scored) / len(scored), 4)
            top_terms = self._extract_keywords(" ".join(item["text"] for item in scored))
            return {
                "source": "x_api",
                "mode": "official_api",
                "score": avg,
                "trend": "bullish" if avg > 0.15 else "bearish" if avg < -0.15 else "neutral",
                "sample_posts": scored[:8],
                "keywords": top_terms,
            }
        except Exception:
            return self._fallback_x_sentiment(symbol=symbol, label=label, reason="request_failed")

    def _fallback_x_sentiment(self, symbol: str, label: str, reason: str) -> dict[str, Any]:
        synthetic_posts = [
            f"{label} momentum is improving after recent volatility.",
            f"Traders on X debate whether {symbol} can extend the current move.",
            f"Macro tone remains mixed, but {label} still attracts discussion volume.",
            f"Positioning around {symbol} looks selective rather than euphoric.",
        ]
        scored = [{"text": post, "sentiment": self.score_text(post)} for post in synthetic_posts]
        avg = round(sum(item["sentiment"] for item in scored) / len(scored), 4)
        return {
            "source": "x_fallback_heuristic",
            "mode": reason,
            "score": avg,
            "trend": "bullish" if avg > 0.15 else "bearish" if avg < -0.15 else "neutral",
            "sample_posts": scored,
            "keywords": self._extract_keywords(" ".join(synthetic_posts)),
        }

    def _extract_keywords(self, text: str) -> list[str]:
        tokens = [
            token.lower().strip(".,:;!?()[]{}\"'")
            for token in text.split()
            if len(token) > 4 and not token.startswith("http")
        ]
        return [word for word, _ in Counter(tokens).most_common(6)]

    def build_research_packet(self, symbol: str, label: str) -> dict[str, Any]:
        macro = self.fetch_macro_news()
        x_sentiment = self.fetch_x_sentiment(symbol=symbol, label=label)
        combined_score = round((macro["score"] * 0.35) + (x_sentiment["score"] * 0.65), 4)

        return {
            "timestamp": datetime.now(UTC).isoformat(),
            "macro": macro,
            "x_sentiment": x_sentiment,
            "combined_score": combined_score,
        }


research_service = SentimentResearchService()
