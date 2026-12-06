import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';

export type VetIlustracionTipo = 'perro' | 'gato' | 'estetoscopio';

const OJOS_PERRO_ABIERTOS = `<circle cx="54" cy="60" r="2.4" fill="currentColor" stroke="none"/><circle cx="70" cy="60" r="2.4" fill="currentColor" stroke="none"/>`;
const OJOS_PERRO_CERRADOS = `<path d="M50.5 59.5c1.6 2.4 5.4 2.4 7 0M66.5 59.5c1.6 2.4 5.4 2.4 7 0"/>`;
const OJOS_GATO_ABIERTOS = `<ellipse cx="141" cy="66" rx="2.2" ry="3" fill="currentColor" stroke="none"/><ellipse cx="159" cy="66" rx="2.2" ry="3" fill="currentColor" stroke="none"/>`;
const OJOS_GATO_CERRADOS = `<path d="M137.5 65.5c1.6 2.4 5.4 2.4 7 0M155.5 65.5c1.6 2.4 5.4 2.4 7 0"/>`;

const perro = (dormido: boolean) =>
  `<path d="M40 62c0-14 9-24 22-24s22 10 22 24c0 16-10 28-22 28S40 78 40 62z"/>` +
  `<path d="M43 46c-10-3-17 4-17 17 0 9 4 15 11 14 5-1 6-6 6-14"/>` +
  `<path d="M81 46c10-3 17 4 17 17 0 9-4 15-11 14-5-1-6-6-6-14"/>` +
  (dormido ? OJOS_PERRO_CERRADOS : OJOS_PERRO_ABIERTOS) +
  `<path d="M62 70c-5 0-9 3-9 7s4 7 9 7 9-3 9-7-4-7-9-7z"/>` +
  `<path d="M58.5 72.5h7l-3.5 4.2z" fill="currentColor"/>` +
  `<path d="M62 76.7v2.5M62 79.2c-2 2.2-5.5 2.2-7 0M62 79.2c2 2.2 5.5 2.2 7 0"/>`;

const gato = (dormido: boolean) =>
  `<path d="M126 66c0-13 10-22 24-22s24 9 24 22-10 24-24 24-24-11-24-24z"/>` +
  `<path d="M128 56l-3-22 18 12M172 56l3-22-18 12"/>` +
  (dormido ? OJOS_GATO_CERRADOS : OJOS_GATO_ABIERTOS) +
  `<path d="M147.5 73.5h5l-2.5 3z" fill="currentColor"/>` +
  `<path d="M150 76.5c0 3-3 4-5 2.5M150 76.5c0 3 3 4 5 2.5"/>` +
  `<path d="M133 73l-12-2M133 77l-12 3M167 73l12-2M167 77l12 3"/>`;


const REPOSO = (x1: number, x2: number) => `<path d="M${x1} 94h${x2 - x1}"/>`;
const Z = `<path d="M92 34h6l-6 7h6M101 24h4l-4 5h4" opacity=".6"/>`;

const PATA = `<ellipse cx="12" cy="16.6" rx="4.4" ry="3.6"/><circle cx="5.6" cy="11.2" r="1.9"/><circle cx="9.4" cy="6.6" r="1.9"/><circle cx="14.6" cy="6.6" r="1.9"/><circle cx="18.4" cy="11.2" r="1.9"/>`;
const ESTETOSCOPIO =
  `<circle cx="22" cy="10" r="3.5" fill="currentColor" stroke="none"/><circle cx="62" cy="10" r="3.5" fill="currentColor" stroke="none"/>` +
  `<path d="M22 14v20a20 20 0 0 0 40 0V14"/>` +
  `<path d="M42 54v12a22 22 0 0 0 44 0V55"/>` +
  `<circle cx="86" cy="44" r="12"/>` +
  `<g transform="translate(79.5 37.5) scale(.54)" fill="currentColor" stroke="none">${PATA}</g>` +
  `<path d="M100 8v9M95.5 12.5h9"/>` +
  `<path d="M14 86s-7-4.5-7-9a4 4 0 0 1 7-2.3 4 4 0 0 1 7 2.3c0 4.5-7 9-7 9z"/>`;

const DIBUJOS: Record<string, { vista: string; trazos: (dormido: boolean) => string }> = {
  perro: { vista: '20 16 90 84', trazos: (d) => REPOSO(20, 110) + perro(d) + (d ? Z : '') },
  estetoscopio: { vista: '0 0 110 96', trazos: () => ESTETOSCOPIO },
  gato: { vista: '114 26 72 74', trazos: (d) => REPOSO(114, 186) + gato(d) },
};

@Component({
  selector: 'app-vet-ilustracion',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-block', 'aria-hidden': 'true' },
  template: `
    <svg
      xmlns="http://www.w3.org/2000/svg"
      class="block h-full w-full"
      [attr.viewBox]="dibujo().vista"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      [innerHTML]="trazos()"
    ></svg>
  `,
})
export class VetIlustracionComponent {
  private readonly sanitizer = inject(DomSanitizer);

  readonly tipo = input<VetIlustracionTipo>('perro');
  readonly dormido = input(true);

  protected readonly dibujo = computed(() => DIBUJOS[this.tipo()]);
  protected readonly trazos = computed(() =>
    this.sanitizer.bypassSecurityTrustHtml(this.dibujo().trazos(this.dormido())),
  );
}
