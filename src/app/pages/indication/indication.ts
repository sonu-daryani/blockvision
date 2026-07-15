import { DecimalPipe, TitleCasePipe } from '@angular/common';
import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AgentAnalysis, AiProvider, IndicatorResult } from '../../core/models/trade.models';
import { AiService } from '../../core/services/ai.service';
import { AuthService } from '../../core/services/auth.service';
import { IndicatorService } from '../../core/services/indicator.service';
import { MarketService } from '../../core/services/market.service';
import { UsageService } from '../../core/services/usage.service';
import { UpgradeModalComponent } from '../../shared/components/upgrade-modal/upgrade-modal';
import { CoinIconComponent } from '../../shared/components/coin-icon/coin-icon';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-indication',
  imports: [FormsModule, DecimalPipe, TitleCasePipe, UpgradeModalComponent, CoinIconComponent],
  templateUrl: './indication.html',
  styleUrl: './indication.scss',
})
export class IndicationPage implements OnInit, OnDestroy {
  readonly market = inject(MarketService);
  readonly auth = inject(AuthService);
  readonly usage = inject(UsageService);
  private readonly indicators = inject(IndicatorService);
  private readonly ai = inject(AiService);

  readonly loadingIndicator = signal(false);
  readonly loadingAgent = signal(false);
  readonly indicator = signal<IndicatorResult | null>(null);
  readonly analysis = signal<AgentAnalysis | null>(null);
  readonly error = signal('');
  readonly showUpgrade = signal(false);
  readonly upgradeFeature = signal('AI indication');

  provider: AiProvider = 'claude';
  ollamaModel = environment.defaultOllamaModel;

  formatLimit(value: number): string {
    return Number.isFinite(value) ? String(value) : '∞';
  }

  ngOnInit(): void {
    this.usage.refresh();
    void this.market.bootstrap();
  }

  ngOnDestroy(): void {
    this.market.release();
  }

  async runIndicator(): Promise<void> {
    this.error.set('');
    if (!this.usage.canUseIndicator()) {
      this.upgradeFeature.set('indicator analysis');
      this.showUpgrade.set(true);
      return;
    }

    this.loadingIndicator.set(true);
    try {
      const closes = await this.market.getKlines(this.market.selectedSymbol(), '1m', 100);
      const result = this.indicators.compute(closes, this.market.getSelectedTicker());
      if (!this.usage.consumeIndicator()) {
        this.upgradeFeature.set('indicator analysis');
        this.showUpgrade.set(true);
        return;
      }
      this.indicator.set(result);
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'Could not compute indicators.');
    } finally {
      this.loadingIndicator.set(false);
    }
  }

  async runAgent(): Promise<void> {
    this.error.set('');
    if (!this.usage.canUseAgent()) {
      this.upgradeFeature.set('agent suggestions');
      this.showUpgrade.set(true);
      return;
    }

    this.loadingAgent.set(true);
    try {
      if (!this.indicator()) {
        const closes = await this.market.getKlines(this.market.selectedSymbol(), '1m', 100);
        this.indicator.set(this.indicators.compute(closes, this.market.getSelectedTicker()));
      }

      const result = await this.ai.analyze({
        provider: this.provider,
        symbol: this.market.selectedSymbol(),
        ticker: this.market.getSelectedTicker(),
        indicators: this.indicator(),
        ollamaModel: this.ollamaModel,
      });

      if (!this.usage.consumeAgent()) {
        this.upgradeFeature.set('agent suggestions');
        this.showUpgrade.set(true);
        return;
      }

      this.analysis.set(result);
    } catch (err) {
      this.error.set(
        err instanceof Error
          ? err.message
          : 'AI analysis failed. Ensure the local AI proxy is running on port 3001.',
      );
    } finally {
      this.loadingAgent.set(false);
    }
  }
}
