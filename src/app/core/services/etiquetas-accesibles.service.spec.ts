import { TestBed } from '@angular/core/testing';
import { EtiquetasAccesiblesService } from './etiquetas-accesibles.service';

describe('EtiquetasAccesiblesService', () => {
  let service: EtiquetasAccesiblesService;
  let contenedor: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(EtiquetasAccesiblesService);
    contenedor = document.createElement('div');
    document.body.appendChild(contenedor);
  });

  afterEach(() => contenedor.remove());

  it('asocia la etiqueta visible con el campo que la sigue', () => {
    contenedor.innerHTML = '<div><label>Nombres</label><input placeholder="Ej: Juan"></div>';

    expect(service.vincular(contenedor)).toBe(1);

    const etiqueta = contenedor.querySelector('label') as HTMLLabelElement;
    const campo = contenedor.querySelector('input') as HTMLInputElement;
    expect(campo.getAttribute('aria-labelledby')).toBe(etiqueta.id);
  });

  it('llega al control interno de un componente que lo envuelve', () => {
    contenedor.innerHTML = '<div><label>Cargo</label><p-select><span role="combobox"></span></p-select></div>';

    service.vincular(contenedor);

    expect(contenedor.querySelector('[role=combobox]')?.getAttribute('aria-labelledby'))
      .toBe(contenedor.querySelector('label')?.id);
  });

  it('no toca un campo que ya tiene nombre', () => {
    contenedor.innerHTML = `<div><label>Buscar</label><input aria-label="Buscar paciente"></div>
      <div><label for="b">Correo</label><input id="b"></div>
      <div><label>Teléfono <input></label></div>`;

    expect(service.vincular(contenedor)).toBe(0);
    expect(contenedor.querySelector('input')?.hasAttribute('aria-labelledby')).toBeFalse();
  });

  it('no cruza hacia el campo de otra etiqueta', () => {
    contenedor.innerHTML = '<div><label>Primero</label><label>Segundo</label><input></div>';

    service.vincular(contenedor);

    const [primera, segunda] = Array.from(contenedor.querySelectorAll('label'));
    expect(primera.id).toBe('');
    expect(contenedor.querySelector('input')?.getAttribute('aria-labelledby')).toBe(segunda.id);
  });

  it('usa la sugerencia del campo como nombre cuando no hay etiqueta visible', () => {
    contenedor.innerHTML = '<input type="text" placeholder="Buscar por nombre o apellido...">';

    service.vincular(contenedor);

    expect(contenedor.querySelector('input')?.getAttribute('aria-label')).toBe('Buscar por nombre o apellido...');
  });

  it('traduce la etiqueta fija en inglés del botón de lista de PrimeNG', () => {
    contenedor.innerHTML = '<div role="button" aria-label="dropdown trigger"></div>';

    expect(service.vincular(contenedor)).toBe(1);

    expect(contenedor.querySelector('div')?.getAttribute('aria-label')).toBe('Abrir lista de opciones');
    expect(service.vincular(contenedor)).toBe(0);
  });

  it('es idempotente', () => {
    contenedor.innerHTML = '<div><label>Nombres</label><input></div>';

    service.vincular(contenedor);

    expect(service.vincular(contenedor)).toBe(0);
  });
});
