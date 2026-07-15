import { Injectable, computed, inject, signal } from '@angular/core';
import { AuthService } from './auth.service';
import { UsageQuota } from '../models/trade.models';

const USAGE_KEY = 'blockvision_usage';

interface StoredUsage {
  userId: string;
  agentSuggestionsUsed: number;
  indicatorsUsed: number;
}

@Injectable({ providedIn: 'root' })
export class UsageService {
  private readonly auth = inject(AuthService);
  private readonly usage = signal<StoredUsage | null>(this.readForCurrentUser());

  readonly quota = computed<UsageQuota>(() => {
    const paid = this.auth.isPaid();
    const current = this.usage();
    return {
      agentSuggestionsUsed: current?.agentSuggestionsUsed ?? 0,
      indicatorsUsed: current?.indicatorsUsed ?? 0,
      agentSuggestionsLimit: paid ? Number.POSITIVE_INFINITY : 1,
      indicatorsLimit: paid ? Number.POSITIVE_INFINITY : 1,
    };
  });

  readonly canUseAgent = computed(() => {
    const q = this.quota();
    return q.agentSuggestionsUsed < q.agentSuggestionsLimit;
  });

  readonly canUseIndicator = computed(() => {
    const q = this.quota();
    return q.indicatorsUsed < q.indicatorsLimit;
  });

  refresh(): void {
    this.usage.set(this.readForCurrentUser());
  }

  consumeAgent(): boolean {
    if (!this.canUseAgent()) {
      return false;
    }
    this.bump('agentSuggestionsUsed');
    return true;
  }

  consumeIndicator(): boolean {
    if (!this.canUseIndicator()) {
      return false;
    }
    this.bump('indicatorsUsed');
    return true;
  }

  private bump(field: 'agentSuggestionsUsed' | 'indicatorsUsed'): void {
    const user = this.auth.user();
    if (!user) {
      return;
    }

    const all = this.readAll();
    const existing = all.find((u) => u.userId === user.id) ?? {
      userId: user.id,
      agentSuggestionsUsed: 0,
      indicatorsUsed: 0,
    };

    const next: StoredUsage = {
      ...existing,
      [field]: existing[field] + 1,
    };

    const others = all.filter((u) => u.userId !== user.id);
    localStorage.setItem(USAGE_KEY, JSON.stringify([...others, next]));
    this.usage.set(next);
  }

  private readForCurrentUser(): StoredUsage | null {
    const user = this.auth.user();
    if (!user) {
      return null;
    }
    return this.readAll().find((u) => u.userId === user.id) ?? {
      userId: user.id,
      agentSuggestionsUsed: 0,
      indicatorsUsed: 0,
    };
  }

  private readAll(): StoredUsage[] {
    try {
      const raw = localStorage.getItem(USAGE_KEY);
      return raw ? (JSON.parse(raw) as StoredUsage[]) : [];
    } catch {
      return [];
    }
  }
}
