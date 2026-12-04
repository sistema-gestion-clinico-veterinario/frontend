import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AhorroEnergiaService } from '../../../core/services/ahorro-energia.service';
import { ControlModoAhorroComponent } from './control-modo-ahorro.component';

const CLAVE = 'softvet_ahorro_preferencia';

class ConexionFalsa extends EventTarget {
  saveData = false;
  effectiveType = '4g';
}

describe('ControlModoAhorroComponent', () => {
  let fixture: ComponentFixture<ControlModoAhorroComponent>;
  let ahorro: AhorroEnergiaService;

  const botones = () => [...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('[role="radio"]')];
  const texto = () => (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ') ?? '';
  const teclear = (indice: number, tecla: string) => {
    const evento = new KeyboardEvent('keydown', { key: tecla, bubbles: true, cancelable: true });
    botones()[indice].dispatchEvent(evento);
    fixture.detectChanges();
    return evento;
  };

  function crear(conexion?: ConexionFalsa): void {
    Object.defineProperty(navigator, 'connection', { configurable: true, writable: true, value: conexion });
    fixture = TestBed.createComponent(ControlModoAhorroComponent);
    ahorro = TestBed.inject(AhorroEnergiaService);
    fixture.detectChanges();
  }

  beforeEach(() => {
    localStorage.removeItem(CLAVE);
    TestBed.configureTestingModule({ imports: [ControlModoAhorroComponent] });
  });

  afterEach(() => {
    delete (navigator as unknown as { connection?: unknown }).connection;
    localStorage.removeItem(CLAVE);
    document.documentElement.classList.remove('modo-ahorro');
  });

  it('ofrece las tres opciones y por defecto está marcada Automático', () => {
    crear();

    expect(botones().map(b => b.textContent?.trim())).toEqual(['Automático', 'Siempre', 'Nunca']);
    expect(botones().map(b => b.getAttribute('aria-checked'))).toEqual(['true', 'false', 'false']);
  });

  it('el grupo y cada opción tienen etiqueta accesible', () => {
    crear();
    const grupo = (fixture.nativeElement as HTMLElement).querySelector('[role="radiogroup"]');

    expect(grupo?.getAttribute('aria-label')).toBe('Modo ahorro');
    expect(grupo?.getAttribute('aria-describedby')).toBe('descripcion-modo-ahorro');
    expect(botones()[1].getAttribute('aria-label')).toBe('Siempre. Reduce las actualizaciones automáticas y las animaciones');
  });

  it('solo la opción marcada entra en el orden de tabulación', () => {
    crear();

    expect(botones().map(b => b.getAttribute('tabindex'))).toEqual(['0', '-1', '-1']);
    ahorro.setPreferencia('nunca');
    fixture.detectChanges();
    expect(botones().map(b => b.getAttribute('tabindex'))).toEqual(['-1', '-1', '0']);
  });

  it('al elegir Siempre cambia la preferencia y se explica el motivo', () => {
    crear();

    botones()[1].click();
    fixture.detectChanges();

    expect(ahorro.preferencia()).toBe('siempre');
    expect(botones()[1].getAttribute('aria-checked')).toBe('true');
    expect(texto()).toContain('Modo ahorro activo: activado por el usuario');
  });

  it('al elegir Nunca no se muestra el modo activo aunque haya señales', () => {
    const conexion = new ConexionFalsa();
    conexion.saveData = true;
    crear(conexion);
    expect(texto()).toContain('Modo ahorro activo: ahorro de datos del navegador');

    botones()[2].click();
    fixture.detectChanges();

    expect(ahorro.preferencia()).toBe('nunca');
    expect(texto()).not.toContain('Modo ahorro activo');
  });

  it('con teclado, la flecha derecha elige la opción siguiente y le da el foco', () => {
    crear();

    const evento = teclear(0, 'ArrowRight');

    expect(evento.defaultPrevented).toBeTrue();
    expect(ahorro.preferencia()).toBe('siempre');
    expect(document.activeElement).toBe(botones()[1]);
  });

  it('con teclado, la flecha izquierda desde la primera opción vuelve a la última', () => {
    crear();

    teclear(0, 'ArrowLeft');

    expect(ahorro.preferencia()).toBe('nunca');
  });

  it('con teclado, las flechas abajo y arriba también recorren las opciones', () => {
    crear();

    teclear(0, 'ArrowDown');
    expect(ahorro.preferencia()).toBe('siempre');
    teclear(1, 'ArrowUp');
    expect(ahorro.preferencia()).toBe('automatico');
  });

  it('con teclado, las demás teclas no cambian nada', () => {
    crear();

    const evento = teclear(0, 'a');

    expect(evento.defaultPrevented).toBeFalse();
    expect(ahorro.preferencia()).toBe('automatico');
  });

  it('el texto no afirma ahorro de batería, de energía ni de emisiones', () => {
    crear();
    ahorro.setPreferencia('siempre');
    fixture.detectChanges();

    expect(texto()).not.toMatch(/ahorra|emisiones|energ|bater/i);
  });
});
