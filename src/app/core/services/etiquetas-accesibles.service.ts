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

const MENSAJES_DE_ERROR = '[class*="text-rose-"], [class*="text-red-"]';
const MARCA_DE_ERROR = 'data-error-vinculado';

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
    this.vincularErrores(raiz);
    return vinculados;
  }

  vincularErrores(raiz: ParentNode = document): void {
    raiz.querySelectorAll(`[${MARCA_DE_ERROR}]`).forEach(control => this.soltarError(control));
    raiz.querySelectorAll(MENSAJES_DE_ERROR).forEach(mensaje => {
      if (!this.esMensajeDeError(mensaje)) {
        return;
      }
      const control = this.controlDelError(mensaje);
      if (control) {
        this.vincularError(control, mensaje);
      }
    });
  }

  private esMensajeDeError(elemento: Element): boolean {
    const texto = (elemento.textContent ?? '').trim();
    return texto.length > 2
      && !elemento.closest('label:not(:has(input, select, textarea))')
      && !elemento.querySelector(CONTROLES)
      && !elemento.closest('button, a');
  }

  private controlDelError(mensaje: Element): Element | null {
    let contenedor = mensaje.parentElement;
    for (let nivel = 0; contenedor && nivel < 3; nivel++, contenedor = contenedor.parentElement) {
      const controles = Array.from(contenedor.querySelectorAll(CONTROLES));
      if (controles.length > 1) {
        return null;
      }
      const control = controles[0];
      if (control) {
        const antes = control.compareDocumentPosition(mensaje) & Node.DOCUMENT_POSITION_FOLLOWING;
        return antes ? control : null;
      }
    }
    return null;
  }

  private vincularError(control: Element, mensaje: Element): void {
    if (!mensaje.id) {
      mensaje.id = `error-auto-${++contador}`;
    }
    const ids = (control.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);
    if (!ids.includes(mensaje.id)) {
      control.setAttribute('aria-describedby', [...ids, mensaje.id].join(' '));
    }
    const propios = [mensaje.id];
    if (!control.hasAttribute('aria-invalid')) {
      control.setAttribute('aria-invalid', 'true');
      propios.push('invalido');
    }
    const previos = (control.getAttribute(MARCA_DE_ERROR) ?? '').split(' ').filter(Boolean);
    control.setAttribute(MARCA_DE_ERROR, Array.from(new Set([...previos, ...propios])).join(' '));
  }

  private soltarError(control: Element): void {
    const propios = (control.getAttribute(MARCA_DE_ERROR) ?? '').split(' ').filter(Boolean);
    const ids = (control.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean)
      .filter(id => !propios.includes(id));
    if (ids.length) {
      control.setAttribute('aria-describedby', ids.join(' '));
    } else {
      control.removeAttribute('aria-describedby');
    }
    if (propios.includes('invalido')) {
      control.removeAttribute('aria-invalid');
    }
    control.removeAttribute(MARCA_DE_ERROR);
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
