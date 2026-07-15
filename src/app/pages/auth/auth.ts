import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { UsageService } from '../../core/services/usage.service';

@Component({
  selector: 'app-auth',
  imports: [FormsModule, RouterLink],
  templateUrl: './auth.html',
  styleUrl: './auth.scss',
})
export class AuthPage {
  private readonly auth = inject(AuthService);
  private readonly usage = inject(UsageService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly mode = signal<'signin' | 'signup'>(
    this.route.snapshot.queryParamMap.get('mode') === 'signup' ? 'signup' : 'signin',
  );
  readonly error = signal('');
  name = '';
  email = '';
  password = '';

  setMode(mode: 'signin' | 'signup'): void {
    this.mode.set(mode);
    this.error.set('');
  }

  submit(): void {
    this.error.set('');
    const result =
      this.mode() === 'signup'
        ? this.auth.signUp(this.name, this.email, this.password)
        : this.auth.signIn(this.email, this.password);

    if (!result.ok) {
      this.error.set(result.error);
      return;
    }

    this.usage.refresh();
    const redirect = this.route.snapshot.queryParamMap.get('redirect') || '/live';
    void this.router.navigateByUrl(redirect);
  }
}
