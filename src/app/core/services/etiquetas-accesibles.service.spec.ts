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

  describe('errores de formulario', () => {
    const campo = () => contenedor.querySelector('input') as HTMLInputElement;
    const error = () => contenedor.querySelector('.error') as HTMLElement;

    it('vincula el mensaje de error con su campo y lo marca como inválido', () => {
      contenedor.innerHTML = '<div><label>Correo</label><input><p class="error text-rose-500">Ingrese un correo válido</p></div>';

      service.vincularErrores(contenedor);

      expect(campo().getAttribute('aria-describedby')).toBe(error().id);
      expect(campo().getAttribute('aria-invalid')).toBe('true');
    });

    it('llega al mensaje aunque el campo esté envuelto en otro elemento', () => {
      contenedor.innerHTML = '<div><div class="relative"><input></div><small class="error text-red-600">Campo obligatorio</small></div>';

      service.vincularErrores(contenedor);

      expect(campo().getAttribute('aria-describedby')).toBe(error().id);
    });

    it('conserva las descripciones que el campo ya tenía', () => {
      contenedor.innerHTML = '<div><input aria-describedby="ayuda"><p class="error text-rose-500">Valor no válido</p></div>';

      service.vincularErrores(contenedor);

      expect(campo().getAttribute('aria-describedby')).toBe(`ayuda ${error().id}`);
    });

    it('no pisa un aria-invalid que ya declara la plantilla', () => {
      contenedor.innerHTML = '<div><input aria-invalid="false"><p class="error text-rose-500">Valor no válido</p></div>';

      service.vincularErrores(contenedor);

      expect(campo().getAttribute('aria-invalid')).toBe('false');
      expect(campo().getAttribute('aria-describedby')).toBe(error().id);
    });

    it('no adivina cuando hay varios campos en el mismo bloque', () => {
      contenedor.innerHTML = '<div><input><input><p class="error text-rose-500">Revise los datos</p></div>';

      service.vincularErrores(contenedor);

      contenedor.querySelectorAll('input').forEach(c => expect(c.hasAttribute('aria-describedby')).toBeFalse());
    });

    it('ignora el asterisco de campo obligatorio y los avisos que no siguen al campo', () => {
      contenedor.innerHTML = '<div><label>Nombre <span class="text-rose-500">*</span></label><input></div>'
        + '<div><p class="text-rose-500">Aviso previo largo</p><input id="otro"></div>';

      service.vincularErrores(contenedor);

      contenedor.querySelectorAll('input').forEach(c => {
        expect(c.hasAttribute('aria-describedby')).toBeFalse();
        expect(c.hasAttribute('aria-invalid')).toBeFalse();
      });
    });

    it('suelta el campo cuando el mensaje desaparece', () => {
      contenedor.innerHTML = '<div><input aria-describedby="ayuda"><p class="error text-rose-500">Valor no válido</p></div>';
      service.vincularErrores(contenedor);

      error().remove();
      service.vincularErrores(contenedor);

      expect(campo().getAttribute('aria-describedby')).toBe('ayuda');
      expect(campo().hasAttribute('aria-invalid')).toBeFalse();
    });

    it('es idempotente', () => {
      contenedor.innerHTML = '<div><input><p class="error text-rose-500">Valor no válido</p></div>';

      service.vincularErrores(contenedor);
      service.vincularErrores(contenedor);

      expect(campo().getAttribute('aria-describedby')).toBe(error().id);
    });
  });
});
