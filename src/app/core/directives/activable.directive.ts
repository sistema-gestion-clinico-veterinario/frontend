import { Directive, computed, input } from '@angular/core';

@Directive({
  selector: '[appActivable]',
  standalone: true,
  host: {
    '[attr.role]': 'activo() ? rol() : null',
    '[attr.tabindex]': 'activo() ? 0 : null',
    '(keydown)': 'alPulsar($event)'
  }
})
export class ActivableDirective {
  readonly appActivable = input<boolean | ''>('');
  readonly rol = input<string>('button', { alias: 'activableRol' });

  protected readonly activo = computed(() => this.appActivable() !== false);

  protected alPulsar(evento: KeyboardEvent): void {
    if (!this.activo() || evento.target !== evento.currentTarget) return;
    if (evento.key !== 'Enter' && evento.key !== ' ') return;
    evento.preventDefault();
    (evento.currentTarget as HTMLElement).click();
  }
}
