import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, effect, inject, signal, viewChild } from '@angular/core';
import { VisorImagenService } from '../../../core/services/visor-imagen.service';
import { VetIconComponent } from '../vet-icon/vet-icon.component';

const ZOOM_MINIMO = 1;
const ZOOM_MAXIMO = 8;
const PASO_DE_ZOOM = 1.25;
const ZOOM_DOBLE_CLIC = 2.5;

@Component({
  selector: 'app-visor-imagen',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VetIconComponent],
  template: `
    @if (visor.imagen(); as imagen) {
      <div #dialogo class="fixed inset-0 z-[600] flex flex-col bg-slate-950/95" role="dialog" aria-modal="true"
        [attr.aria-label]="'Visor de imagen: ' + imagen.descripcion" (click)="cerrarSiEsElFondo($event)">
        <div class="flex shrink-0 items-center justify-between gap-3 px-3 py-2" (click)="cerrarSiEsElFondo($event)">
          <p class="min-w-0 truncate text-xs font-bold text-white/80">{{ imagen.descripcion }}</p>
          <div class="flex shrink-0 items-center gap-1">
            <button type="button" (click)="alejar()" [disabled]="zoom() <= minimo" aria-label="Alejar"
              class="flex h-9 w-9 items-center justify-center rounded-md text-white hover:bg-white/15 disabled:opacity-40">
              <app-vet-icon name="menos" class="text-sm" />
            </button>
            <button type="button" (click)="ajustar()" aria-label="Ajustar a la pantalla"
              class="h-9 min-w-14 rounded-md px-2 text-xs font-extrabold text-white hover:bg-white/15">{{ porcentaje() }}%</button>
            <button type="button" (click)="acercar()" [disabled]="zoom() >= maximo" aria-label="Acercar"
              class="flex h-9 w-9 items-center justify-center rounded-md text-white hover:bg-white/15 disabled:opacity-40">
              <app-vet-icon name="mas" class="text-sm" />
            </button>
            <button #botonCerrar type="button" (click)="cerrar()" aria-label="Cerrar visor"
              class="flex h-9 w-9 items-center justify-center rounded-md text-white hover:bg-white/15">
              <app-vet-icon name="cerrar" class="text-sm" />
            </button>
          </div>
        </div>
        <div class="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden p-2 sm:p-4"
          (wheel)="alRodar($event)" (click)="cerrarSiEsElFondo($event)">
          @if (fallo()) {
            <p class="text-sm font-semibold text-white/80" role="alert">No se pudo cargar la imagen</p>
          } @else {
            <img #lienzo [src]="imagen.src" [alt]="imagen.descripcion" draggable="false"
              class="max-h-full max-w-full select-none object-contain"
              [class]="zoom() > 1 ? (arrastrando() ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-zoom-in'"
              [style.transform]="transformacion()" [style.touch-action]="'none'"
              (error)="fallo.set(true)" (dblclick)="alternarZoom()"
              (pointerdown)="iniciarArrastre($event)" (pointermove)="arrastrar($event)"
              (pointerup)="terminarArrastre($event)" (pointercancel)="terminarArrastre($event)" />
          }
        </div>
      </div>
    }
  `
})
export class VisorImagenComponent {
  readonly visor = inject(VisorImagenService);

  readonly minimo = ZOOM_MINIMO;
  readonly maximo = ZOOM_MAXIMO;
  readonly zoom = signal(1);
  readonly desplazamiento = signal({ x: 0, y: 0 });
  readonly arrastrando = signal(false);
  readonly fallo = signal(false);

  private readonly dialogo = viewChild<ElementRef<HTMLElement>>('dialogo');
  private readonly botonCerrar = viewChild<ElementRef<HTMLButtonElement>>('botonCerrar');
  private readonly lienzo = viewChild<ElementRef<HTMLImageElement>>('lienzo');
  private elementoPrevio: HTMLElement | null = null;
  private origenDelArrastre: { x: number; y: number; desdeX: number; desdeY: number } | null = null;
  private seArrastro = false;

  constructor() {
    const alTeclear = (evento: KeyboardEvent) => this.alPulsarTecla(evento);
    window.addEventListener('keydown', alTeclear, true);
    inject(DestroyRef).onDestroy(() => window.removeEventListener('keydown', alTeclear, true));
    effect(() => {
      const imagen = this.visor.imagen();
      this.zoom.set(1);
      this.desplazamiento.set({ x: 0, y: 0 });
      this.arrastrando.set(false);
      this.fallo.set(false);
      if (!imagen) return;
      this.elementoPrevio ??= document.activeElement instanceof HTMLElement ? document.activeElement : null;
      queueMicrotask(() => this.botonCerrar()?.nativeElement.focus());
    });
  }

