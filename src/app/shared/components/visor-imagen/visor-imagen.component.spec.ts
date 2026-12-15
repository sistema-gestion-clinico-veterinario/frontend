import { ComponentFixture, TestBed } from '@angular/core/testing';
import { VisorImagenComponent } from './visor-imagen.component';
import { VisorImagenService } from '../../../core/services/visor-imagen.service';

const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

describe('VisorImagenComponent', () => {
  let fixture: ComponentFixture<VisorImagenComponent>;
  let visor: VisorImagenService;
  let anfitrion: HTMLElement;

  const dialogo = () => anfitrion.querySelector('[role="dialog"]') as HTMLElement | null;
  const boton = (etiqueta: string) => anfitrion.querySelector(`button[aria-label="${etiqueta}"]`) as HTMLButtonElement;
  const porcentaje = () => boton('Ajustar a la pantalla').textContent?.trim();
  const imagen = () => anfitrion.querySelector('img') as HTMLImageElement;
  const abrir = async (src = PIXEL, descripcion = 'Radiografía de tórax') => {
    visor.abrir(src, descripcion);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const tecla = (key: string, opciones: KeyboardEventInit = {}) => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...opciones }));
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [VisorImagenComponent] }).compileComponents();
    fixture = TestBed.createComponent(VisorImagenComponent);
    anfitrion = fixture.nativeElement;
    document.body.appendChild(anfitrion);
    visor = TestBed.inject(VisorImagenService);
    fixture.detectChanges();
  });

  afterEach(() => {
    visor.cerrar();
    anfitrion.remove();
  });

  it('no dibuja nada mientras no haya una imagen abierta', () => {
    expect(dialogo()).toBeNull();
  });

  it('al abrir muestra el visor modal con la imagen, su nombre y los controles', async () => {
    await abrir();

    expect(dialogo()).not.toBeNull();
    expect(dialogo()!.getAttribute('aria-modal')).toBe('true');
    expect(dialogo()!.getAttribute('aria-label')).toBe('Visor de imagen: Radiografía de tórax');
    expect(imagen().getAttribute('src')).toBe(PIXEL);
    expect(anfitrion.textContent).toContain('Radiografía de tórax');
    for (const etiqueta of ['Alejar', 'Acercar', 'Ajustar a la pantalla', 'Cerrar visor']) {
      expect(boton(etiqueta)).withContext(etiqueta).not.toBeNull();
    }
    expect(porcentaje()).toBe('100%');
  });

  it('pasa el foco al botón de cerrar y lo devuelve al elemento que abrió el visor', async () => {
    const origen = document.createElement('button');
    document.body.appendChild(origen);
    origen.focus();

    await abrir();
    await Promise.resolve();
    expect(document.activeElement).toBe(boton('Cerrar visor'));

    boton('Cerrar visor').click();
    fixture.detectChanges();

    expect(dialogo()).toBeNull();
    expect(document.activeElement).toBe(origen);
    origen.remove();
  });

  it('se cierra con Escape', async () => {
    await abrir();

    tecla('Escape');

    expect(dialogo()).toBeNull();
  });

  it('se cierra al hacer clic en el fondo, pero no al hacer clic sobre la imagen', async () => {
    await abrir();

    imagen().click();
    fixture.detectChanges();
    expect(dialogo()).not.toBeNull();

    dialogo()!.click();
    fixture.detectChanges();
    expect(dialogo()).toBeNull();
  });

  it('acerca y aleja con los botones, y el botón del porcentaje vuelve a 100%', async () => {
    await abrir();

    boton('Acercar').click();
    fixture.detectChanges();
    expect(porcentaje()).toBe('125%');

    boton('Acercar').click();
    fixture.detectChanges();
    expect(porcentaje()).toBe('156%');

    boton('Alejar').click();
    fixture.detectChanges();
    expect(porcentaje()).toBe('125%');

    boton('Ajustar a la pantalla').click();
    fixture.detectChanges();
    expect(porcentaje()).toBe('100%');
  });

  it('no se aleja por debajo del tamaño ajustado y no se acerca más de 800%', async () => {
    await abrir();
    expect(boton('Alejar').disabled).toBeTrue();

    for (let i = 0; i < 20; i++) boton('Acercar').click();
    fixture.detectChanges();

    expect(porcentaje()).toBe('800%');
    expect(boton('Acercar').disabled).toBeTrue();
  });

  it('el teclado acerca (+), aleja (-) y ajusta (0)', async () => {
    await abrir();

    tecla('+');
    tecla('+');
    expect(porcentaje()).toBe('156%');
    tecla('-');
    expect(porcentaje()).toBe('125%');
    tecla('0');
    expect(porcentaje()).toBe('100%');
  });

  it('la rueda del ratón acerca hacia arriba y aleja hacia abajo, sin desplazar la página', async () => {
    await abrir();
    const area = imagen().parentElement!;

    const arriba = new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true });
    area.dispatchEvent(arriba);
    fixture.detectChanges();
    expect(porcentaje()).toBe('125%');
    expect(arriba.defaultPrevented).toBeTrue();

    area.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(porcentaje()).toBe('100%');
  });

  it('el doble clic alterna entre el tamaño ajustado y el zoom', async () => {
    await abrir();

    imagen().dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    fixture.detectChanges();
    expect(porcentaje()).toBe('250%');

    imagen().dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    fixture.detectChanges();
    expect(porcentaje()).toBe('100%');
  });

  it('con zoom se puede arrastrar la imagen y al volver a 100% se centra de nuevo', async () => {
    await abrir();
    boton('Acercar').click();
    boton('Acercar').click();
    boton('Acercar').click();
    fixture.detectChanges();
    Object.defineProperty(imagen(), 'clientWidth', { value: 400 });
    Object.defineProperty(imagen(), 'clientHeight', { value: 300 });

    imagen().dispatchEvent(new PointerEvent('pointerdown', { clientX: 100, clientY: 100, pointerId: 1, bubbles: true }));
    imagen().dispatchEvent(new PointerEvent('pointermove', { clientX: 140, clientY: 120, pointerId: 1, bubbles: true }));
    imagen().dispatchEvent(new PointerEvent('pointerup', { clientX: 140, clientY: 120, pointerId: 1, bubbles: true }));
    fixture.detectChanges();
    expect(imagen().style.transform).toContain('translate(40px, 20px)');

    boton('Ajustar a la pantalla').click();
    fixture.detectChanges();
    expect(imagen().style.transform).toContain('translate(0px, 0px)');
  });

  it('sin zoom no arrastra la imagen', async () => {
    await abrir();

    imagen().dispatchEvent(new PointerEvent('pointerdown', { clientX: 100, clientY: 100, pointerId: 1, bubbles: true }));
    imagen().dispatchEvent(new PointerEvent('pointermove', { clientX: 160, clientY: 160, pointerId: 1, bubbles: true }));
    fixture.detectChanges();

    expect(imagen().style.transform).toContain('translate(0px, 0px)');
  });

  it('Tab no saca el foco del visor: del último botón vuelve al primero y Mayús+Tab hace lo inverso', async () => {
    await abrir();
    const botones = Array.from(dialogo()!.querySelectorAll<HTMLButtonElement>('button:not([disabled])'));
    const primero = botones[0];
    const ultimo = botones[botones.length - 1];
    expect(ultimo).toBe(boton('Cerrar visor'));

    ultimo.focus();
    tecla('Tab');
    expect(document.activeElement).toBe(primero);

    primero.focus();
    tecla('Tab', { shiftKey: true });
    expect(document.activeElement).toBe(ultimo);
  });

  it('si el foco quedó fuera del visor, Tab lo trae de vuelta al primer botón', async () => {
    await abrir();
    const fuera = document.createElement('button');
    document.body.appendChild(fuera);
    fuera.focus();

    tecla('Tab');

    expect(dialogo()!.contains(document.activeElement)).toBeTrue();
    fuera.remove();
  });

  it('si la imagen no carga, lo indica en lugar de mostrar un recuadro vacío', async () => {
    await abrir();

    imagen().dispatchEvent(new Event('error'));
    fixture.detectChanges();

    expect(anfitrion.querySelector('[role="alert"]')?.textContent).toContain('No se pudo cargar la imagen');
    expect(imagen()).toBeNull();
  });

  it('cada imagen nueva se abre ajustada, sin arrastrar el zoom de la anterior', async () => {
    await abrir();
    boton('Acercar').click();
    fixture.detectChanges();
    expect(porcentaje()).toBe('125%');

    await abrir(PIXEL + '#otra', 'Hemograma');

    expect(porcentaje()).toBe('100%');
    expect(anfitrion.textContent).toContain('Hemograma');
  });

  it('las teclas del visor no hacen nada cuando está cerrado', () => {
    const evento = new KeyboardEvent('keydown', { key: '+', bubbles: true, cancelable: true });

    document.dispatchEvent(evento);

    expect(evento.defaultPrevented).toBeFalse();
    expect(dialogo()).toBeNull();
  });
  it('Escape cierra solo el visor y no llega a otras pantallas o diálogos que también escuchan Escape', async () => {
    const otro = jasmine.createSpy('otro');
    document.addEventListener('keydown', otro);
    await abrir();

    tecla('Escape');
    expect(dialogo()).toBeNull();
    expect(otro).not.toHaveBeenCalled();

    tecla('Escape');
    expect(otro).toHaveBeenCalledTimes(1);
    document.removeEventListener('keydown', otro);
  });

  it('las teclas que el visor no usa siguen su camino normal', async () => {
    const otro = jasmine.createSpy('otro');
    document.addEventListener('keydown', otro);
    await abrir();

    tecla('a');

    expect(otro).toHaveBeenCalledTimes(1);
    document.removeEventListener('keydown', otro);
  });
});
