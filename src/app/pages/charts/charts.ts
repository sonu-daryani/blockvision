import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  ViewChild,
  inject,
  signal,
} from '@angular/core';
import { DecimalPipe, PercentPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  AreaSeries,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  IChartApi,
  ISeriesApi,
  LineSeries,
  LogicalRange,
  createChart,
  type SeriesType,
  type UTCTimestamp,
} from 'lightweight-charts';
import {
  CandleBar,
  ChartInterval,
  ChartViewMode,
} from '../../core/models/trade.models';
import { AuthService } from '../../core/services/auth.service';
import { MarketService } from '../../core/services/market.service';
import { CoinIconComponent } from '../../shared/components/coin-icon/coin-icon';

@Component({
  selector: 'app-charts',
  imports: [FormsModule, DecimalPipe, PercentPipe, RouterLink, CoinIconComponent],
  templateUrl: './charts.html',
  styleUrl: './charts.scss',
})
export class ChartsPage implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('chartHost', { static: true }) chartHost!: ElementRef<HTMLDivElement>;

  readonly market = inject(MarketService);
  readonly auth = inject(AuthService);

  readonly loading = signal(false);
  readonly error = signal('');
  readonly view = signal<ChartViewMode>('candles');
  readonly interval = signal<ChartInterval>('15m');
  readonly lastUpdated = signal<Date | null>(null);
  readonly live = signal(false);
  readonly ohlc = signal<{ o: number; h: number; l: number; c: number; v: number } | null>(null);

  readonly views: { id: ChartViewMode; label: string }[] = [
    { id: 'candles', label: 'Candles' },
    { id: 'heikin', label: 'Heikin Ashi' },
    { id: 'line', label: 'Line' },
    { id: 'area', label: 'Area' },
    { id: 'volume', label: 'Volume' },
  ];

  readonly intervals: { id: ChartInterval; label: string }[] = [
    { id: '1m', label: '1m' },
    { id: '5m', label: '5m' },
    { id: '15m', label: '15m' },
    { id: '1h', label: '1H' },
    { id: '4h', label: '4H' },
    { id: '1d', label: '1D' },
  ];

  private chart: IChartApi | null = null;
  private mainSeries: ISeriesApi<SeriesType> | null = null;
  private volumeSeries: ISeriesApi<'Histogram'> | null = null;
  private bars: CandleBar[] = [];
  private ready = false;
  private unsubscribeKlines: (() => void) | null = null;
  private savedRange: LogicalRange | null = null;
  private shouldFit = true;

  ngOnInit(): void {
    void this.market.bootstrap();
  }

  ngAfterViewInit(): void {
    this.ready = true;
    this.createChart();
    void this.loadChart(false);
  }

  ngOnDestroy(): void {
    this.unsubscribeKlines?.();
    this.unsubscribeKlines = null;
    this.chart?.remove();
    this.chart = null;
    this.market.release();
  }

  setView(view: ChartViewMode): void {
    this.captureRange();
    this.view.set(view);
    this.shouldFit = false;
    this.renderSeries(false);
  }

  setInterval(interval: ChartInterval): void {
    this.interval.set(interval);
    void this.loadChart(false);
  }

  setSymbol(symbol: string): void {
    this.market.selectSymbol(symbol);
    void this.loadChart(false);
  }

  async reload(): Promise<void> {
    this.captureRange();
    await this.loadChart(true);
  }

  private createChart(): void {
    const el = this.chartHost.nativeElement;
    this.chart = createChart(el, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: '#f7fbf9' },
        textColor: '#5a6f67',
        fontFamily: 'DM Sans, sans-serif',
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: 'rgba(13, 31, 26, 0.06)' },
        horzLines: { color: 'rgba(13, 31, 26, 0.06)' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: 'rgba(13, 155, 120, 0.45)', labelBackgroundColor: '#0d9b78' },
        horzLine: { color: 'rgba(13, 155, 120, 0.45)', labelBackgroundColor: '#0d9b78' },
      },
      rightPriceScale: {
        borderColor: 'rgba(13, 31, 26, 0.08)',
      },
      timeScale: {
        borderColor: 'rgba(13, 31, 26, 0.08)',
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 6,
        shiftVisibleRangeOnNewBar: true,
      },
    });
  }

  private async loadChart(keepZoom: boolean): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    this.live.set(false);

    if (!keepZoom) {
      this.shouldFit = true;
      this.savedRange = null;
    }

    try {
      const limit = this.interval() === '1m' || this.interval() === '5m' ? 300 : 250;
      this.bars = await this.market.getCandleBars(
        this.market.selectedSymbol(),
        this.interval(),
        limit,
      );
      this.lastUpdated.set(new Date());
      this.syncOhlc(this.bars.at(-1) ?? null);
      this.renderSeries(!keepZoom);
      this.attachLiveStream();
    } catch (err) {
      this.error.set(
        err instanceof Error
          ? err.message
          : 'Could not load chart data. Is the API proxy running on :3001?',
      );
    } finally {
      this.loading.set(false);
    }
  }

  private attachLiveStream(): void {
    this.unsubscribeKlines?.();
    this.unsubscribeKlines = this.market.subscribeKlines(
      this.market.selectedSymbol(),
      this.interval(),
      (bar) => this.onLiveKline(bar),
    );
    this.live.set(true);
  }

  private onLiveKline(bar: CandleBar): void {
    const last = this.bars.at(-1);
    if (!last || bar.time > last.time) {
      this.bars = [...this.bars, bar];
    } else if (bar.time === last.time) {
      this.bars = [...this.bars.slice(0, -1), bar];
    } else {
      return;
    }

    this.lastUpdated.set(new Date());
    this.syncOhlc(bar);
    this.updateLiveSeries(bar);
  }

  private updateLiveSeries(bar: CandleBar): void {
    if (!this.mainSeries) {
      return;
    }

    const view = this.view();
    const source = view === 'heikin' ? toHeikinAshi(this.bars) : this.bars;
    const point = source.at(-1);
    if (!point) {
      return;
    }

    if (view === 'candles' || view === 'heikin') {
      this.mainSeries.update({
        time: point.time as UTCTimestamp,
        open: point.open,
        high: point.high,
        low: point.low,
        close: point.close,
      });
    } else if (view === 'line' || view === 'area') {
      this.mainSeries.update({
        time: point.time as UTCTimestamp,
        value: point.close,
      });
    } else {
      const prev = source.at(-2);
      this.mainSeries.update({
        time: point.time as UTCTimestamp,
        value: point.volume,
        color:
          !prev || point.close >= prev.close
            ? 'rgba(13,155,120,0.75)'
            : 'rgba(194,59,46,0.7)',
      });
    }

    if (this.volumeSeries && view !== 'volume') {
      const prev = source.at(-2);
      this.volumeSeries.update({
        time: point.time as UTCTimestamp,
        value: point.volume,
        color:
          !prev || point.close >= prev.close
            ? 'rgba(13,155,120,0.45)'
            : 'rgba(194,59,46,0.4)',
      });
    }
  }

  private renderSeries(fitContent: boolean): void {
    if (!this.chart || !this.ready || this.bars.length === 0) {
      return;
    }

    if (!fitContent) {
      this.captureRange();
    }

    if (this.mainSeries) {
      this.chart.removeSeries(this.mainSeries);
      this.mainSeries = null;
    }
    if (this.volumeSeries) {
      this.chart.removeSeries(this.volumeSeries);
      this.volumeSeries = null;
    }

    const view = this.view();
    const source = view === 'heikin' ? toHeikinAshi(this.bars) : this.bars;

    if (view === 'candles' || view === 'heikin') {
      const series = this.chart.addSeries(CandlestickSeries, {
        upColor: '#0d9b78',
        downColor: '#c23b2e',
        borderUpColor: '#0d9b78',
        borderDownColor: '#c23b2e',
        wickUpColor: '#0d9b78',
        wickDownColor: '#c23b2e',
      });
      series.setData(
        source.map((b) => ({
          time: b.time as UTCTimestamp,
          open: b.open,
          high: b.high,
          low: b.low,
          close: b.close,
        })),
      );
      series.priceScale().applyOptions({ scaleMargins: { top: 0.08, bottom: 0.28 } });
      this.mainSeries = series;
      this.attachVolume(source);
    } else if (view === 'line') {
      const series = this.chart.addSeries(LineSeries, {
        color: '#0d9b78',
        lineWidth: 2,
      });
      series.setData(
        source.map((b) => ({
          time: b.time as UTCTimestamp,
          value: b.close,
        })),
      );
      series.priceScale().applyOptions({ scaleMargins: { top: 0.08, bottom: 0.28 } });
      this.mainSeries = series;
      this.attachVolume(source);
    } else if (view === 'area') {
      const series = this.chart.addSeries(AreaSeries, {
        lineColor: '#0d9b78',
        topColor: 'rgba(13, 155, 120, 0.35)',
        bottomColor: 'rgba(13, 155, 120, 0.02)',
        lineWidth: 2,
      });
      series.setData(
        source.map((b) => ({
          time: b.time as UTCTimestamp,
          value: b.close,
        })),
      );
      series.priceScale().applyOptions({ scaleMargins: { top: 0.08, bottom: 0.28 } });
      this.mainSeries = series;
      this.attachVolume(source);
    } else {
      const series = this.chart.addSeries(HistogramSeries, {
        color: '#1f7a95',
        priceFormat: { type: 'volume' },
      });
      series.setData(
        source.map((b, i) => ({
          time: b.time as UTCTimestamp,
          value: b.volume,
          color:
            i === 0 || b.close >= source[i - 1]?.close
              ? 'rgba(13,155,120,0.75)'
              : 'rgba(194,59,46,0.7)',
        })),
      );
      series.priceScale().applyOptions({ scaleMargins: { top: 0.1, bottom: 0 } });
      this.mainSeries = series;
    }

    if (fitContent || this.shouldFit) {
      this.chart.timeScale().fitContent();
      this.shouldFit = false;
    } else {
      this.restoreRange();
    }
  }

  private attachVolume(source: CandleBar[]): void {
    if (!this.chart) {
      return;
    }

    this.volumeSeries = this.chart.addSeries(HistogramSeries, {
      color: 'rgba(31, 122, 149, 0.55)',
      priceFormat: { type: 'volume' },
      priceScaleId: 'volume',
    });

    this.chart.priceScale('volume').applyOptions({
      scaleMargins: { top: 0.78, bottom: 0 },
    });

    this.volumeSeries.setData(
      source.map((b, i) => ({
        time: b.time as UTCTimestamp,
        value: b.volume,
        color:
          i === 0 || b.close >= source[i - 1]?.close
            ? 'rgba(13,155,120,0.45)'
            : 'rgba(194,59,46,0.4)',
      })),
    );
  }

  private captureRange(): void {
    const range = this.chart?.timeScale().getVisibleLogicalRange();
    if (range) {
      this.savedRange = range;
    }
  }

  private restoreRange(): void {
    if (this.savedRange) {
      this.chart?.timeScale().setVisibleLogicalRange(this.savedRange);
    }
  }

  private syncOhlc(bar: CandleBar | null): void {
    if (!bar) {
      return;
    }
    this.ohlc.set({
      o: bar.open,
      h: bar.high,
      l: bar.low,
      c: bar.close,
      v: bar.volume,
    });
  }
}

function toHeikinAshi(bars: CandleBar[]): CandleBar[] {
  const out: CandleBar[] = [];
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i];
    const haClose = (b.open + b.high + b.low + b.close) / 4;
    const prev = out[i - 1];
    const haOpen = prev ? (prev.open + prev.close) / 2 : (b.open + b.close) / 2;
    out.push({
      time: b.time,
      open: haOpen,
      close: haClose,
      high: Math.max(b.high, haOpen, haClose),
      low: Math.min(b.low, haOpen, haClose),
      volume: b.volume,
    });
  }
  return out;
}
