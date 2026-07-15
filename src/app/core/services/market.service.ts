import { Injectable, OnDestroy, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { LiveTradeTick, MarketPair, TickerSnapshot, CandleBar } from '../models/trade.models';
import { firstValueFrom } from 'rxjs';

const TRACKED_PAIRS: MarketPair[] = [
  { symbol: 'BTCUSDT', base: 'BTC', quote: 'USDT', label: 'Bitcoin' },
  { symbol: 'ETHUSDT', base: 'ETH', quote: 'USDT', label: 'Ethereum' },
  { symbol: 'SOLUSDT', base: 'SOL', quote: 'USDT', label: 'Solana' },
  { symbol: 'BNBUSDT', base: 'BNB', quote: 'USDT', label: 'BNB' },
  { symbol: 'XRPUSDT', base: 'XRP', quote: 'USDT', label: 'XRP' },
  { symbol: 'ADAUSDT', base: 'ADA', quote: 'USDT', label: 'Cardano' },
  { symbol: 'DOGEUSDT', base: 'DOGE', quote: 'USDT', label: 'Dogecoin' },
  { symbol: 'AVAXUSDT', base: 'AVAX', quote: 'USDT', label: 'Avalanche' },
  { symbol: 'DOTUSDT', base: 'DOT', quote: 'USDT', label: 'Polkadot' },
  { symbol: 'LINKUSDT', base: 'LINK', quote: 'USDT', label: 'Chainlink' },
  { symbol: 'LTCUSDT', base: 'LTC', quote: 'USDT', label: 'Litecoin' },
  { symbol: 'ATOMUSDT', base: 'ATOM', quote: 'USDT', label: 'Cosmos' },
  { symbol: 'UNIUSDT', base: 'UNI', quote: 'USDT', label: 'Uniswap' },
  { symbol: 'NEARUSDT', base: 'NEAR', quote: 'USDT', label: 'NEAR' },
  { symbol: 'APTUSDT', base: 'APT', quote: 'USDT', label: 'Aptos' },
  { symbol: 'ARBUSDT', base: 'ARB', quote: 'USDT', label: 'Arbitrum' },
  { symbol: 'OPUSDT', base: 'OP', quote: 'USDT', label: 'Optimism' },
  { symbol: 'SUIUSDT', base: 'SUI', quote: 'USDT', label: 'Sui' },
  { symbol: 'FILUSDT', base: 'FIL', quote: 'USDT', label: 'Filecoin' },
  { symbol: 'TRXUSDT', base: 'TRX', quote: 'USDT', label: 'TRON' },
];

const TRACKED_SET = new Set(TRACKED_PAIRS.map((p) => p.symbol));

export type KlineHandler = (bar: CandleBar, isFinal: boolean) => void;

@Injectable({ providedIn: 'root' })
export class MarketService implements OnDestroy {
  readonly pairs = TRACKED_PAIRS;
  readonly tickers = signal<Record<string, TickerSnapshot>>({});
  readonly trades = signal<LiveTradeTick[]>([]);
  readonly connected = signal(false);
  readonly klineConnected = signal(false);
  readonly selectedSymbol = signal('BTCUSDT');
  readonly sparkline = signal<number[]>([]);
  readonly lastKline = signal<CandleBar | null>(null);
  readonly tickCount = signal(0);

  private socket: WebSocket | null = null;
  private klineSocket: WebSocket | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private klineReconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private priceHistory: number[] = [];
  private clients = 0;
  private klineKey: string | null = null;
  private klineHandlers = new Set<KlineHandler>();
  private intentionalClose = false;

  constructor(private readonly http: HttpClient) {}

  async bootstrap(): Promise<void> {
    this.clients += 1;
    if (this.clients > 1) {
      if (!this.connected() && !this.socket) {
        this.connect();
      }
      return;
    }
    await this.loadInitialTickers();
    this.connect();
  }

  release(): void {
    this.clients = Math.max(0, this.clients - 1);
    if (this.clients === 0) {
      this.unsubscribeKlines();
      this.disconnect();
    }
  }

  selectSymbol(symbol: string): void {
    this.selectedSymbol.set(symbol);
    this.priceHistory = [];
    this.sparkline.set([]);
    this.trades.set([]);
  }

  getSelectedTicker(): TickerSnapshot | null {
    return this.tickers()[this.selectedSymbol()] ?? null;
  }

  async getKlines(symbol: string, interval = '1m', limit = 100): Promise<number[]> {
    const bars = await this.getCandleBars(symbol, interval, limit);
    return bars.map((bar) => bar.close);
  }

  async getCandleBars(symbol: string, interval = '1m', limit = 200): Promise<CandleBar[]> {
    try {
      return await this.fetchKlinesGraphql(symbol, interval, limit);
    } catch {
      const url = `${environment.apiBaseUrl}/api/market/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`;
      const rows = await firstValueFrom(this.http.get<unknown[][]>(url));
      return rows.map((row) => ({
        time: Math.floor(Number(row[0]) / 1000),
        open: Number(row[1]),
        high: Number(row[2]),
        low: Number(row[3]),
        close: Number(row[4]),
        volume: Number(row[5]),
      }));
    }
  }

  subscribeKlines(symbol: string, interval: string, handler: KlineHandler): () => void {
    this.klineHandlers.add(handler);
    this.ensureKlineSocket(symbol, interval);

    return () => {
      this.klineHandlers.delete(handler);
      if (this.klineHandlers.size === 0) {
        this.unsubscribeKlines();
      }
    };
  }

  disconnect(): void {
    this.intentionalClose = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.socket?.close();
    this.socket = null;
    this.connected.set(false);
  }

  ngOnDestroy(): void {
    this.unsubscribeKlines();
    this.disconnect();
  }

  private async fetchKlinesGraphql(
    symbol: string,
    interval: string,
    limit: number,
  ): Promise<CandleBar[]> {
    const query = `
      query Klines($symbol: String!, $interval: String!, $limit: Int!) {
        klines(symbol: $symbol, interval: $interval, limit: $limit) {
          time
          open
          high
          low
          close
          volume
        }
      }
    `;

    const res = await firstValueFrom(
      this.http.post<{
        data?: { klines: CandleBar[] };
        errors?: { message: string }[];
      }>(`${environment.apiBaseUrl}/graphql`, {
        query,
        variables: { symbol, interval, limit },
      }),
    );

    if (res.errors?.length) {
      throw new Error(res.errors[0].message);
    }
    return res.data?.klines ?? [];
  }

  private async loadInitialTickers(): Promise<void> {
    const symbols = encodeURIComponent(JSON.stringify(TRACKED_PAIRS.map((p) => p.symbol)));
    const url = `${environment.apiBaseUrl}/api/market/ticker?symbols=${symbols}`;
    try {
      const data = await firstValueFrom(this.http.get<BinanceRestTicker[]>(url));
      const map: Record<string, TickerSnapshot> = {};
      for (const item of data) {
        map[item.symbol] = this.mapRestTicker(item);
      }
      this.tickers.set(map);
    } catch {
      // WebSocket will hydrate.
    }
  }

  private connect(): void {
    this.disconnect();
    this.intentionalClose = false;

    // One all-market miniTicker stream (~1s) + trade streams for near-instant price/change.
    const tradeStreams = TRACKED_PAIRS.map((p) => `${p.symbol.toLowerCase()}@trade`).join('/');
    const url = `${environment.binanceWsUrl}?streams=!miniTicker@arr/${tradeStreams}`;

    this.socket = new WebSocket(url);

    this.socket.onopen = () => this.connected.set(true);

    this.socket.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data as string) as {
          stream: string;
          data: BinanceMiniTicker[] | BinanceTrade;
        };

        if (payload.stream === '!miniTicker@arr') {
          this.patchMiniTickers(payload.data as BinanceMiniTicker[]);
        } else if (payload.stream.endsWith('@trade')) {
          this.pushTrade(payload.data as BinanceTrade);
        }
      } catch {
        // ignore malformed frames
      }
    };

    this.socket.onclose = () => {
      this.connected.set(false);
      if (!this.intentionalClose && this.clients > 0) {
        this.reconnectTimer = setTimeout(() => this.connect(), 1500);
      }
    };

    this.socket.onerror = () => {
      this.socket?.close();
    };
  }

  private ensureKlineSocket(symbol: string, interval: string): void {
    const key = `${symbol}:${interval}`;
    if (this.klineKey === key && this.klineSocket?.readyState === WebSocket.OPEN) {
      return;
    }

    this.unsubscribeKlines(false);
    this.klineKey = key;
    const stream = `${symbol.toLowerCase()}@kline_${interval}`;
    const base = environment.binanceWsUrl.replace(/\/stream$/, '');
    const url = `${base}/ws/${stream}`;

    this.klineSocket = new WebSocket(url);

    this.klineSocket.onopen = () => this.klineConnected.set(true);

    this.klineSocket.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data as string) as BinanceKlineMessage;
        const k = msg.k;
        if (!k) {
          return;
        }
        const bar: CandleBar = {
          time: Math.floor(k.t / 1000),
          open: Number(k.o),
          high: Number(k.h),
          low: Number(k.l),
          close: Number(k.c),
          volume: Number(k.v),
        };
        this.lastKline.set(bar);
        this.klineHandlers.forEach((handler) => handler(bar, Boolean(k.x)));
      } catch {
        // ignore
      }
    };

    this.klineSocket.onclose = () => {
      this.klineConnected.set(false);
      if (this.klineHandlers.size > 0 && this.klineKey) {
        const [sym, intv] = this.klineKey.split(':');
        this.klineReconnectTimer = setTimeout(() => this.ensureKlineSocket(sym, intv), 2000);
      }
    };

    this.klineSocket.onerror = () => this.klineSocket?.close();
  }

  private unsubscribeKlines(clearHandlers = true): void {
    if (this.klineReconnectTimer) {
      clearTimeout(this.klineReconnectTimer);
      this.klineReconnectTimer = null;
    }
    this.klineSocket?.close();
    this.klineSocket = null;
    this.klineKey = null;
    this.klineConnected.set(false);
    if (clearHandlers) {
      this.klineHandlers.clear();
    }
  }

  private patchMiniTickers(list: BinanceMiniTicker[]): void {
    const current = { ...this.tickers() };
    let changed = false;

    for (const raw of list) {
      const symbol = raw.s;
      if (!TRACKED_SET.has(symbol)) {
        continue;
      }
      current[symbol] = this.mapMiniTicker(raw);
      changed = true;

      if (symbol === this.selectedSymbol()) {
        this.priceHistory = [...this.priceHistory.slice(-79), Number(raw.c)];
        this.sparkline.set(this.priceHistory);
      }
    }

    if (changed) {
      this.tickers.set(current);
      this.tickCount.update((n) => n + 1);
    }
  }

  private pushTrade(raw: BinanceTrade): void {
    const symbol = raw.s;
    if (!TRACKED_SET.has(symbol)) {
      return;
    }

    const price = Number(raw.p);
    const existing = this.tickers()[symbol];
    const open = existing?.openPrice || price;
    const next: TickerSnapshot = {
      symbol,
      price,
      openPrice: open,
      priceChangePercent: open ? ((price - open) / open) * 100 : (existing?.priceChangePercent ?? 0),
      highPrice: Math.max(existing?.highPrice ?? price, price),
      lowPrice: Math.min(existing?.lowPrice ?? price, price),
      volume: existing?.volume ?? 0,
      quoteVolume: existing?.quoteVolume ?? 0,
    };

    this.tickers.update((map) => ({ ...map, [symbol]: next }));
    this.tickCount.update((n) => n + 1);

    if (symbol === this.selectedSymbol()) {
      this.priceHistory = [...this.priceHistory.slice(-79), price];
      this.sparkline.set(this.priceHistory);

      const tick: LiveTradeTick = {
        symbol,
        price,
        quantity: Number(raw.q),
        time: raw.T,
        isBuyerMaker: raw.m,
      };
      this.trades.update((list) => [tick, ...list].slice(0, 40));
    }
  }

  private mapRestTicker(raw: BinanceRestTicker): TickerSnapshot {
    const price = Number(raw.lastPrice);
    const open = Number(raw.openPrice || raw.lastPrice);
    return {
      symbol: raw.symbol,
      price,
      openPrice: open,
      priceChangePercent: Number(raw.priceChangePercent),
      highPrice: Number(raw.highPrice),
      lowPrice: Number(raw.lowPrice),
      volume: Number(raw.volume),
      quoteVolume: Number(raw.quoteVolume),
    };
  }

  private mapMiniTicker(raw: BinanceMiniTicker): TickerSnapshot {
    const price = Number(raw.c);
    const open = Number(raw.o) || price;
    return {
      symbol: raw.s,
      price,
      openPrice: open,
      priceChangePercent: open ? ((price - open) / open) * 100 : 0,
      highPrice: Number(raw.h),
      lowPrice: Number(raw.l),
      volume: Number(raw.v),
      quoteVolume: Number(raw.q),
    };
  }
}

interface BinanceRestTicker {
  symbol: string;
  lastPrice: string;
  openPrice: string;
  priceChangePercent: string;
  highPrice: string;
  lowPrice: string;
  volume: string;
  quoteVolume: string;
}

interface BinanceMiniTicker {
  s: string;
  c: string;
  o: string;
  h: string;
  l: string;
  v: string;
  q: string;
}

interface BinanceTrade {
  s: string;
  p: string;
  q: string;
  T: number;
  m: boolean;
}

interface BinanceKlineMessage {
  k: {
    t: number;
    o: string;
    h: string;
    l: string;
    c: string;
    v: string;
    x: boolean;
  };
}
