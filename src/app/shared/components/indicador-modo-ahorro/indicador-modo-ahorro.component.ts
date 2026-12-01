import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { AhorroEnergiaService } from '../../../core/services/ahorro-energia.service';

@Component({
  selector: 'app-indicador-modo-ahorro',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div role="status" class="min-w-0">
      @if (ahorro.modoAhorroActivo()) {
        <span class="inline-flex max-w-full items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-600"
          [title]="texto()">
          <span class="truncate">{{ texto() }}</span>
        </span>
      }
    </div>
  `
})
export class IndicadorModoAhorroComponent {
  readonly ahorro = inject(AhorroEnergiaService);

  readonly texto = computed(() => `Modo ahorro activo: ${this.ahorro.motivos().join(', ')}`);
}
