import { Directive, ElementRef, inject, input } from '@angular/core';
import { VisorImagenService } from '../services/visor-imagen.service';

@Directive({
  selector: 'img[appVisorImagen]',
  standalone: true,
  host: {
    role: 'button',
    tabindex: '0',
    class: 'cursor-zoom-in',
    '[attr.aria-label]': 'etiqueta()',
    '(click)': 'abrir($event)',
    '(keydown.enter)': 'abrir($event)',
    '(keydown.space)': 'abrir($event)'
  }
})
export class VisorImagenDirective {
  readonly appVisorImagen = input<string | null | undefined>('');

  private readonly imagen = inject<ElementRef<HTMLImageElement>>(ElementRef).nativeElement;
  private readonly visor = inject(VisorImagenService);

  etiqueta(): string {
    return this.imagen.alt ? `Ampliar imagen: ${this.imagen.alt}` : 'Ampliar imagen';
  }

  abrir(evento: Event): void {
    evento.preventDefault();
    evento.stopPropagation();
    const roto = this.imagen.complete && this.imagen.naturalWidth === 0;
    if (roto) return;
    this.visor.abrir(this.appVisorImagen() || this.imagen.currentSrc || this.imagen.src, this.imagen.alt);
  }
}
