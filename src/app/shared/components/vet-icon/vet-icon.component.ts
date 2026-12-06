import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { VET_ICONOS, resolverIconoVet } from './vet-icon.registry';

@Component({
  selector: 'app-vet-icon',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'inline-flex shrink-0 items-center justify-center align-[-0.125em] leading-none',
    'aria-hidden': 'true',
    '[class]': 'extras()',
  },
  template: `
    @if (icono(); as nombre) {
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        width="1em"
        height="1em"
        stroke-linecap="round"
        stroke-linejoin="round"
        [attr.fill]="nombre === 'huella' ? 'currentColor' : 'none'"
        [attr.stroke]="nombre === 'huella' ? 'none' : 'currentColor'"
        stroke-width="1.75"
        [innerHTML]="trazos()"
      ></svg>
    } @else if (pi()) {
      <i [class]="pi()"></i>
    }
  `,
})
export class VetIconComponent {
  private readonly sanitizer = inject(DomSanitizer);

  readonly name = input<string | null>(null);
  readonly pi = input<string | null>(null);

  protected readonly icono = computed(() => resolverIconoVet(this.name(), this.pi()));
  protected readonly extras = computed(() => {
    const tokens = (this.pi() ?? '').split(/\s+/).filter((t) => t && t !== 'pi' && !t.startsWith('pi-'));
    if (this.pi()?.includes('pi-spin')) tokens.push('animate-spin', 'motion-reduce:animate-none');
    return tokens.join(' ');
  });
  protected readonly trazos = computed(() => {
    const nombre = this.icono();
    return nombre ? this.sanitizer.bypassSecurityTrustHtml(VET_ICONOS[nombre]) : '';
  });
}
