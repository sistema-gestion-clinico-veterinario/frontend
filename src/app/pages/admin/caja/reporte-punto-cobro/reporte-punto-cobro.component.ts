import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CajaService } from '../../../../core/services/caja.service';
import { PuntoCobroAsignado, ReportePuntoCobro } from '../../../../models/response/reporte-punto-cobro';
import { VetIconComponent } from '../../../../shared/components/vet-icon/vet-icon.component';

export type PeriodoReporte = 'HOY' | 'SEMANA' | 'MES' | 'RANGO';

const METODOS: Record<string, string> = {
  EFECTIVO: 'Efectivo', YAPE: 'Yape', PLIN: 'Plin', TARJETA: 'Tarjeta', TRANSFERENCIA: 'Transferencia'
};

export function fechaIso(fecha: Date): string {
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');
  return `${fecha.getFullYear()}-${mes}-${dia}`;
}

@Component({
  selector: 'app-reporte-punto-cobro',
  standalone: true,
  imports: [FormsModule, VetIconComponent],
  templateUrl: './reporte-punto-cobro.component.html'
})
export class ReportePuntoCobroComponent implements OnInit {
  private readonly cajaService = inject(CajaService);

  readonly companyId = input.required<number>();
  readonly puntoInicialId = input<number | null>(null);
  readonly cerrar = output<void>();

