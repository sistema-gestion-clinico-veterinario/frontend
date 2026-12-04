import { fakeAsync, flushMicrotasks, TestBed, tick } from '@angular/core/testing';
import { AhorroEnergiaService, FACTOR_RALENTIZACION } from './ahorro-energia.service';

const CLAVE = 'softvet_ahorro_preferencia';
const DIEZ_MINUTOS = 10 * 60 * 1000;

class ConexionFalsa extends EventTarget {
  saveData = false;
  effectiveType = '4g';

  cambiar(cambios: { saveData?: boolean; effectiveType?: string }): void {
    Object.assign(this, cambios);
    this.dispatchEvent(new Event('change'));
  }
}

class BateriaFalsa extends EventTarget {
  constructor(public level: number, public charging: boolean) {
    super();
  }

  cambiar(nivel: number, cargando: boolean): void {
    this.level = nivel;
    this.charging = cargando;
    this.dispatchEvent(new Event('levelchange'));
    this.dispatchEvent(new Event('chargingchange'));
  }
}

class DocumentoFalso extends EventTarget {
  visibilityState: DocumentVisibilityState = 'visible';

  cambiarA(estado: DocumentVisibilityState): void {
    this.visibilityState = estado;
    this.dispatchEvent(new Event('visibilitychange'));
  }
}

type NavegadorFalso = { connection?: unknown; getBattery?: unknown };

function definir(nombre: keyof NavegadorFalso, valor: unknown): void {
  Object.defineProperty(navigator, nombre, { configurable: true, writable: true, value: valor });
}

function restaurarNavegador(): void {
  delete (navigator as unknown as NavegadorFalso).connection;
  delete (navigator as unknown as NavegadorFalso).getBattery;
}

function crearServicio(): AhorroEnergiaService {
  const servicio = TestBed.inject(AhorroEnergiaService);
  flushMicrotasks();
  TestBed.tick();
  return servicio;
}

