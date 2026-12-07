import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PaginatorModule } from 'primeng/paginator';
import { normalizarCambioPagina } from '../../../../shared/utils/paginacion.util';
import { isDateRangeValid } from '../../../../core/utils/input-validation.util';
import { VentaLibreService } from '../../../../core/services/venta-libre.service';
import { VentaLibreResumenResponse } from '../../../../models/response/venta-libre-response';
import { AuthStore } from '../../../../store/auth.store';
import { VetIconComponent } from '../../../../shared/components/vet-icon/vet-icon.component';
import { OperacionComprobanteComponent } from '../../../../shared/components/operacion-comprobante/operacion-comprobante.component';

@Component({
  selector: 'app-historial-ventas',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, PaginatorModule, VetIconComponent, OperacionComprobanteComponent],
  templateUrl: './historial-ventas.component.html'
})
export class HistorialVentasComponent implements OnInit {
  private readonly ventaLibreService = inject(VentaLibreService);
  private readonly authStore = inject(AuthStore);

  ventas = signal<VentaLibreResumenResponse[]>([]);
  cargando = signal(true);
  error = signal<string | null>(null);
  totalRecords = signal(0);
  currentPage = signal(0);
  pageSize = signal(10);
  ventaDetalleId = signal<number | null>(null);
  filtroDesde = '';
  filtroHasta = '';

  get companyId(): number | undefined {
    return this.authStore.selectedEnterprise()?.establishmentId ?? this.authStore.companyId() ?? undefined;
  }

  ngOnInit(): void {
    this.cargar();
  }

  filtrar(): void {
    this.currentPage.set(0);
    this.cargar();
  }

  cargar(event?: unknown): void {
    if (event) {
      const cambio = normalizarCambioPagina(event as never, this.pageSize());
      this.currentPage.set(cambio.page);
      this.pageSize.set(cambio.rows);
    }
    if (!isDateRangeValid(this.filtroDesde, this.filtroHasta)) {
      this.error.set('La fecha final no puede ser anterior a la inicial.');
      return;
    }
    this.error.set(null);
    this.cargando.set(true);
    this.ventaLibreService.listar(this.companyId, this.currentPage(), this.pageSize(),
      this.filtroDesde || undefined, this.filtroHasta || undefined).subscribe({
      next: res => {
        this.ventas.set(res.data?.content ?? []);
        this.totalRecords.set(res.data?.page?.totalElements ?? res.data?.totalElements ?? 0);
        this.cargando.set(false);
      },
      error: err => {
        this.error.set(err?.error?.message ?? 'No se pudo cargar el historial de ventas.');
        this.cargando.set(false);
      }
    });
  }

  metodoLabel(metodo: string | null | undefined): string {
    const etiquetas: Record<string, string> = { EFECTIVO: 'Efectivo', YAPE: 'Yape', PLIN: 'Plin', TARJETA: 'Tarjeta', TRANSFERENCIA: 'Transferencia' };
    return metodo ? (etiquetas[metodo] ?? metodo) : '—';
  }

  formatMonto(monto: number | null | undefined): string {
    return `S/ ${Number(monto ?? 0).toFixed(2)}`;
  }

  formatFecha(fecha: string | null | undefined): string {
    if (!fecha) return '—';
    return new Date(fecha).toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
}
