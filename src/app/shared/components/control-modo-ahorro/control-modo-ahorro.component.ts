import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AhorroEnergiaService, PreferenciaAhorro } from '../../../core/services/ahorro-energia.service';

interface OpcionAhorro {
  value: PreferenciaAhorro;
  label: string;
  description: string;
}

@Component({
  selector: 'app-control-modo-ahorro',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mt-4 border-t border-slate-100 pt-4">
      <div class="mb-3">
        <h4 class="text-xs font-bold text-slate-700">Modo ahorro</h4>
        <p id="descripcion-modo-ahorro" class="mt-0.5 text-[11px] font-medium text-slate-500">
          Reduce las actualizaciones automáticas y las animaciones
        </p>
      </div>
      <div class="grid grid-cols-3 gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1"
        role="radiogroup" aria-label="Modo ahorro" aria-describedby="descripcion-modo-ahorro">
        @for (opcion of opciones; track opcion.value; let indice = $index) {
          <button type="button"
            role="radio"
            [attr.aria-checked]="ahorro.preferencia() === opcion.value"
            [attr.aria-label]="opcion.label + '. ' + opcion.description"
            [attr.tabindex]="ahorro.preferencia() === opcion.value ? 0 : -1"
            [title]="opcion.description"
            (click)="ahorro.setPreferencia(opcion.value)"
            (keydown)="alTeclear($event, indice)"
            [class]="ahorro.preferencia() === opcion.value
              ? 'bg-blue-600 text-white'
              : 'text-slate-600 hover:bg-white hover:text-slate-800'"
            class="flex h-9 min-w-0 items-center justify-center rounded-md px-2 text-[11px] font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-600">
            <span class="truncate">{{ opcion.label }}</span>
          </button>
        }
      </div>
      <p class="mt-2 text-[11px] font-medium text-slate-500" role="status">
        @if (ahorro.modoAhorroActivo()) {
          Modo ahorro activo: {{ ahorro.motivos().join(', ') }}
        }
      </p>
    </div>
  `
})
export class ControlModoAhorroComponent {
  readonly ahorro = inject(AhorroEnergiaService);

  readonly opciones: ReadonlyArray<OpcionAhorro> = [
    { value: 'automatico', label: 'Automático', description: 'Se activa según el dispositivo y la conexión' },
    { value: 'siempre', label: 'Siempre', description: 'Reduce las actualizaciones automáticas y las animaciones' },
    { value: 'nunca', label: 'Nunca', description: 'Mantiene las actualizaciones y las animaciones habituales' }
  ];

  alTeclear(evento: KeyboardEvent, indice: number): void {
    const paso = evento.key === 'ArrowRight' || evento.key === 'ArrowDown'
      ? 1
      : evento.key === 'ArrowLeft' || evento.key === 'ArrowUp' ? -1 : 0;
    if (paso === 0) return;
    evento.preventDefault();
    const siguiente = (indice + paso + this.opciones.length) % this.opciones.length;
    this.ahorro.setPreferencia(this.opciones[siguiente].value);
    const botones = (evento.currentTarget as HTMLElement).parentElement?.children;
    (botones?.[siguiente] as HTMLElement | undefined)?.focus();
  }
}
