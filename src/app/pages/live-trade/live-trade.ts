import { CurrencyPipe, DecimalPipe, PercentPipe } from '@angular/common';
import { Component, OnDestroy, OnInit, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MarketService } from '../../core/services/market.service';
import { AuthService } from '../../core/services/auth.service';
import { CoinIconComponent } from '../../shared/components/coin-icon/coin-icon';

@Component({
  selector: 'app-live-trade',
  imports: [CurrencyPipe, DecimalPipe, PercentPipe, RouterLink, CoinIconComponent],
  templateUrl: './live-trade.html',
  styleUrl: './live-trade.scss',
})
export class LiveTradePage implements OnInit, OnDestroy {
  readonly market = inject(MarketService);
  readonly auth = inject(AuthService);
  readonly priceFlash = signal<'up' | 'down' | null>(null);

  readonly selected = computed(() => this.market.tickers()[this.market.selectedSymbol()] ?? null);
  readonly sparkPoints = computed(() => {
    const values = this.market.sparkline();
    if (values.length < 2) {
      return '';
    }
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min || 1;
    return values
      .map((v, i) => {
        const x = (i / (values.length - 1)) * 100;
        const y = 36 - ((v - min) / span) * 32;
        return `${x},${y}`;
      })
      .join(' ');
  });

  private lastPrice = 0;
  private flashTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    effect(() => {
      const price = this.selected()?.price;
      if (price == null) {
        return;
      }
      if (this.lastPrice && price !== this.lastPrice) {
        this.priceFlash.set(price > this.lastPrice ? 'up' : 'down');
        if (this.flashTimer) {
          clearTimeout(this.flashTimer);
        }
        this.flashTimer = setTimeout(() => this.priceFlash.set(null), 420);
      }
      this.lastPrice = price;
    });
  }

  ngOnInit(): void {
    void this.market.bootstrap();
  }

  ngOnDestroy(): void {
    if (this.flashTimer) {
      clearTimeout(this.flashTimer);
    }
    this.market.release();
  }

  select(symbol: string): void {
    this.lastPrice = 0;
    this.market.selectSymbol(symbol);
  }

  formatTime(ms: number): string {
    const d = new Date(ms);
    return d.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
  }
}
