import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { CajaService } from '../../../../core/services/caja.service';
import { CajeroDePunto } from '../../../../models/response/reporte-punto-cobro';
import { VetIconComponent } from '../../../../shared/components/vet-icon/vet-icon.component';

function sinTildes(valor: string): string {
  return valor.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

@Component({
  selector: 'app-cajeros-punto-cobro',
  standalone: true,
  imports: [FormsModule, VetIconComponent],
  templateUrl: './cajeros-punto-cobro.component.html'
})
export class CajerosPuntoCobroComponent implements OnInit {
  private readonly cajaService = inject(CajaService);
  private readonly messageService = inject(MessageService);

  readonly companyId = input.required<number>();
  readonly punto = input.required<{ id: number; nombre: string }>();
  readonly cerrar = output<void>();

  readonly cargando = signal(true);
  readonly guardando = signal(false);
  readonly error = signal<string | null>(null);
  readonly personal = signal<CajeroDePunto[]>([]);
  readonly seleccion = signal<number[]>([]);
  readonly busqueda = signal('');
  private original: number[] = [];

  readonly asignados = computed(() => this.personal().filter(p => this.seleccion().includes(p.usuarioId)));
  readonly disponibles = computed(() => {
    const texto = sinTildes(this.busqueda());
    return this.personal().filter(p => !this.seleccion().includes(p.usuarioId)
      && (!texto || sinTildes(`${p.nombre} ${p.email ?? ''}`).includes(texto)));
  });
  readonly hayCambios = computed(() => {
    const actual = [...this.seleccion()].sort((a, b) => a - b);
    const base = [...this.original].sort((a, b) => a - b);
    return actual.length !== base.length || actual.some((id, i) => id !== base[i]);
  });

  ngOnInit(): void {
    this.cajaService.cajerosDelPunto(this.punto().id, this.companyId()).subscribe({
      next: res => {
        const datos = res.data;
        const lista = [...(datos?.asignados ?? []), ...(datos?.disponibles ?? [])];
        this.personal.set(lista);
        this.original = (datos?.asignados ?? []).map(c => c.usuarioId);
        this.seleccion.set([...this.original]);
        this.cargando.set(false);
      },
      error: err => {
        this.cargando.set(false);
        this.error.set(err?.error?.message ?? 'No se pudo cargar el personal.');
      }
    });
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
        this.messageService.add({ severity: 'success', summary: 'Cajeros actualizados', detail: `Se guardó la asignación de «${this.punto().nombre}».` });
        this.cerrar.emit();
      },
      error: err => {
        this.guardando.set(false);
        this.error.set(err?.error?.message ?? 'No se pudo guardar la asignación.');
      }
    });
  }
}
