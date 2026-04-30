"use client";

import { useEffect, useRef } from "react";
import { CandlestickSeries, ColorType, type SeriesMarker, type UTCTimestamp, createChart, createSeriesMarkers } from "lightweight-charts";

import { type BacktestResult } from "@/lib/api";

function asUnix(iso: string): UTCTimestamp {
  return Math.floor(new Date(iso).getTime() / 1000) as UTCTimestamp;
}

export function BacktestChart({ backtest }: { backtest: BacktestResult }) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const root = containerRef.current;
    const chart = createChart(root, {
      width: Math.max(Math.floor(root.getBoundingClientRect().width), 720),
      height: 360,
      layout: {
        background: { type: ColorType.Solid, color: "#05060d" },
        textColor: "#9fb0c2",
        fontFamily: "IBM Plex Sans, sans-serif",
        fontSize: 12,
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: "rgba(255,255,255,0.05)" },
        horzLines: { color: "rgba(255,255,255,0.05)" },
      },
      rightPriceScale: { borderColor: "rgba(255,255,255,0.08)" },
      timeScale: { borderColor: "rgba(255,255,255,0.08)", timeVisible: true },
      crosshair: {
        vertLine: { color: "rgba(56, 189, 248, 0.22)" },
        horzLine: { color: "rgba(56, 189, 248, 0.22)" },
      },
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: true,
      },
      handleScale: {
        axisPressedMouseMove: true,
        mouseWheel: true,
        pinch: true,
        axisDoubleClickReset: true,
      },
    });

    const series = chart.addSeries(CandlestickSeries, {
      upColor: "#22c55e",
      downColor: "#ef4444",
      borderVisible: false,
      wickUpColor: "#22c55e",
      wickDownColor: "#ef4444",
    });

    series.setData(
      backtest.candles.map((candle) => ({
        time: asUnix(candle.timestamp),
        open: candle.open,
        high: candle.high,
        low: candle.low,
        close: candle.close,
      })),
    );

    const markers: SeriesMarker<UTCTimestamp>[] = backtest.trades.map((trade) => ({
      time: asUnix(trade.time),
      position: trade.type === "entry" ? "belowBar" : "aboveBar",
      color: trade.type === "entry" ? "#22c55e" : "#f59e0b",
      shape: trade.type === "entry" ? "arrowUp" : "arrowDown",
      text: trade.type === "entry" ? "Entry" : "Exit",
    }));
    createSeriesMarkers(series, markers);

    chart.timeScale().fitContent();
    const resizeObserver = new ResizeObserver(() => {
      chart.applyOptions({ width: Math.max(Math.floor(root.getBoundingClientRect().width), 720), height: 360 });
    });
    resizeObserver.observe(root);

    return () => {
      resizeObserver.disconnect();
      chart.remove();
    };
  }, [backtest]);

  return <div ref={containerRef} className="h-[360px] min-w-0 w-full" />;
}