describe('AhorroEnergiaService', () => {
  beforeEach(() => {
    localStorage.removeItem(CLAVE);
    restaurarNavegador();
    document.documentElement.classList.remove('modo-ahorro');
    definir('connection', new ConexionFalsa());
    definir('getBattery', () => Promise.resolve(new BateriaFalsa(0.8, false)));
  });

  afterEach(() => {
    restaurarNavegador();
    localStorage.removeItem(CLAVE);
    document.documentElement.classList.remove('modo-ahorro');
  });

  describe('señales de la conexión', () => {
    it('sin señales de ahorro el modo queda inactivo', fakeAsync(() => {
      const servicio = crearServicio();

      expect(servicio.modoAhorroActivo()).toBeFalse();
      expect(servicio.motivos()).toEqual([]);
      expect(servicio.factor()).toBe(1);
    }));

    it('con ahorro de datos del navegador el modo se activa y lo explica', fakeAsync(() => {
      const conexion = new ConexionFalsa();
      conexion.saveData = true;
      definir('connection', conexion);

      const servicio = crearServicio();

      expect(servicio.saveData()).toBeTrue();
      expect(servicio.modoAhorroActivo()).toBeTrue();
      expect(servicio.motivos()).toEqual(['ahorro de datos del navegador']);
      expect(servicio.factor()).toBe(FACTOR_RALENTIZACION);
    }));

    for (const tipo of ['slow-2g', '2g', '3g']) {
      it(`una conexión ${tipo} activa el modo`, fakeAsync(() => {
        const conexion = new ConexionFalsa();
        conexion.effectiveType = tipo;
        definir('connection', conexion);

        const servicio = crearServicio();

        expect(servicio.conexionLenta()).toBeTrue();
        expect(servicio.modoAhorroActivo()).toBeTrue();
        expect(servicio.motivos()).toEqual(['conexión lenta']);
      }));
    }

    it('una conexión 4g no activa el modo', fakeAsync(() => {
      const servicio = crearServicio();

      expect(servicio.conexionLenta()).toBeFalse();
      expect(servicio.modoAhorroActivo()).toBeFalse();
    }));

    it('reacciona cuando la conexión cambia mientras la aplicación está abierta', fakeAsync(() => {
      const conexion = new ConexionFalsa();
      definir('connection', conexion);
      const servicio = crearServicio();
      expect(servicio.modoAhorroActivo()).toBeFalse();

      conexion.cambiar({ effectiveType: '2g' });
      expect(servicio.modoAhorroActivo()).toBeTrue();

      conexion.cambiar({ effectiveType: '4g' });
      expect(servicio.modoAhorroActivo()).toBeFalse();
    }));
  });

  describe('señal de la batería', () => {
    it('con nivel 0.15 y sin cargador el modo se activa', fakeAsync(() => {
      definir('getBattery', () => Promise.resolve(new BateriaFalsa(0.15, false)));

      const servicio = crearServicio();

      expect(servicio.bateriaBaja()).toBeTrue();
      expect(servicio.modoAhorroActivo()).toBeTrue();
      expect(servicio.motivos()).toEqual(['batería baja']);
    }));

    it('con nivel 0.20 exacto y sin cargador el modo se activa', fakeAsync(() => {
      definir('getBattery', () => Promise.resolve(new BateriaFalsa(0.2, false)));

      expect(crearServicio().bateriaBaja()).toBeTrue();
    }));

    it('con nivel 0.15 y con cargador el modo no se activa', fakeAsync(() => {
      definir('getBattery', () => Promise.resolve(new BateriaFalsa(0.15, true)));

      const servicio = crearServicio();

      expect(servicio.bateriaBaja()).toBeFalse();
      expect(servicio.modoAhorroActivo()).toBeFalse();
    }));

    it('con nivel 0.8 el modo no se activa', fakeAsync(() => {
      expect(crearServicio().bateriaBaja()).toBeFalse();
    }));

    it('reacciona a los cambios de nivel y de carga', fakeAsync(() => {
      const bateria = new BateriaFalsa(0.8, false);
      definir('getBattery', () => Promise.resolve(bateria));
      const servicio = crearServicio();

      bateria.cambiar(0.1, false);
      expect(servicio.modoAhorroActivo()).toBeTrue();

      bateria.cambiar(0.1, true);
      expect(servicio.modoAhorroActivo()).toBeFalse();
    }));

    it('si la solicitud de la batería se rechaza no activa el modo ni falla', fakeAsync(() => {
      definir('getBattery', () => Promise.reject(new Error('no permitido')));

      const servicio = crearServicio();

      expect(servicio.bateriaBaja()).toBeFalse();
      expect(servicio.modoAhorroActivo()).toBeFalse();
    }));

    it('si getBattery lanza una excepción no activa el modo ni falla', fakeAsync(() => {
      definir('getBattery', () => {
        throw new Error('no disponible');
      });

      const servicio = crearServicio();

      expect(servicio.modoAhorroActivo()).toBeFalse();
    }));
  });

  describe('cuando el navegador no ofrece las API', () => {
    it('no falla ni activa el modo', fakeAsync(() => {
      definir('connection', undefined);
      definir('getBattery', undefined);

      const servicio = crearServicio();

      expect(servicio.saveData()).toBeFalse();
      expect(servicio.conexionLenta()).toBeFalse();
      expect(servicio.bateriaBaja()).toBeFalse();
      expect(servicio.modoAhorroActivo()).toBeFalse();
    }));
  });

  describe('preferencia del usuario', () => {
    it('siempre activa el modo aunque no haya señales', fakeAsync(() => {
      const servicio = crearServicio();

      servicio.setPreferencia('siempre');

      expect(servicio.modoAhorroActivo()).toBeTrue();
      expect(servicio.motivos()).toEqual(['activado por el usuario']);
    }));

    it('nunca desactiva el modo aunque haya señales', fakeAsync(() => {
      const conexion = new ConexionFalsa();
      conexion.saveData = true;
      conexion.effectiveType = '2g';
      definir('connection', conexion);
      definir('getBattery', () => Promise.resolve(new BateriaFalsa(0.05, false)));
      const servicio = crearServicio();
      expect(servicio.modoAhorroActivo()).toBeTrue();

      servicio.setPreferencia('nunca');

      expect(servicio.modoAhorroActivo()).toBeFalse();
      expect(servicio.motivos()).toEqual([]);
    }));

    it('automático sigue las señales y las enumera todas', fakeAsync(() => {
      const conexion = new ConexionFalsa();
      conexion.saveData = true;
      conexion.effectiveType = '3g';
      definir('connection', conexion);
      definir('getBattery', () => Promise.resolve(new BateriaFalsa(0.1, false)));
      const servicio = crearServicio();

      servicio.setPreferencia('automatico');

      expect(servicio.motivos()).toEqual(['ahorro de datos del navegador', 'conexión lenta', 'batería baja']);
    }));

    it('la preferencia por defecto es automático', fakeAsync(() => {
      expect(crearServicio().preferencia()).toBe('automatico');
    }));

    it('la preferencia sobrevive a recrear el servicio', fakeAsync(() => {
      crearServicio().setPreferencia('siempre');
      TestBed.resetTestingModule();

      const nuevo = crearServicio();

      expect(nuevo.preferencia()).toBe('siempre');
      expect(nuevo.modoAhorroActivo()).toBeTrue();
    }));

    it('un valor guardado que no es válido se ignora', fakeAsync(() => {
      localStorage.setItem(CLAVE, 'cualquier-cosa');

      expect(crearServicio().preferencia()).toBe('automatico');
    }));

    it('si el almacenamiento falla al leer, el servicio funciona con el valor por defecto', fakeAsync(() => {
      spyOn(Storage.prototype, 'getItem').and.throwError('almacenamiento bloqueado');

      const servicio = crearServicio();

      expect(servicio.preferencia()).toBe('automatico');
      expect(servicio.modoAhorroActivo()).toBeFalse();
    }));

    it('si el almacenamiento falla al guardar, la preferencia sigue activa en la sesión', fakeAsync(() => {
      const servicio = crearServicio();
      spyOn(Storage.prototype, 'setItem').and.throwError('almacenamiento bloqueado');

      expect(() => servicio.setPreferencia('siempre')).not.toThrow();
      expect(servicio.preferencia()).toBe('siempre');
      expect(servicio.modoAhorroActivo()).toBeTrue();
    }));
  });

  describe('clase del elemento raíz', () => {
    it('refleja si el modo está activo', fakeAsync(() => {
      const servicio = crearServicio();
      expect(document.documentElement.classList.contains('modo-ahorro')).toBeFalse();

      servicio.setPreferencia('siempre');
      TestBed.tick();
      expect(document.documentElement.classList.contains('modo-ahorro')).toBeTrue();

      servicio.setPreferencia('nunca');
      TestBed.tick();
      expect(document.documentElement.classList.contains('modo-ahorro')).toBeFalse();
    }));
  });

  describe('visibilidad de la pestaña', () => {
    it('refleja si la pestaña está oculta', fakeAsync(() => {
      const servicio = crearServicio();
      expect(servicio.pestanaOculta()).toBeFalse();

      spyOnProperty(document, 'visibilityState', 'get').and.returnValue('hidden');
      document.dispatchEvent(new Event('visibilitychange'));

      expect(servicio.pestanaOculta()).toBeTrue();
    }));
  });

  describe('limpieza', () => {
    it('al destruir el servicio se retiran todos los escuchadores', fakeAsync(() => {
      const conexion = new ConexionFalsa();
      const bateria = new BateriaFalsa(0.8, false);
      definir('connection', conexion);
      definir('getBattery', () => Promise.resolve(bateria));
      const retiraConexion = spyOn(conexion, 'removeEventListener').and.callThrough();
      const retiraBateria = spyOn(bateria, 'removeEventListener').and.callThrough();
      const retiraDocumento = spyOn(document, 'removeEventListener').and.callThrough();
      crearServicio();

      TestBed.resetTestingModule();

      expect(retiraConexion).toHaveBeenCalledWith('change', jasmine.any(Function));
      expect(retiraBateria).toHaveBeenCalledWith('levelchange', jasmine.any(Function));
      expect(retiraBateria).toHaveBeenCalledWith('chargingchange', jasmine.any(Function));
      expect(retiraDocumento).toHaveBeenCalledWith('visibilitychange', jasmine.any(Function));
    }));

    it('si se destruye antes de que responda la batería no registra escuchadores', fakeAsync(() => {
      const bateria = new BateriaFalsa(0.8, false);
      const agrega = spyOn(bateria, 'addEventListener').and.callThrough();
      definir('getBattery', () => Promise.resolve(bateria));
      TestBed.inject(AhorroEnergiaService);

      TestBed.resetTestingModule();
      flushMicrotasks();

      expect(agrega).not.toHaveBeenCalled();
    }));
  });

  describe('sondeo adaptativo: ejecuciones en 10 minutos simulados', () => {
    const casos = [
      { nombre: 'indicador de estado del tiempo real (3 s)', periodoMs: 3000, normal: 200, ahorro: 66 },
      { nombre: 'hora actual del horario (60 s)', periodoMs: 60000, normal: 10, ahorro: 3 },
    ];

    for (const caso of casos) {
      it(`${caso.nombre}: normal ${caso.normal}, ahorro ${caso.ahorro}, pestaña oculta 0`, fakeAsync(() => {
        const servicio = crearServicio();
        const documento = new DocumentoFalso();
        const comoDocumento = () => documento as unknown as Document;

        let normal = 0;
        const sondeoNormal = servicio.sondeo(caso.periodoMs, { documento: comoDocumento() }).subscribe(() => normal++);
        tick(DIEZ_MINUTOS);
        sondeoNormal.unsubscribe();

        servicio.setPreferencia('siempre');
        let ahorro = 0;
        const sondeoAhorro = servicio.sondeo(caso.periodoMs, { documento: comoDocumento() }).subscribe(() => ahorro++);
        tick(DIEZ_MINUTOS);
        sondeoAhorro.unsubscribe();

        servicio.setPreferencia('automatico');
        let oculta = 0;
        const sondeoOculto = servicio.sondeo(caso.periodoMs, { documento: comoDocumento() }).subscribe(() => oculta++);
        documento.cambiarA('hidden');
        tick(DIEZ_MINUTOS);
        const ocultaAlTerminar = oculta;
        documento.cambiarA('visible');
        const alVolver = oculta;
        sondeoOculto.unsubscribe();

        expect(normal).toBe(caso.normal);
        expect(ahorro).toBe(caso.ahorro);
        expect(ocultaAlTerminar).toBe(0);
        expect(alVolver).toBe(1);
      }));
    }

    it('un periodo ya programado se respeta y el siguiente usa el factor vigente', fakeAsync(() => {
      const servicio = crearServicio();
      const documento = new DocumentoFalso();
      let emisiones = 0;
      const suscripcion = servicio
        .sondeo(1000, { documento: documento as unknown as Document })
        .subscribe(() => emisiones++);

      tick(1000);
      expect(emisiones).toBe(1);

      servicio.setPreferencia('siempre');
      tick(1000);
      expect(emisiones).toBe(2);

      tick(FACTOR_RALENTIZACION * 1000 - 1);
      expect(emisiones).toBe(2);
      tick(1);
      expect(emisiones).toBe(3);
      suscripcion.unsubscribe();
    }));
  });
});
