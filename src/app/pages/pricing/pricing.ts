import { Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { UsageService } from '../../core/services/usage.service';
import { PlanTier, PricingPlan } from '../../core/models/trade.models';

@Component({
  selector: 'app-pricing',
  imports: [RouterLink],
  templateUrl: './pricing.html',
  styleUrl: './pricing.scss',
})
export class PricingPage {
  private readonly auth = inject(AuthService);
  private readonly usage = inject(UsageService);
  private readonly router = inject(Router);

  readonly plans: PricingPlan[] = [
    {
      id: 'free',
      name: 'Free',
      price: '$0',
      period: 'forever',
      description: 'Watch the live tape after you sign in.',
      features: [
        'Coin listings + live Binance updates',
        'Trading charts across timeframes',
        '1 indicator analysis',
        '1 Claude / Ollama agent suggestion',
      ],
      cta: 'Start free',
    },
    {
      id: 'pro',
      name: 'Pro',
      price: '$29',
      period: '/ month',
      description: 'Unlimited indication for active desks.',
      features: [
        'Everything in Free',
        'Unlimited indicator runs',
        'Unlimited agent suggestions',
        'Claude + Ollama provider switch',
      ],
      highlighted: true,
      cta: 'Go Pro',
    },
    {
      id: 'elite',
      name: 'Elite',
      price: '$79',
      period: '/ month',
      description: 'Priority signal workflow for heavier desks.',
      features: [
        'Everything in Pro',
        'Priority model routing',
        'Multi-pair indication packs',
        'Early access to new agents',
      ],
      cta: 'Go Elite',
    },
  ];

  choose(plan: PlanTier): void {
    if (!this.auth.isAuthenticated()) {
      void this.router.navigate(['/auth'], {
        queryParams: { mode: 'signup', redirect: '/pricing' },
      });
      return;
    }

    if (plan === 'free') {
      void this.router.navigateByUrl('/live');
      return;
    }

    this.auth.upgradePlan(plan);
    this.usage.refresh();
    void this.router.navigateByUrl('/indication');
  }

  currentPlan(): PlanTier {
    return this.auth.plan();
  }

  isAuthed(): boolean {
    return this.auth.isAuthenticated();
  }
}
