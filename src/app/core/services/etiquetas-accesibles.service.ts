import { Injectable, NgZone, inject } from '@angular/core';

const CONTROLES = [
  'input:not([type=hidden])',
  'select',
  'textarea',
  '[role=combobox]',
  '[role=listbox]',
  '[role=spinbutton]'
].join(',');

const ETIQUETAS_FIJAS_DE_PRIMENG: Record<string, string> = {
  'dropdown trigger': 'Abrir lista de opciones'
};

let contador = 0;

@Injectable({ providedIn: 'root' })
export class EtiquetasAccesiblesService {
  private readonly zone = inject(NgZone);
  private observador?: MutationObserver;
  private temporizador?: ReturnType<typeof setTimeout>;

  iniciar(): void {
    if (this.observador || typeof MutationObserver === 'undefined') {
      return;
    }
    this.zone.runOutsideAngular(() => {
      this.observador = new MutationObserver(() => this.programar());
      this.observador.observe(document.body, { childList: true, subtree: true });
      this.programar();
    });
  }

  vincular(raiz: ParentNode = document): number {
    let vinculados = 0;
    raiz.querySelectorAll('label:not([for])').forEach(etiqueta => {
      if (!(etiqueta.textContent ?? '').trim() || etiqueta.querySelector(CONTROLES)) {
        return;
      }
      const control = this.controlDe(etiqueta);
      if (control && this.sinNombreProgramatico(control)) {
        control.setAttribute('aria-labelledby', this.identificadorDe(etiqueta));
        vinculados++;
      }
    });
    raiz.querySelectorAll('input[placeholder], textarea[placeholder]').forEach(campo => {
      const sugerencia = campo.getAttribute('placeholder')?.trim();
      if (sugerencia && this.sinNombreProgramatico(campo)) {
        campo.setAttribute('aria-label', sugerencia);
        vinculados++;
      }
    });
    Object.entries(ETIQUETAS_FIJAS_DE_PRIMENG).forEach(([original, traduccion]) => {
      raiz.querySelectorAll(`[aria-label="${original}"]`).forEach(elemento => {
        elemento.setAttribute('aria-label', traduccion);
        vinculados++;
      });
    });
    return vinculados;
  }

  private programar(): void {
    if (this.temporizador) {
      return;
    }
    this.temporizador = setTimeout(() => {
      this.temporizador = undefined;
      this.vincular();
    }, 150);
  }

  private controlDe(etiqueta: Element): Element | null {
    for (let hermano = etiqueta.nextElementSibling; hermano; hermano = hermano.nextElementSibling) {
      if (hermano.tagName === 'LABEL') {
        return null;
      }
      const control = hermano.matches(CONTROLES) ? hermano : hermano.querySelector(CONTROLES);
      if (control) {
        return control;
      }
    }
    return null;
  }

  private sinNombreProgramatico(control: Element): boolean {
    if (control.hasAttribute('aria-label') || control.hasAttribute('aria-labelledby')) {
      return false;
    }
    const asociadas = (control as HTMLInputElement).labels;
    return !asociadas || asociadas.length === 0;
  }

  private identificadorDe(etiqueta: Element): string {
    if (!etiqueta.id) {
      etiqueta.id = `etiqueta-auto-${++contador}`;
    }
    return etiqueta.id;
  }
}
