import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CurrencyPipe, DecimalPipe, PercentPipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  AreaSeries,
  BarSeries,
  BaselineSeries,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  IChartApi,
  ISeriesApi,
  LineSeries,
  PriceScaleMode,
  createChart,
  type SeriesType,
  type UTCTimestamp,
} from 'lightweight-charts';
import { CandleBar } from '../../core/models/trade.models';
import { COIN_INFO } from '../../core/data/coin-info';
import { AuthService } from '../../core/services/auth.service';
import { IndicatorService } from '../../core/services/indicator.service';
import { MarketService } from '../../core/services/market.service';
import { CoinIconComponent } from '../../shared/components/coin-icon/coin-icon';

type RangeId = '1D' | '7D' | '1M' | '3M' | '6M' | '1Y' | 'ALL';
type ChartType = 'candles' | 'heikin' | 'bars' | 'line' | 'area' | 'baseline';

interface RangeConfig {
  id: RangeId;
  label: string;
  interval: string;
  limit: number;
  /** Candle size shown to the user. */
  candle: string;
}

const RANGES: RangeConfig[] = [
  { id: '1D', label: '1D', interval: '5m', limit: 288, candle: '5m' },
  { id: '7D', label: '7D', interval: '30m', limit: 336, candle: '30m' },
  { id: '1M', label: '1M', interval: '4h', limit: 180, candle: '4h' },
  { id: '3M', label: '3M', interval: '1d', limit: 90, candle: '1d' },
  { id: '6M', label: '6M', interval: '1d', limit: 180, candle: '1d' },
  { id: '1Y', label: '1Y', interval: '1d', limit: 365, candle: '1d' },
  { id: 'ALL', label: 'All', interval: '1w', limit: 1000, candle: '1w' },
];

const UP = '#0d9b78';
const DOWN = '#c23b2e';

