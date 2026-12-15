import { normalizarCambioPagina } from '../../../../shared/utils/paginacion.util';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TableModule } from 'primeng/table';
import { ToastModule } from 'primeng/toast';
import { PaginatorModule } from 'primeng/paginator';
import { SkeletonModule } from 'primeng/skeleton';
import { MessageService } from 'primeng/api';
import { PagoService } from '../../../../core/services/pago.service';
import { PagoListResponse } from '../../../../models/response/pago-response';
import { resumenDeReferencia } from '../../../../shared/utils/referencia-pago.util';
import { AuthStore } from '../../../../store/auth.store';
import { VetIconComponent } from '../../../../shared/components/vet-icon/vet-icon.component';
import { OperacionComprobanteComponent } from '../../../../shared/components/operacion-comprobante/operacion-comprobante.component';
import { HistorialVentasComponent } from '../historial-ventas/historial-ventas.component';
import { ActivableDirective } from '../../../../core/directives/activable.directive';

@Component({
  selector: 'app-historial-pagos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [ActivableDirective, VetIconComponent, OperacionComprobanteComponent, HistorialVentasComponent, CommonModule, FormsModule, TableModule, ToastModule, PaginatorModule, SkeletonModule],
  providers: [MessageService],
  templateUrl: './historial-pagos.component.html',
  styleUrl: './historial-pagos.component.scss'
})
export class HistorialPagosComponent implements OnInit {
  private readonly pagoService  = inject(PagoService);
  private readonly messageService = inject(MessageService);
  readonly authStore             = inject(AuthStore);
  pagos          = signal<PagoListResponse[]>([]);
  cargando       = signal<boolean>(true);
  totalRecords   = signal<number>(0);
  currentPage    = signal<number>(0);
  pageSize       = signal<number>(10);

  // Panel derecho
  selectedPago   = signal<PagoListResponse | null>(null);
  showPanel      = signal<boolean>(false);

  pestana        = signal<'CITAS' | 'PRODUCTOS'>('CITAS');
  comprobantePagoId = signal<number | null>(null);

  filtroEstado   = signal<string>('');
  filtroMetodo   = signal<string>('');

  ngOnInit() {
    this.cargar();
  }

  get companyId(): number | undefined {
    return this.authStore.selectedEnterprise()?.establishmentId ?? this.authStore.companyId() ?? undefined;
  }

  cargar(event?: any) {
    if (event) {
      const cambio = normalizarCambioPagina(event, this.pageSize());
      this.currentPage.set(cambio.page);
      this.pageSize.set(cambio.rows);
    }
    this.cargando.set(true);
    this.pagoService.listarHistorialPorEmpresa(
      this.currentPage(),
      this.pageSize(),
      this.companyId,
      {
        estado: this.filtroEstado() || undefined,
        metodoPago: this.filtroMetodo() || undefined
      }
    ).subscribe({
      next: (res) => {
        this.pagos.set(res.data?.content ?? []);
        this.totalRecords.set((res.data as any)?.page?.totalElements ?? res.data?.totalElements ?? 0);
        this.cargando.set(false);
      },
      error: () => {
        this.messageService.add({ severity: 'error', summary: 'Error', detail: 'No se pudo cargar el historial de pagos.' });
        this.cargando.set(false);
      }
    });
  }

  verDetalle(pago: PagoListResponse) {
    this.selectedPago.set(pago);
    this.showPanel.set(true);
  }

  abrirComprobante(pago: PagoListResponse, evento?: Event) {
    evento?.stopPropagation();
    this.comprobantePagoId.set(pago.id);
  }

  comprobantePendiente(pago: PagoListResponse): boolean {
    return pago.receiptStatus === 'PENDING';
  }

  cerrarComprobante() {
    this.comprobantePagoId.set(null);
    this.cargar();
  }

  cerrarPanel() {
    this.showPanel.set(false);
    this.selectedPago.set(null);
  }

  onFiltroChange() {
    this.currentPage.set(0);
    this.cargar();
  }

  onEstadoChange(estado: string) {
    this.filtroEstado.set(estado);
    this.onFiltroChange();
  }

  onMetodoChange(metodo: string) {
    this.filtroMetodo.set(metodo);
    this.onFiltroChange();
  }

  avatarBadgeClass(estado: string | null, dark = false): string {
    if (dark) {
      switch (estado) {
        case 'PAID':             return 'bg-green-100 text-green-700';
        case 'PENDING_TRANSFER': return 'bg-blue-100 text-blue-700';
        case 'REJECTED':         return 'bg-red-100 text-red-600';
        case 'REFUNDED':         return 'bg-purple-100 text-purple-700';
        default:                 return 'bg-amber-100 text-amber-700';
      }
    }
    switch (estado) {
      case 'PAID':             return 'bg-green-50 text-green-700';
      case 'PENDING_TRANSFER': return 'bg-blue-50 text-blue-700';
      case 'REJECTED':         return 'bg-red-50 text-red-600';
      case 'REFUNDED':         return 'bg-purple-50 text-purple-700';
      default:                 return 'bg-amber-50 text-amber-700';
    }
  }

  estadoBadge(estado: string | null): string {
    switch (estado) {
      case 'PAID':             return 'bg-green-50 text-green-700 border border-green-200';
      case 'PENDING':          return 'bg-amber-50 text-amber-700 border border-amber-200';
      case 'PENDING_TRANSFER': return 'bg-blue-50 text-blue-700 border border-blue-200';
      case 'REJECTED':         return 'bg-red-50 text-red-700 border border-red-200';
      case 'REFUNDED':         return 'bg-purple-50 text-purple-700 border border-purple-200';
      default:                 return 'bg-slate-50 text-slate-600 border border-slate-200';
    }
  }

  estadoLabel(estado: string | null): string {
    switch (estado) {
      case 'PAID':             return 'Pagado';
      case 'PENDING':          return 'Pendiente';
      case 'PENDING_TRANSFER': return 'Transf. Pendiente';
      case 'REJECTED':         return 'Rechazado';
      case 'REFUNDED':         return 'Reembolsado';
      default:                 return estado ?? '—';
    }
  }

  estadoCitaBadge(estado: string | null): string {
    switch (estado) {
      case 'COMPLETADA':  return 'bg-green-50 text-green-700 border border-green-200';
      case 'EN_ATENCION': return 'bg-purple-50 text-purple-700 border border-purple-200';
      case 'CANCELADA':   return 'bg-red-50 text-red-700 border border-red-200';
      case 'PENDIENTE':
      case 'PROGRAMADA':  return 'bg-blue-50 text-blue-700 border border-blue-200';
      default:            return 'bg-slate-50 text-slate-600 border border-slate-200';
    }
  }

  formatFecha(fecha: string | null): string {
    if (!fecha) return '—';
    const d = new Date(fecha);
    return d.toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  formatMonto(monto: number | null): string {
    if (monto == null) return '—';
    return `S/ ${Number(monto).toFixed(2)}`;
  }

  referenciaDelPago(pago: PagoListResponse): string | null {
    return resumenDeReferencia(pago.metodoPago, pago.referenciaOperacion, pago.ultimosDigitos);
  }

  metodoPagoLabel(m: string | null): string {
    switch (m) {
      case 'YAPE': return 'Yape';
      case 'PLIN': return 'Plin';
      case 'EFECTIVO': return 'Efectivo';
      case 'TARJETA': return 'Tarjeta';
      case 'TRANSFERENCIA': return 'Transferencia';
      default: return m ?? '—';
    }
  }
}
