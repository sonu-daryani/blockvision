import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/landing/landing').then((m) => m.LandingPage),
  },
  {
    path: 'pricing',
    loadComponent: () => import('./pages/pricing/pricing').then((m) => m.PricingPage),
  },
  {
    path: 'coins',
    loadComponent: () => import('./pages/coins/coins').then((m) => m.CoinsPage),
  },
  {
    path: 'coins/:symbol',
    loadComponent: () => import('./pages/coin-detail/coin-detail').then((m) => m.CoinDetailPage),
  },
  {
    path: 'auth',
    loadComponent: () => import('./pages/auth/auth').then((m) => m.AuthPage),
  },
  {
    path: 'live',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/live-trade/live-trade').then((m) => m.LiveTradePage),
  },
  {
    path: 'charts',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/charts/charts').then((m) => m.ChartsPage),
  },
  {
    path: 'indication',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/indication/indication').then((m) => m.IndicationPage),
  },
  { path: '**', redirectTo: '' },
];