  readonly puntos = signal<PuntoCobroAsignado[]>([]);
  readonly puntoId = signal<number | null>(null);
  readonly periodo = signal<PeriodoReporte>('HOY');
  readonly cargandoPuntos = signal(true);
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);
  readonly reporte = signal<ReportePuntoCobro | null>(null);
  desde = fechaIso(new Date());
  hasta = fechaIso(new Date());

  readonly periodos: { valor: PeriodoReporte; etiqueta: string }[] = [
    { valor: 'HOY', etiqueta: 'Hoy' },
    { valor: 'SEMANA', etiqueta: 'Últimos 7 días' },
    { valor: 'MES', etiqueta: 'Este mes' },
    { valor: 'RANGO', etiqueta: 'Otro rango' }
  ];

  readonly metodos = computed(() => {
    const filas = this.reporte()?.ingresosPorMetodo ?? {};
    const conIngresos = Object.entries(filas)
      .map(([metodo, total]) => ({ etiqueta: METODOS[metodo] ?? metodo, total: Number(total) }))
      .filter(fila => fila.total > 0);
    const mayor = Math.max(0, ...conIngresos.map(fila => fila.total));
    return conIngresos.map(fila => ({ ...fila, porcentaje: mayor ? (fila.total / mayor) * 100 : 0 }));
  });

  readonly vendedores = computed(() => {
    const filas = this.reporte()?.vendedores ?? [];
    const mayor = Math.max(0, ...filas.map(fila => Number(fila.ingresos)));
    return filas.map(fila => ({ ...fila, porcentaje: mayor ? (Number(fila.ingresos) / mayor) * 100 : 0 }));
  });

  readonly diasGrafico = computed(() => {
    const dias = this.reporte()?.porDia ?? [];
    const maximo = Math.max(0, ...dias.flatMap(d => [Number(d.ingresos), Number(d.egresos)]));
    return dias.map(d => ({
      fecha: d.fecha,
      etiqueta: this.fechaCorta(d.fecha).slice(0, 5),
      ingresos: Number(d.ingresos),
      egresos: Number(d.egresos),
      cobros: d.cobros,
      alturaIngresos: maximo ? (Number(d.ingresos) / maximo) * 100 : 0,
      alturaEgresos: maximo ? (Number(d.egresos) / maximo) * 100 : 0
    }));
  });

  readonly maximoDia = computed(() => Math.max(0, ...this.diasGrafico().flatMap(d => [d.ingresos, d.egresos])));
  readonly hayVariosDias = computed(() => this.diasGrafico().length > 1);

  readonly horasGrafico = computed(() => {
    const horas = this.reporte()?.porHora ?? [];
    const conCobros = horas.filter(h => h.cobros > 0);
    if (conCobros.length === 0) return [];
    let primera = Math.max(0, Math.min(...conCobros.map(h => h.hora)) - 1);
    let ultima = Math.min(23, Math.max(...conCobros.map(h => h.hora)) + 1);
    while (ultima - primera < 7) {
      if (primera > 0) primera--;
      if (ultima - primera < 7 && ultima < 23) ultima++;
      if (primera === 0 && ultima === 23) break;
    }
    const visibles = horas.filter(h => h.hora >= primera && h.hora <= ultima);
    const maximo = Math.max(...visibles.map(h => Number(h.ingresos)));
    return visibles.map(h => ({
      hora: h.hora,
      etiqueta: `${String(h.hora).padStart(2, '0')}h`,
      cobros: h.cobros,
      ingresos: Number(h.ingresos),
      altura: maximo ? (Number(h.ingresos) / maximo) * 100 : 0
    }));
  });

  readonly maximoHora = computed(() => Math.max(0, ...this.horasGrafico().map(h => h.ingresos)));

  readonly horaPico = computed(() => {
    const horas = this.horasGrafico();
    if (horas.length === 0) return null;
    return horas.reduce((mejor, h) => (h.ingresos > mejor.ingresos ? h : mejor));
  });

  get rangoValido(): boolean {
    return !!this.desde && !!this.hasta && this.desde <= this.hasta;
  }

  ngOnInit(): void {
    this.cajaService.misPuntosCobro(this.companyId()).subscribe({
      next: res => {
        const lista = res.data ?? [];
        this.puntos.set(lista);
        this.cargandoPuntos.set(false);
        const inicial = lista.find(p => p.id === this.puntoInicialId()) ?? lista.find(p => p.activa) ?? lista[0];
        if (inicial) {
          this.puntoId.set(inicial.id);
          this.cargar();
        }
      },
      error: () => {
        this.cargandoPuntos.set(false);
        this.error.set('No se pudieron cargar tus puntos de cobro.');
      }
    });
  }

  cambiarFecha(campo: 'desde' | 'hasta', valor: string): void {
    if (campo === 'desde') this.desde = valor;
    else this.hasta = valor;
    this.cargar();
  }

  elegirPunto(id: number | string): void {
    this.puntoId.set(Number(id));
    this.cargar();
  }

  elegirPeriodo(periodo: PeriodoReporte): void {
    this.periodo.set(periodo);
    if (periodo === 'RANGO') return;
    const hoy = new Date();
    const inicio = new Date(hoy);
    if (periodo === 'SEMANA') inicio.setDate(hoy.getDate() - 6);
    if (periodo === 'MES') inicio.setDate(1);
    this.desde = fechaIso(inicio);
    this.hasta = fechaIso(hoy);
    this.cargar();
  }

  cargar(): void {
    const id = this.puntoId();
    if (id === null || !this.rangoValido) return;
    this.cargando.set(true);
    this.error.set(null);
    this.cajaService.reportePuntoCobro(id, this.companyId(), this.desde, this.hasta).subscribe({
      next: res => {
        this.reporte.set(res.data ?? null);
        this.cargando.set(false);
      },
      error: err => {
        this.reporte.set(null);
        this.cargando.set(false);
        this.error.set(err?.error?.message ?? 'No se pudo cargar el reporte. Intenta nuevamente.');
      }
    });
  }

  monto(valor: number | null | undefined): string {
    return valor == null ? '—' : `S/ ${Number(valor).toFixed(2)}`;
  }

  fecha(valor: string | null): string {
    if (!valor) return '—';
    return new Date(valor).toLocaleString('es-PE', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  }

  fechaCorta(valor: string): string {
    const [anio, mes, dia] = valor.split('-');
    return `${dia}/${mes}/${anio}`;
  }
}
