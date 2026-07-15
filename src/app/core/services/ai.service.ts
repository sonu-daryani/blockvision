import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  AgentAnalysis,
  AiProvider,
  IndicatorResult,
  TickerSnapshot,
} from '../models/trade.models';

@Injectable({ providedIn: 'root' })
export class AiService {
  private readonly http = inject(HttpClient);

  async analyze(input: {
    provider: AiProvider;
    symbol: string;
    ticker: TickerSnapshot | null;
    indicators: IndicatorResult | null;
    ollamaModel?: string;
  }): Promise<AgentAnalysis> {
    const body = {
      provider: input.provider,
      symbol: input.symbol,
      price: input.ticker?.price,
      changePercent: input.ticker?.priceChangePercent,
      volume: input.ticker?.volume,
      indicators: input.indicators,
      model: input.ollamaModel ?? environment.defaultOllamaModel,
    };

    const res = await firstValueFrom(
      this.http.post<{ content: string; model: string; provider: AiProvider }>(
        `${environment.apiBaseUrl}/api/analyze`,
        body,
      ),
    );

    return {
      provider: res.provider,
      model: res.model,
      content: res.content,
      createdAt: new Date().toISOString(),
    };
  }
}