  porcentaje(): number {
    return Math.round(this.zoom() * 100);
  }

  transformacion(): string {
    const { x, y } = this.desplazamiento();
    return `translate(${x}px, ${y}px) scale(${this.zoom()})`;
  }

  acercar(): void {
    this.fijarZoom(this.zoom() * PASO_DE_ZOOM);
  }

  alejar(): void {
    this.fijarZoom(this.zoom() / PASO_DE_ZOOM);
  }

  ajustar(): void {
    this.fijarZoom(1);
  }

  alternarZoom(): void {
    this.fijarZoom(this.zoom() > 1 ? 1 : ZOOM_DOBLE_CLIC);
  }

  alRodar(evento: WheelEvent): void {
    evento.preventDefault();
    if (evento.deltaY < 0) this.acercar();
    else if (evento.deltaY > 0) this.alejar();
  }

  iniciarArrastre(evento: PointerEvent): void {
    if (this.zoom() <= 1) return;
    const { x, y } = this.desplazamiento();
    this.origenDelArrastre = { x: evento.clientX, y: evento.clientY, desdeX: x, desdeY: y };
    this.arrastrando.set(true);
    this.seArrastro = false;
    (evento.target as HTMLElement).setPointerCapture?.(evento.pointerId);
  }

  arrastrar(evento: PointerEvent): void {
    const origen = this.origenDelArrastre;
    if (!origen) return;
    const dx = evento.clientX - origen.x;
    const dy = evento.clientY - origen.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) this.seArrastro = true;
    this.desplazamiento.set(this.limitar(origen.desdeX + dx, origen.desdeY + dy));
  }

  terminarArrastre(evento: PointerEvent): void {
    if (!this.origenDelArrastre) return;
    this.origenDelArrastre = null;
    this.arrastrando.set(false);
    (evento.target as HTMLElement).releasePointerCapture?.(evento.pointerId);
  }

  cerrarSiEsElFondo(evento: Event): void {
    if (evento.target !== evento.currentTarget) return;
    if (this.seArrastro) {
      this.seArrastro = false;
      return;
    }
    this.cerrar();
  }

  cerrar(): void {
    this.visor.cerrar();
    this.elementoPrevio?.focus();
    this.elementoPrevio = null;
  }

  alPulsarTecla(evento: KeyboardEvent): void {
    if (!this.visor.imagen()) return;
    const accion: Record<string, () => void> = {
      Escape: () => this.cerrar(),
      '+': () => this.acercar(),
      '=': () => this.acercar(),
      '-': () => this.alejar(),
      '0': () => this.ajustar(),
      Tab: () => this.mantenerElFocoDentro(evento)
    };
    const ejecutar = accion[evento.key];
    if (!ejecutar) return;
    evento.stopPropagation();
    if (evento.key !== 'Tab') evento.preventDefault();
    ejecutar();
  }

  private mantenerElFocoDentro(evento: KeyboardEvent): void {
    const botones = Array.from(this.dialogo()?.nativeElement.querySelectorAll<HTMLButtonElement>('button:not([disabled])') ?? []);
    if (!botones.length) return;
    const primero = botones[0];
    const ultimo = botones[botones.length - 1];
    const activo = document.activeElement;
    if (evento.shiftKey && activo === primero) {
      evento.preventDefault();
      ultimo.focus();
    } else if (!evento.shiftKey && activo === ultimo) {
      evento.preventDefault();
      primero.focus();
    } else if (!botones.includes(activo as HTMLButtonElement)) {
      evento.preventDefault();
      primero.focus();
    }
  }

  private fijarZoom(valor: number): void {
    const nuevo = Math.min(ZOOM_MAXIMO, Math.max(ZOOM_MINIMO, valor));
    this.zoom.set(nuevo);
    if (nuevo <= 1) this.desplazamiento.set({ x: 0, y: 0 });
    else this.desplazamiento.update(({ x, y }) => this.limitar(x, y));
  }

  private limitar(x: number, y: number): { x: number; y: number } {
    const imagen = this.lienzo()?.nativeElement;
    if (!imagen) return { x, y };
    const maxX = (imagen.clientWidth * this.zoom()) / 2;
    const maxY = (imagen.clientHeight * this.zoom()) / 2;
    return { x: Math.min(maxX, Math.max(-maxX, x)), y: Math.min(maxY, Math.max(-maxY, y)) };
  }
}
