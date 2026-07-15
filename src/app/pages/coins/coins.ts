import { CurrencyPipe, DecimalPipe, PercentPipe } from '@angular/common';
import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MarketService } from '../../core/services/market.service';
import { AuthService } from '../../core/services/auth.service';
import { MarketPair, TickerSnapshot } from '../../core/models/trade.models';
import { CoinIconComponent } from '../../shared/components/coin-icon/coin-icon';

type SortKey = 'name' | 'price' | 'change' | 'volume';

interface CoinRow {
  pair: MarketPair;
  tick: TickerSnapshot | null;
}

@Component({
  selector: 'app-coins',
  imports: [FormsModule, CurrencyPipe, DecimalPipe, PercentPipe, RouterLink, CoinIconComponent],
  templateUrl: './coins.html',
  styleUrl: './coins.scss',
})
export class CoinsPage implements OnInit, OnDestroy {
  readonly market = inject(MarketService);
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly query = signal('');
  readonly sortKey = signal<SortKey>('volume');
  readonly sortDir = signal<'asc' | 'desc'>('desc');

  readonly rows = computed<CoinRow[]>(() => {
    const q = this.query().trim().toLowerCase();
    const tickers = this.market.tickers();
    let list = this.market.pairs.map((pair) => ({
      pair,
      tick: tickers[pair.symbol] ?? null,
    }));

    if (q) {
      list = list.filter(
        (row) =>
          row.pair.base.toLowerCase().includes(q) ||
          row.pair.label.toLowerCase().includes(q) ||
          row.pair.symbol.toLowerCase().includes(q),
      );
    }

    const key = this.sortKey();
    const dir = this.sortDir() === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      const av = this.sortValue(a, key);
      const bv = this.sortValue(b, key);
      if (typeof av === 'string' && typeof bv === 'string') {
        return av.localeCompare(bv) * dir;
      }
      return ((av as number) - (bv as number)) * dir;
    });
  });

  ngOnInit(): void {
    void this.market.bootstrap();
  }

  ngOnDestroy(): void {
    this.market.release();
  }

  setSort(key: SortKey): void {
    if (this.sortKey() === key) {
      this.sortDir.update((d) => (d === 'asc' ? 'desc' : 'asc'));
      return;
    }
    this.sortKey.set(key);
    this.sortDir.set(key === 'name' ? 'asc' : 'desc');
  }

  openCharts(symbol: string): void {
    this.market.selectSymbol(symbol);
    if (!this.auth.isAuthenticated()) {
      void this.router.navigate(['/auth'], {
        queryParams: { mode: 'signin', redirect: '/charts' },
      });
      return;
    }
    void this.router.navigateByUrl('/charts');
  }

  openLive(symbol: string): void {
    this.market.selectSymbol(symbol);
    if (!this.auth.isAuthenticated()) {
      void this.router.navigate(['/auth'], {
        queryParams: { mode: 'signin', redirect: '/live' },
      });
      return;
    }
    void this.router.navigateByUrl('/live');
  }

  private sortValue(row: CoinRow, key: SortKey): string | number {
    switch (key) {
      case 'name':
        return row.pair.label;
      case 'price':
        return row.tick?.price ?? 0;
      case 'change':
        return row.tick?.priceChangePercent ?? 0;
      case 'volume':
        return row.tick?.quoteVolume ?? 0;
    }
  }
}