@Component({
  selector: 'app-coin-detail',
  imports: [CurrencyPipe, DecimalPipe, PercentPipe, RouterLink, CoinIconComponent],
  templateUrl: './coin-detail.html',
  styleUrl: './coin-detail.scss',
})
export class CoinDetailPage implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('chartHost', { static: true }) chartHost!: ElementRef<HTMLDivElement>;

  readonly market = inject(MarketService);
  readonly auth = inject(AuthService);
  private readonly indicators = inject(IndicatorService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly ranges = RANGES;
  readonly chartTypes: { id: ChartType; label: string }[] = [
    { id: 'candles', label: 'Candles' },
    { id: 'heikin', label: 'Heikin Ashi' },
    { id: 'bars', label: 'OHLC bars' },
    { id: 'line', label: 'Line' },
    { id: 'area', label: 'Area' },
    { id: 'baseline', label: 'Baseline' },
  ];

  readonly symbol = signal('BTCUSDT');
  readonly range = signal<RangeId>('1M');
  readonly chartType = signal<ChartType>('candles');
  readonly showVolume = signal(true);
  readonly showSma20 = signal(false);
  readonly showSma50 = signal(false);
  readonly showEma21 = signal(false);
  readonly logScale = signal(false);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly bars = signal<CandleBar[]>([]);
  readonly hover = signal<CandleBar | null>(null);

  readonly pair = computed(() => this.market.pairs.find((p) => p.symbol === this.symbol()));
  readonly info = computed(() => COIN_INFO[this.pair()?.base ?? ''] ?? null);
  readonly tick = computed(() => this.market.tickers()[this.symbol()] ?? null);
  readonly rangeConfig = computed(() => RANGES.find((r) => r.id === this.range())!);

  readonly stats = computed(() => {
    const bars = this.bars();
    if (bars.length < 2) {
      return null;
    }
    const first = bars[0];
    const last = bars[bars.length - 1];
    let high = -Infinity;
    let low = Infinity;
    let volume = 0;
    for (const b of bars) {
      high = Math.max(high, b.high);
      low = Math.min(low, b.low);
      volume += b.volume;
    }
    const returns: number[] = [];
    for (let i = 1; i < bars.length; i++) {
      returns.push(Math.log(bars[i].close / bars[i - 1].close));
    }
    const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
    const variance = returns.reduce((a, b) => a + (b - mean) ** 2, 0) / returns.length;
    return {
      changePct: ((last.close - first.open) / first.open) * 100,
      high,
      low,
      spreadPct: ((high - low) / low) * 100,
      fromHighPct: ((last.close - high) / high) * 100,
      avgVolume: volume / bars.length,
      volatilityPct: Math.sqrt(variance) * 100,
      candles: bars.length,
      since: first.time,
    };
  });

  readonly signals = computed(() => {
    const closes = this.bars().map((b) => b.close);
    return this.indicators.compute(closes, this.tick());
  });

  private chart: IChartApi | null = null;
  private mainSeries: ISeriesApi<SeriesType> | null = null;
  private extraSeries: ISeriesApi<SeriesType>[] = [];
  private unsubscribe: (() => void) | null = null;
  private ready = false;
  private loadToken = 0;

  ngOnInit(): void {
    void this.market.bootstrap();
    this.route.paramMap.subscribe((params) => {
      const symbol = (params.get('symbol') ?? '').toUpperCase();
      if (!this.market.pairs.some((p) => p.symbol === symbol)) {
        void this.router.navigateByUrl('/coins');
        return;
      }
      this.symbol.set(symbol);
      this.market.selectSymbol(symbol);
      if (this.ready) {
        void this.load();
      }
    });
  }

  ngAfterViewInit(): void {
    this.ready = true;
    this.createChart();
    void this.load();
  }

  ngOnDestroy(): void {
    this.unsubscribe?.();
    this.chart?.remove();
    this.chart = null;
    this.market.release();
  }

  setRange(id: RangeId): void {
    if (this.range() === id) {
      return;
    }
    this.range.set(id);
    void this.load();
  }

  setType(type: ChartType): void {
    this.chartType.set(type);
    this.render(false);
  }

  toggle(flag: 'volume' | 'sma20' | 'sma50' | 'ema21' | 'log'): void {
    switch (flag) {
      case 'volume':
        this.showVolume.update((v) => !v);
        break;
      case 'sma20':
        this.showSma20.update((v) => !v);
        break;
      case 'sma50':
        this.showSma50.update((v) => !v);
        break;
      case 'ema21':
        this.showEma21.update((v) => !v);
        break;
      case 'log':
        this.logScale.update((v) => !v);
        this.chart?.priceScale('right').applyOptions({
          mode: this.logScale() ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal,
        });
        return;
    }
    this.render(false);
  }

  goTo(symbol: string): void {
    void this.router.navigate(['/coins', symbol]);
  }

  openIn(page: 'charts' | 'live' | 'indication'): void {
    this.market.selectSymbol(this.symbol());
    if (!this.auth.isAuthenticated()) {
      void this.router.navigate(['/auth'], {
        queryParams: { mode: 'signin', redirect: `/${page}` },
      });
      return;
    }
    void this.router.navigateByUrl(`/${page}`);
  }

  private createChart(): void {
    this.chart = createChart(this.chartHost.nativeElement, {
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
        vertLine: { color: 'rgba(13, 155, 120, 0.45)', labelBackgroundColor: UP },
        horzLine: { color: 'rgba(13, 155, 120, 0.45)', labelBackgroundColor: UP },
      },
      rightPriceScale: { borderColor: 'rgba(13, 31, 26, 0.08)' },
      timeScale: { borderColor: 'rgba(13, 31, 26, 0.08)', rightOffset: 4 },
    });

    this.chart.subscribeCrosshairMove((param) => {
      const t = param.time as number | undefined;
      if (t === undefined) {
        this.hover.set(null);
        return;
      }
      this.hover.set(this.bars().find((b) => b.time === t) ?? null);
    });
  }

  private async load(): Promise<void> {
    const token = ++this.loadToken;
    const cfg = this.rangeConfig();
    this.loading.set(true);
    this.error.set('');
    this.unsubscribe?.();
    this.unsubscribe = null;

    try {
      const bars = await this.market.getCandleBars(this.symbol(), cfg.interval, cfg.limit);
      if (token !== this.loadToken) {
        return;
      }
      this.bars.set(bars);
      this.chart?.timeScale().applyOptions({
        timeVisible: cfg.interval !== '1d' && cfg.interval !== '1w',
      });
      this.render(true);
      this.unsubscribe = this.market.subscribeKlines(this.symbol(), cfg.interval, (bar) =>
        this.onLive(bar),
      );
    } catch (err) {
      if (token === this.loadToken) {
        this.error.set(err instanceof Error ? err.message : 'Could not load chart data.');
      }
    } finally {
      if (token === this.loadToken) {
        this.loading.set(false);
      }
    }
  }

  private onLive(bar: CandleBar): void {
    const bars = this.bars();
    const last = bars.at(-1);
    if (!last || bar.time > last.time) {
      this.bars.set([...bars, bar]);
    } else if (bar.time === last.time) {
      this.bars.set([...bars.slice(0, -1), bar]);
    } else {
      return;
    }
    this.render(false);
  }

  private render(fit: boolean): void {
    const chart = this.chart;
    const bars = this.bars();
    if (!chart || bars.length === 0) {
      return;
    }

    const range = fit ? null : chart.timeScale().getVisibleLogicalRange();

    if (this.mainSeries) {
      chart.removeSeries(this.mainSeries);
      this.mainSeries = null;
    }
    for (const s of this.extraSeries) {
      chart.removeSeries(s);
    }
    this.extraSeries = [];

    const type = this.chartType();
    const source = type === 'heikin' ? toHeikinAshi(bars) : bars;
    const t = (b: CandleBar) => b.time as UTCTimestamp;
    const ohlc = (b: CandleBar) => ({ time: t(b), open: b.open, high: b.high, low: b.low, close: b.close });
    const close = (b: CandleBar) => ({ time: t(b), value: b.close });
    const first = bars[0].close;

    let main: ISeriesApi<SeriesType>;
    if (type === 'candles' || type === 'heikin') {
      const s = chart.addSeries(CandlestickSeries, {
        upColor: UP,
        downColor: DOWN,
        borderUpColor: UP,
        borderDownColor: DOWN,
        wickUpColor: UP,
        wickDownColor: DOWN,
      });
      s.setData(source.map(ohlc));
      main = s;
    } else if (type === 'bars') {
      const s = chart.addSeries(BarSeries, { upColor: UP, downColor: DOWN });
      s.setData(source.map(ohlc));
      main = s;
    } else if (type === 'line') {
      const s = chart.addSeries(LineSeries, { color: UP, lineWidth: 2 });
      s.setData(source.map(close));
      main = s;
    } else if (type === 'area') {
      const s = chart.addSeries(AreaSeries, {
        lineColor: UP,
        topColor: 'rgba(13, 155, 120, 0.35)',
        bottomColor: 'rgba(13, 155, 120, 0.02)',
        lineWidth: 2,
      });
      s.setData(source.map(close));
      main = s;
    } else {
      // Baseline is drawn against the first close of the period, so green/red shows gain/loss.
      const s = chart.addSeries(BaselineSeries, {
        baseValue: { type: 'price', price: first },
        topLineColor: UP,
        topFillColor1: 'rgba(13, 155, 120, 0.3)',
        topFillColor2: 'rgba(13, 155, 120, 0.03)',
        bottomLineColor: DOWN,
        bottomFillColor1: 'rgba(194, 59, 46, 0.03)',
        bottomFillColor2: 'rgba(194, 59, 46, 0.3)',
        lineWidth: 2,
      });
      s.setData(source.map(close));
      main = s;
    }
    this.mainSeries = main;
    main.priceScale().applyOptions({
      scaleMargins: { top: 0.08, bottom: this.showVolume() ? 0.26 : 0.08 },
    });

    if (this.showVolume()) {
      const vol = chart.addSeries(HistogramSeries, {
        priceFormat: { type: 'volume' },
        priceScaleId: 'volume',
      });
      chart.priceScale('volume').applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
      vol.setData(
        bars.map((b) => ({
          time: t(b),
          value: b.volume,
          color: b.close >= b.open ? 'rgba(13,155,120,0.4)' : 'rgba(194,59,46,0.4)',
        })),
      );
      this.extraSeries.push(vol);
    }

    const closes = bars.map((b) => b.close);
    const overlays: [boolean, number[], string][] = [
      [this.showSma20(), sma(closes, 20), '#d68a1c'],
      [this.showSma50(), sma(closes, 50), '#1f7a95'],
      [this.showEma21(), ema(closes, 21), '#8a4fbf'],
    ];
    for (const [on, values, color] of overlays) {
      if (!on) {
        continue;
      }
      const line = chart.addSeries(LineSeries, {
        color,
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      });
      line.setData(
        bars.flatMap((b, i) => (Number.isFinite(values[i]) ? [{ time: t(b), value: values[i] }] : [])),
      );
      this.extraSeries.push(line);
    }

    if (range) {
      chart.timeScale().setVisibleLogicalRange(range);
    } else if (fit) {
      chart.timeScale().fitContent();
    }
  }
}

function sma(values: number[], period: number): number[] {
  const out: number[] = [];
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) {
      sum -= values[i - period];
    }
    out.push(i >= period - 1 ? sum / period : NaN);
  }
  return out;
}

function ema(values: number[], period: number): number[] {
  const k = 2 / (period + 1);
  const out: number[] = [];
  let prev = NaN;
  for (let i = 0; i < values.length; i++) {
    if (i < period - 1) {
      out.push(NaN);
      continue;
    }
    prev = Number.isNaN(prev)
      ? values.slice(0, period).reduce((a, b) => a + b, 0) / period
      : values[i] * k + prev * (1 - k);
    out.push(prev);
  }
  return out;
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
