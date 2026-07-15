import { Injectable, computed, signal } from '@angular/core';
import { AuthSession, PlanTier, User } from '../models/trade.models';

const SESSION_KEY = 'blockvision_session';
const USERS_KEY = 'blockvision_users';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly session = signal<AuthSession | null>(this.readSession());

  readonly user = computed(() => this.session()?.user ?? null);
  readonly isAuthenticated = computed(() => !!this.session());
  readonly plan = computed<PlanTier>(() => this.session()?.user.plan ?? 'free');
  readonly isPaid = computed(() => {
    const plan = this.plan();
    return plan === 'pro' || plan === 'elite';
  });

  signUp(name: string, email: string, password: string): { ok: true } | { ok: false; error: string } {
    const users = this.readUsers();
    const normalized = email.trim().toLowerCase();

    if (!name.trim() || !normalized || password.length < 6) {
      return { ok: false, error: 'Name, email, and a password of at least 6 characters are required.' };
    }

    if (users.some((u) => u.email === normalized)) {
      return { ok: false, error: 'An account with this email already exists.' };
    }

    const user: User & { password: string } = {
      id: crypto.randomUUID(),
      name: name.trim(),
      email: normalized,
      password,
      plan: 'free',
      createdAt: new Date().toISOString(),
    };

    users.push(user);
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
    this.persistSession(user);
    return { ok: true };
  }

  signIn(email: string, password: string): { ok: true } | { ok: false; error: string } {
    const users = this.readUsers();
    const normalized = email.trim().toLowerCase();
    const match = users.find((u) => u.email === normalized && u.password === password);

    if (!match) {
      return { ok: false, error: 'Invalid email or password.' };
    }

    this.persistSession(match);
    return { ok: true };
  }

  signOut(): void {
    localStorage.removeItem(SESSION_KEY);
    this.session.set(null);
  }

  upgradePlan(plan: PlanTier): void {
    const current = this.session();
    if (!current || plan === 'free') {
      return;
    }

    const users = this.readUsers();
    const idx = users.findIndex((u) => u.id === current.user.id);
    if (idx >= 0) {
      users[idx] = { ...users[idx], plan };
      localStorage.setItem(USERS_KEY, JSON.stringify(users));
    }

    const next: AuthSession = {
      ...current,
      user: { ...current.user, plan },
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(next));
    this.session.set(next);
  }

  private persistSession(user: User & { password?: string }): void {
    const { password: _, ...safeUser } = user;
    const next: AuthSession = {
      user: safeUser,
      token: crypto.randomUUID(),
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(next));
    this.session.set(next);
  }

  private readSession(): AuthSession | null {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      return raw ? (JSON.parse(raw) as AuthSession) : null;
    } catch {
      return null;
    }
  }

  private readUsers(): Array<User & { password: string }> {
    try {
      const raw = localStorage.getItem(USERS_KEY);
      return raw ? (JSON.parse(raw) as Array<User & { password: string }>) : [];
    } catch {
      return [];
    }
  }
}
