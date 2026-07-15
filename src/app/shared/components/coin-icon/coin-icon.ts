import { Component, computed, effect, input, signal } from '@angular/core';

const LOCAL_EXT: Record<string, 'svg' | 'png'> = {
  BTC: 'svg',
  ETH: 'svg',
  SOL: 'svg',
  BNB: 'svg',
  XRP: 'svg',
  ADA: 'svg',
  DOGE: 'svg',
  AVAX: 'svg',
  DOT: 'svg',
  LINK: 'svg',
  LTC: 'svg',
  ATOM: 'svg',
  UNI: 'svg',
  NEAR: 'svg',
  APT: 'svg',
  OP: 'svg',
  FIL: 'svg',
  TRX: 'svg',
  ARB: 'png',
  SUI: 'png',
};

@Component({
  selector: 'app-coin-icon',
  templateUrl: './coin-icon.html',
  styleUrl: './coin-icon.scss',
})
export class CoinIconComponent {
  readonly symbol = input.required<string>();
  readonly size = input(28);
  readonly failed = signal(false);

  readonly base = computed(() => this.symbol().replace(/USDT$/i, '').toUpperCase());

  readonly src = computed(() => {
    const base = this.base();
    const ext = LOCAL_EXT[base] ?? 'svg';
    return `/coins/${base.toLowerCase()}.${ext}`;
  });

  readonly label = computed(() => this.base());

  constructor() {
    effect(() => {
      this.symbol();
      this.failed.set(false);
    });
  }

  onError(): void {
    this.failed.set(true);
  }
}
