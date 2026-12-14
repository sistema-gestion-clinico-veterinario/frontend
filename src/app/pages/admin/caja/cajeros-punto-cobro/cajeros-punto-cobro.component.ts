import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { CajaService } from '../../../../core/services/caja.service';
import { CajeroDePunto } from '../../../../models/response/reporte-punto-cobro';

function sinTildes(valor: string): string {
  return valor.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

@Component({
  selector: 'app-cajeros-punto-cobro',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './cajeros-punto-cobro.component.html'
})
export class CajerosPuntoCobroComponent implements OnInit {
  private readonly cajaService = inject(CajaService);
  private readonly messageService = inject(MessageService);

  readonly companyId = input.required<number>();
  readonly punto = input.required<{ id: number; nombre: string }>();

  readonly cargando = signal(true);
  readonly guardando = signal(false);
  readonly error = signal<string | null>(null);
  readonly personal = signal<CajeroDePunto[]>([]);
  readonly seleccion = signal<number[]>([]);
  readonly busqueda = signal('');
  private readonly original = signal<number[]>([]);

  readonly asignados = computed(() => this.personal().filter(p => this.seleccion().includes(p.usuarioId)));
  readonly disponibles = computed(() => {
    const texto = sinTildes(this.busqueda());
    return this.personal().filter(p => !this.seleccion().includes(p.usuarioId)
      && (!texto || sinTildes(`${p.nombre} ${p.email ?? ''}`).includes(texto)));
  });
  readonly visibles = computed(() => {
    const texto = sinTildes(this.busqueda());
    const base = this.original();
    return this.personal()
      .filter(p => !texto || sinTildes(`${p.nombre} ${p.email ?? ''}`).includes(texto))
      .map((p, indice) => ({ p, indice, primero: base.includes(p.usuarioId) ? 0 : 1 }))
      .sort((a, b) => a.primero - b.primero || a.indice - b.indice)
      .map(fila => fila.p);
  });
  readonly sinHorarioAsignados = computed(() => this.asignados().filter(p => p.sinHorario));
  readonly hayCambios = computed(() => {
    const actual = [...this.seleccion()].sort((a, b) => a - b);
    const base = [...this.original()].sort((a, b) => a - b);
    return actual.length !== base.length || actual.some((id, i) => id !== base[i]);
  });

  ngOnInit(): void {
    this.cajaService.cajerosDelPunto(this.punto().id, this.companyId()).subscribe({
      next: res => {
        const datos = res.data;
        const lista = [...(datos?.asignados ?? []), ...(datos?.disponibles ?? [])];
        this.personal.set(lista);
        this.original.set((datos?.asignados ?? []).map(c => c.usuarioId));
        this.seleccion.set([...this.original()]);
        this.cargando.set(false);
      },
      error: err => {
        this.cargando.set(false);
        this.error.set(err?.error?.message ?? 'No se pudo cargar el personal.');
      }
    });
  }

  estaAsignado(id: number): boolean {
    return this.seleccion().includes(id);
  }

  alternar(id: number): void {
    if (this.estaAsignado(id)) this.quitar(id);
    else this.asignar(id);
  }

  descartar(): void {
    this.seleccion.set([...this.original()]);
    this.error.set(null);
  }

  asignar(id: number): void {
    if (!this.seleccion().includes(id)) this.seleccion.update(lista => [...lista, id]);
  }

  quitar(id: number): void {
    this.seleccion.update(lista => lista.filter(x => x !== id));
  }

  guardar(): void {
    if (this.guardando() || !this.hayCambios()) return;
    this.guardando.set(true);
    this.error.set(null);
    this.cajaService.asignarCajeros(this.punto().id, this.companyId(), this.seleccion()).subscribe({
      next: () => {
        this.guardando.set(false);
        this.original.set([...this.seleccion()]);
        this.messageService.add({ severity: 'success', summary: 'Cajeros actualizados', detail: `Se guardó la asignación de «${this.punto().nombre}».` });
      },
      error: err => {
        this.guardando.set(false);
        this.error.set(err?.error?.message ?? 'No se pudo guardar la asignación.');
      }
    });
  }
}
