import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { CajaService } from '../../../core/services/caja.service';
import { PagoService } from '../../../core/services/pago.service';
import { VentaLibreService } from '../../../core/services/venta-libre.service';
import { NotaVentaPdfService } from '../../../core/services/nota-venta-pdf.service';
import { EncabezadoEmpresaPdfService } from '../../../core/services/encabezado-empresa-pdf.service';
import { ApiResponse } from '../../../models/response/api-response';
import { ComprobanteOperacionResponse } from '../../../models/response/comprobante-operacion-response';
import { NotaVentaPreview } from '../../../models/pdf/pdf.model';
import { VetIconComponent } from '../vet-icon/vet-icon.component';

interface LineaDetalle {
  descripcion: string;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
}

const METODOS: Record<string, string> = {
  EFECTIVO: 'Efectivo', YAPE: 'Yape', PLIN: 'Plin', TARJETA: 'Tarjeta', TRANSFERENCIA: 'Transferencia'
};

@Component({
  selector: 'app-operacion-comprobante',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VetIconComponent],
  templateUrl: './operacion-comprobante.component.html'
})
export class OperacionComprobanteComponent implements OnInit, OnDestroy {
  private readonly cajaService = inject(CajaService);
  private readonly pagoService = inject(PagoService);
  private readonly ventaLibreService = inject(VentaLibreService);
  private readonly notaVentaPdf = inject(NotaVentaPdfService);
  private readonly encabezado = inject(EncabezadoEmpresaPdfService);
  private readonly sanitizer = inject(DomSanitizer);

  readonly movimientoId = input<number | null>(null);
  readonly pagoId = input<number | null>(null);
  readonly ventaId = input<number | null>(null);
  readonly companyId = input<number>(0);
  readonly cerrado = output<void>();

  readonly cargando = signal(true);
  readonly error = signal<string | null>(null);
  readonly datos = signal<ComprobanteOperacionResponse | null>(null);
  readonly generando = signal(false);
  readonly errorComprobante = signal<string | null>(null);
  readonly preview = signal<(NotaVentaPreview & { safeUrl: SafeResourceUrl }) | null>(null);

  readonly esCita = computed(() => this.datos()?.tipo === 'CITA');
  readonly pago = computed(() => this.datos()?.pago ?? null);
  readonly cuenta = computed(() => this.datos()?.cuenta ?? null);
  readonly venta = computed(() => this.datos()?.venta ?? null);
  readonly comprobantePendiente = computed(() => this.pago()?.receiptStatus === 'PENDING');

  readonly titulo = computed(() => this.esCita()
    ? `Cita ${this.cuenta()?.numeroCita ?? this.pago()?.numeroCita ?? ''}`.trim()
    : `Venta ${this.venta()?.numeroVenta ?? ''}`.trim());

  readonly lineas = computed<LineaDetalle[]>(() => {
    if (this.esCita()) {
      return (this.cuenta()?.detalles ?? []).map(d => ({
        descripcion: d.descripcion, cantidad: d.cantidad, precioUnitario: d.precioUnitario, subtotal: d.subtotal
      }));
    }
    return (this.venta()?.items ?? []).map(i => ({
      descripcion: i.productoNombre, cantidad: i.cantidad, precioUnitario: i.precioUnitario, subtotal: i.subtotal
    }));
  });

  readonly cliente = computed(() => this.esCita() ? this.cuenta()?.apoderadoNombre : this.venta()?.clienteNombre);
  readonly metodo = computed(() => this.metodoLabel(this.esCita() ? this.pago()?.metodoPago : this.venta()?.metodoPago));
  readonly montoCobrado = computed(() => this.esCita() ? this.pago()?.monto : this.venta()?.total);
  readonly recibido = computed(() => this.esCita() ? this.pago()?.montoRecibido : this.venta()?.montoRecibido);
  readonly cambio = computed(() => this.esCita() ? this.pago()?.cambio : this.venta()?.cambio);
  readonly fecha = computed(() => this.esCita() ? this.pago()?.fechaPago : this.venta()?.fecha);

  ngOnInit(): void {
    this.origen().subscribe({
      next: r => {
        this.datos.set(r.data);
        this.cargando.set(false);
      },
      error: err => {
        this.error.set(err?.error?.message ?? 'No se pudo cargar el detalle de la operación.');
        this.cargando.set(false);
      }
    });
  }

  ngOnDestroy(): void {
    this.notaVentaPdf.liberar(this.preview());
  }

  private origen(): Observable<ApiResponse<ComprobanteOperacionResponse>> {
    const movimiento = this.movimientoId();
    if (movimiento != null) return this.cajaService.comprobanteDeMovimiento(movimiento);
    const pago = this.pagoId();
    if (pago != null) return this.pagoService.comprobanteDePago(pago);
    return this.ventaLibreService.obtener(this.ventaId() ?? 0).pipe(
      map(r => ({ ...r, data: { tipo: 'VENTA', venta: r.data } as ComprobanteOperacionResponse }))
    );
  }

  metodoLabel(metodo: string | null | undefined): string {
    return metodo ? (METODOS[metodo] ?? metodo) : '—';
  }

  formatMonto(valor: number | null | undefined): string {
    return `S/ ${Number(valor ?? 0).toFixed(2)}`;
  }

  formatFecha(valor: string | null | undefined): string {
    if (!valor) return '—';
    const fecha = new Date(valor);
    return Number.isNaN(fecha.getTime()) ? valor : fecha.toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' });
  }

  async verComprobante(): Promise<void> {
    const datos = this.datos();
    if (!datos || this.generando()) return;
    this.generando.set(true);
    this.errorComprobante.set(null);
    try {
      const { empresa, logoDataUrl } = await this.encabezado.obtener(this.companyId() || datos.cuenta?.companyId || 0);
      const nuevo = datos.tipo === 'CITA' && datos.cuenta && datos.pago
        ? await this.notaVentaPdf.mostrar(datos.cuenta, datos.pago, empresa, logoDataUrl)
        : await this.notaVentaPdf.mostrarVentaLibre(datos.venta!, empresa, logoDataUrl);
      this.notaVentaPdf.liberar(this.preview());
      this.preview.set({ ...nuevo, safeUrl: this.sanitizer.bypassSecurityTrustResourceUrl(nuevo.url) });
      this.confirmarComprobante(true);
    } catch (e) {
      const detalle = e instanceof Error ? e.message : 'No se pudo generar la nota de venta';
      this.errorComprobante.set('No se pudo generar el comprobante. Inténtalo nuevamente.');
      this.confirmarComprobante(false, detalle);
    } finally {
      this.generando.set(false);
    }
  }

  private confirmarComprobante(generado: boolean, detalle?: string): void {
    const pago = this.pago();
    if (!pago || (generado && !this.comprobantePendiente())) return;
    if (!generado && pago.receiptStatus !== 'PENDING') return;
    this.pagoService.reportarComprobante(pago.id, generado, detalle).subscribe({
      next: () => {
        if (!generado) return;
        const actual = this.datos();
        if (actual?.pago) this.datos.set({ ...actual, pago: { ...actual.pago, receiptStatus: 'GENERATED' } });
      },
      error: () => undefined
    });
  }

  volverAlDetalle(): void {
    this.notaVentaPdf.liberar(this.preview());
    this.preview.set(null);
  }

  descargar(): void {
    const actual = this.preview();
    if (actual) this.notaVentaPdf.descargar(actual);
  }

  cerrar(): void {
    this.cerrado.emit();
  }
}
