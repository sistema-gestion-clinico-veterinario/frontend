import { Component, HostListener, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Confirmation, ConfirmationService } from 'primeng/api';
import { VetIconComponent } from '../vet-icon/vet-icon.component';

@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  imports: [VetIconComponent],
  templateUrl: './confirm-dialog.component.html'
})
export class ConfirmDialogComponent {
  private readonly confirmationService = inject(ConfirmationService);

  readonly actual = signal<Confirmation | null>(null);

  constructor() {
    this.confirmationService.requireConfirmation$
      .pipe(takeUntilDestroyed())
      .subscribe(confirmacion => this.actual.set(confirmacion));
  }

  aceptar(): void {
    const confirmacion = this.actual();
    this.actual.set(null);
    confirmacion?.accept?.();
  }

  cancelar(): void {
    const confirmacion = this.actual();
    this.actual.set(null);
    confirmacion?.reject?.();
  }

  @HostListener('document:keydown.escape')
  alEscape(): void {
    if (this.actual()) this.cancelar();
  }
}
