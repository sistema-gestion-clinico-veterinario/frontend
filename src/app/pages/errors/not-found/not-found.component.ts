import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { resolveInitialRoute } from '../../../core/routing/initial-route';
import { AuthStore } from '../../../store/auth.store';
import { VetIconComponent } from '../../../shared/components/vet-icon/vet-icon.component';

@Component({
  selector: 'app-not-found',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [VetIconComponent],
  templateUrl: './not-found.component.html'
})
export class NotFoundComponent {
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly authStore = inject(AuthStore);

  readonly haySesion = (this.authStore.menu() ?? []).length > 0;

  volver(): void {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      this.location.back();
      return;
    }
    this.irAlInicio();
  }

  irAlInicio(): void {
    const destino = this.haySesion
      ? resolveInitialRoute(this.authStore.menu() ?? [], this.authStore.activeRolePurpose())
      : '/login';
    this.router.navigateByUrl(destino);
  }
}
