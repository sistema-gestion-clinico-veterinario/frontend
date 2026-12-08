import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CajaService } from '../../../../core/services/caja.service';
import { CitaResponse } from '../../../../models/response/cita-response';
import { DevolucionPendienteResponse, MetodoDigital } from '../../../../models/response/movimiento-caja-response';
import { errorDeOperacion, etiquetaReferencia } from '../../../../shared/utils/referencia-pago.util';
import { VetIconComponent } from '../../../../shared/components/vet-icon/vet-icon.component';

type FilaDevolucion = DevolucionPendienteResponse['porMetodo'][number];

@Component({
  selector: 'app-devolucion-pago-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [FormsModule, VetIconComponent],
  templateUrl: './devolucion-pago-dialog.component.html'
})
export class DevolucionPagoDialogComponent implements OnInit {
  private readonly cajaService = inject(CajaService);

  readonly cita = input.required<CitaResponse>();
  readonly closed = output<void>();
  readonly registrada = output<number>();

  readonly cargando = signal(true);
  readonly enviando = signal(false);
  readonly error = signal('');
  readonly pendiente = signal<DevolucionPendienteResponse | null>(null);
  readonly referencias = signal<Record<string, string>>({});

  readonly erroresPorMetodo = computed(() => {
    const errores: Record<string, string | null> = {};
    for (const fila of this.pendiente()?.porMetodo ?? []) {
      errores[fila.metodoPago] = fila.exigeReferencia
        ? errorDeOperacion(fila.metodoPago, this.referencias()[fila.metodoPago])
        : null;
    }
    return errores;
  });

  readonly puedeRegistrar = computed(() =>
    !this.enviando() && (this.pendiente()?.porMetodo.length ?? 0) > 0
    && Object.values(this.erroresPorMetodo()).every(error => error === null));

  ngOnInit(): void {
    this.cajaService.devolucionPendiente(this.cita().id).subscribe({
      next: res => {
        this.pendiente.set(res.data ?? null);
        this.cargando.set(false);
      },
      error: err => {
        this.error.set(err?.error?.message ?? 'No se pudo preparar la devolución.');
        this.cargando.set(false);
      }
    });
  }

  etiqueta(fila: FilaDevolucion): string {
    return fila.metodoPago === 'EFECTIVO' ? 'Efectivo' : fila.metodoPago === 'YAPE' ? 'Yape'
      : fila.metodoPago === 'PLIN' ? 'Plin' : 'Tarjeta';
  }

  etiquetaDeLaReferencia(fila: FilaDevolucion): string {
    return `${etiquetaReferencia(fila.metodoPago)} de la devolución`;
  }

  indicacion(fila: FilaDevolucion): string {
    if (fila.metodoPago === 'EFECTIVO') return 'Entrega el efectivo al cliente.';
    if (fila.metodoPago === 'TARJETA') return 'Anula o devuelve el cobro en el POS y anota el número de autorización de esa operación.';
    return 'Devuélvelo desde la app y anota el número de operación de esa devolución.';
  }

  cambiarReferencia(fila: FilaDevolucion, valor: string): void {
    this.referencias.update(actuales => ({ ...actuales, [fila.metodoPago]: valor }));
  }

  registrar(): void {
    if (!this.puedeRegistrar()) return;
    const enviar: Partial<Record<MetodoDigital, string>> = {};
    for (const fila of this.pendiente()?.porMetodo ?? []) {
      if (fila.exigeReferencia && fila.metodoPago !== 'EFECTIVO') {
        enviar[fila.metodoPago] = (this.referencias()[fila.metodoPago] ?? '').trim();
      }
    }
    this.enviando.set(true);
    this.error.set('');
    this.cajaService.registrarDevolucion(this.cita().id, enviar).subscribe({
      next: () => {
        this.enviando.set(false);
        this.registrada.emit(Number(this.pendiente()?.total ?? 0));
      },
      error: err => {
        this.enviando.set(false);
        this.error.set(err?.error?.message ?? 'No se pudo registrar la devolución.');
      }
    });
  }
}
