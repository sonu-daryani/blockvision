import { Injectable } from '@angular/core';
import { IndicatorResult, TickerSnapshot } from '../models/trade.models';

@Injectable({ providedIn: 'root' })
export class IndicatorService {
  compute(closes: number[], ticker: TickerSnapshot | null): IndicatorResult {
    if (closes.length < 30) {
      return {
        rsi: 50,
        sma20: ticker?.price ?? 0,
        sma50: ticker?.price ?? 0,
        ema12: ticker?.price ?? 0,
        ema26: ticker?.price ?? 0,
        macd: 0,
        macdSignal: 0,
        macdHistogram: 0,
        trend: 'neutral',
        signal: 'hold',
        summary: 'Not enough candle history yet. Keep the live feed open and try again shortly.',
      };
    }

    const rsi = this.rsi(closes, 14);
    const sma20 = this.sma(closes, 20);
    const sma50 = this.sma(closes, Math.min(50, closes.length));
    const ema12 = this.ema(closes, 12);
    const ema26 = this.ema(closes, 26);
    const macdLine = ema12 - ema26;
    const signalLine = macdLine * 0.8;
    const hist = macdLine - signalLine;

    let trend: IndicatorResult['trend'] = 'neutral';
    if (sma20 > sma50 && ema12 > ema26) {
      trend = 'bullish';
    } else if (sma20 < sma50 && ema12 < ema26) {
      trend = 'bearish';
    }

    let signal: IndicatorResult['signal'] = 'hold';
    if (rsi < 32 && trend !== 'bearish') {
      signal = 'buy';
    } else if (rsi > 68 && trend !== 'bullish') {
      signal = 'sell';
    } else if (hist > 0 && rsi > 45 && rsi < 65) {
      signal = 'buy';
    } else if (hist < 0 && rsi > 55) {
      signal = 'sell';
    }

    const summary = `${ticker?.symbol ?? 'Pair'} looks ${trend}. RSI ${rsi.toFixed(1)}, MACD hist ${hist.toFixed(4)}. Suggested bias: ${signal.toUpperCase()}.`;

    return {
      rsi,
      sma20,
      sma50,
      ema12,
      ema26,
      macd: macdLine,
      macdSignal: signalLine,
      macdHistogram: hist,
      trend,
      signal,
      summary,
    };
  }

  private sma(values: number[], period: number): number {
    const slice = values.slice(-period);
    return slice.reduce((a, b) => a + b, 0) / slice.length;
  }

  private ema(values: number[], period: number): number {
    const k = 2 / (period + 1);
    let prev = values[0];
    for (let i = 1; i < values.length; i++) {
      prev = values[i] * k + prev * (1 - k);
    }
    return prev;
  }

  private rsi(values: number[], period: number): number {
    let gains = 0;
    let losses = 0;
    for (let i = values.length - period; i < values.length; i++) {
      const diff = values[i] - values[i - 1];
      if (diff >= 0) {
        gains += diff;
      } else {
        losses -= diff;
      }
    }
    if (losses === 0) {
      return 100;
    }
    const rs = gains / losses;
    return 100 - 100 / (1 + rs);
  }
}
