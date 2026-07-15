import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CoinIconComponent } from '../../shared/components/coin-icon/coin-icon';

@Component({
  selector: 'app-landing',
  imports: [RouterLink, CoinIconComponent],
  templateUrl: './landing.html',
  styleUrl: './landing.scss',
})
export class LandingPage {
  readonly featured = [
    { base: 'BTC', label: 'Bitcoin' },
    { base: 'ETH', label: 'Ethereum' },
    { base: 'SOL', label: 'Solana' },
    { base: 'BNB', label: 'BNB' },
    { base: 'XRP', label: 'XRP' },
    { base: 'ADA', label: 'Cardano' },
    { base: 'DOGE', label: 'Dogecoin' },
    { base: 'AVAX', label: 'Avalanche' },
  ];
}
