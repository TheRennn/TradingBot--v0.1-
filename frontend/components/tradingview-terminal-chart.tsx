"use client";

import { useEffect, useRef } from "react";
import {
  CandlestickSeries,
  ColorType,
  HistogramSeries,
  LineSeries,
  type UTCTimestamp,
  createChart,
  createSeriesMarkers,
} from "lightweight-charts";

type Candle = {
  timestamp: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};

type PathPoint = {
  timestamp: string;
  value: number;
};

type ChartView = "live" | "day" | "month";

type TradingViewTerminalChartProps = {
  view: ChartView;
  dailyCandles: Candle[];
  liveCandles: Candle[];
  projectedPath: PathPoint[];
  orderPlan: {
    trade_direction: string;
    stop_loss: number;
    take_profit_day: number;
    take_profit_month: number;
    take_profit_intraday: number;
  };
};

function asUnix(iso: string): UTCTimestamp {
  return Math.floor(new Date(iso).getTime() / 1000) as UTCTimestamp;
}

export function TradingViewTerminalChart({
  view,
  dailyCandles,
  liveCandles,
  projectedPath,
  orderPlan,
}: TradingViewTerminalChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!containerRef.current) {
      return;
    }

    const root = containerRef.current;
    const initialWidth = Math.max(Math.floor(root.getBoundingClientRect().width), 720);
    const initialHeight = Math.max(Math.floor(root.getBoundingClientRect().height), 520);
    const chart = createChart(root, {
      width: initialWidth,
      height: initialHeight,
      layout: {
        background: { type: ColorType.Solid, color: "#05060d" },
        textColor: "#a0adc3",
        fontFamily: "IBM Plex Sans, sans-serif",
        fontSize: 12,
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: "rgba(255, 255, 255, 0.05)" },
        horzLines: { color: "rgba(255, 255, 255, 0.05)" },
      },
      rightPriceScale: {
        borderColor: "rgba(255, 255, 255, 0.08)",
        visible: true,
      },
      timeScale: {
        borderColor: "rgba(255, 255, 255, 0.08)",
        timeVisible: true,
        secondsVisible: view === "live",
      },
      crosshair: {
        vertLine: { color: "rgba(56, 189, 248, 0.22)", width: 1 },
        horzLine: { color: "rgba(56, 189, 248, 0.22)", width: 1 },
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

    const candlestickSeries = chart.addSeries(CandlestickSeries, {
      upColor: "#22c55e",
      downColor: "#ef4444",
      borderVisible: true,
      borderUpColor: "#22c55e",
      borderDownColor: "#ef4444",
      wickUpColor: "#22c55e",
      wickDownColor: "#ef4444",
      priceLineVisible: false,
    });

    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "",
      color: "rgba(56, 189, 248, 0.35)",
      priceLineVisible: false,
    });
    volumeSeries.priceScale().applyOptions({
      scaleMargins: {
        top: 0.82,
        bottom: 0,
      },
      borderColor: "rgba(255, 255, 255, 0.08)",
    });

    const overlaySeries = chart.addSeries(LineSeries, {
      color: "#38bdf8",
      lineWidth: 2,
      lineStyle: 2,
    });

    const stopSeries = chart.addSeries(LineSeries, {
      color: "#f87171",
      lineWidth: 1,
      lineStyle: 2,
    });

    const targetSeries = chart.addSeries(LineSeries, {
      color: "#f59e0b",
      lineWidth: 1,
      lineStyle: 2,
    });

    const candles = view === "live" ? liveCandles : dailyCandles;
    const seriesData = candles.map((point) => ({
      time: asUnix(point.timestamp),
      open: point.open,
      high: point.high,
      low: point.low,
      close: point.close,
    }));

    candlestickSeries.setData(seriesData);
    volumeSeries.setData(
      candles.map((point) => ({
        time: asUnix(point.timestamp),
        value: point.volume,
        color: point.close >= point.open ? "rgba(34,197,94,0.4)" : "rgba(239,68,68,0.4)",
      })),
    );

    const overlayData =
      view === "live"
        ? projectedPath.map((point) => ({
            time: asUnix(point.timestamp),
            value: point.value,
          }))
        : candles.map((point) => ({
            time: asUnix(point.timestamp),
            value: view === "month" ? orderPlan.take_profit_month : orderPlan.take_profit_day,
          }));
    overlaySeries.setData(overlayData);

    stopSeries.setData(
      candles.map((point) => ({
        time: asUnix(point.timestamp),
        value: orderPlan.stop_loss,
      })),
    );

    const targetValue = view === "month" ? orderPlan.take_profit_month : view === "live" ? orderPlan.take_profit_intraday : orderPlan.take_profit_day;
    targetSeries.setData(
      candles.map((point) => ({
        time: asUnix(point.timestamp),
        value: targetValue,
      })),
    );

    const lastCandle = candles[candles.length - 1];
    if (lastCandle) {
      createSeriesMarkers(candlestickSeries, [
        {
          time: asUnix(lastCandle.timestamp),
          position: orderPlan.trade_direction === "SHORT" ? "aboveBar" : "belowBar",
          color: orderPlan.trade_direction === "SHORT" ? "#ef4444" : "#22c55e",
          shape: orderPlan.trade_direction === "SHORT" ? "arrowDown" : "arrowUp",
          text: "Open",
        },
      ]);
    }

    chart.timeScale().fitContent();

    const resizeObserver = new ResizeObserver(() => {
      const width = Math.max(Math.floor(root.getBoundingClientRect().width), 720);
      const height = Math.max(Math.floor(root.getBoundingClientRect().height), 520);
      chart.applyOptions({ width, height });
    });
    resizeObserver.observe(root);

    return () => {
      resizeObserver.disconnect();
      chart.remove();
    };
  }, [dailyCandles, liveCandles, orderPlan, projectedPath, view]);

  return <div ref={containerRef} className="h-[520px] min-w-0 w-full" />;
}
