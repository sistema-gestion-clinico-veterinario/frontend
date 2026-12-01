import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AhorroEnergiaService } from '../../../core/services/ahorro-energia.service';
import { IndicadorModoAhorroComponent } from './indicador-modo-ahorro.component';

const CLAVE = 'softvet_ahorro_preferencia';

class ConexionFalsa extends EventTarget {
  saveData = false;
  effectiveType = '4g';
}

describe('IndicadorModoAhorroComponent', () => {
  let fixture: ComponentFixture<IndicadorModoAhorroComponent>;
  let ahorro: AhorroEnergiaService;

  const texto = () => (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ').trim() ?? '';

  function crear(conexion?: ConexionFalsa): void {
    Object.defineProperty(navigator, 'connection', { configurable: true, writable: true, value: conexion });
    fixture = TestBed.createComponent(IndicadorModoAhorroComponent);
    ahorro = TestBed.inject(AhorroEnergiaService);
    fixture.detectChanges();
  }

  beforeEach(() => {
    localStorage.removeItem(CLAVE);
    TestBed.configureTestingModule({ imports: [IndicadorModoAhorroComponent] });
  });

  afterEach(() => {
    delete (navigator as unknown as { connection?: unknown }).connection;
    localStorage.removeItem(CLAVE);
    document.documentElement.classList.remove('modo-ahorro');
  });

  it('no muestra nada cuando el modo está inactivo, pero conserva la región de estado', () => {
    crear();

    expect(texto()).toBe('');
    expect((fixture.nativeElement as HTMLElement).querySelector('[role="status"]')).not.toBeNull();
  });

  it('con una conexión lenta indica el motivo', () => {
    const conexion = new ConexionFalsa();
    conexion.effectiveType = '2g';
    crear(conexion);

    expect(texto()).toBe('Modo ahorro activo: conexión lenta');
  });

  it('con varias señales las muestra todas separadas por comas', () => {
    const conexion = new ConexionFalsa();
    conexion.saveData = true;
    conexion.effectiveType = '3g';
    crear(conexion);

    expect(texto()).toBe('Modo ahorro activo: ahorro de datos del navegador, conexión lenta');
  });

  it('cuando el usuario lo activa indica que fue él', () => {
    crear();

    ahorro.setPreferencia('siempre');
    fixture.detectChanges();

    expect(texto()).toBe('Modo ahorro activo: activado por el usuario');
  });

  it('desaparece cuando el usuario elige Nunca', () => {
    const conexion = new ConexionFalsa();
    conexion.saveData = true;
    crear(conexion);
    expect(texto()).not.toBe('');

    ahorro.setPreferencia('nunca');
    fixture.detectChanges();

    expect(texto()).toBe('');
  });

  it('el texto completo está disponible como título cuando se recorta en pantallas estrechas', () => {
    crear();
    ahorro.setPreferencia('siempre');
    fixture.detectChanges();

    const marca = (fixture.nativeElement as HTMLElement).querySelector('span[title]');

    expect(marca?.getAttribute('title')).toBe('Modo ahorro activo: activado por el usuario');
  });
});
