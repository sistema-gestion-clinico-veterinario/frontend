import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { AuditoriaComponent } from './auditoria.component';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { RealtimeStompService } from '../../../core/services/realtime-stomp.service';
import { AhorroEnergiaService } from '../../../core/services/ahorro-energia.service';
import { AuthStore } from '../../../store/auth.store';

describe('AuditoriaComponent', () => {
  let component: AuditoriaComponent;
  let fixture: ComponentFixture<AuditoriaComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AuditoriaComponent, HttpClientTestingModule],
    })
    .overrideComponent(AuditoriaComponent, { set: { template: '' } })
    .compileComponents();

    fixture = TestBed.createComponent(AuditoriaComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('un administrador de clínica nunca intenta suscribirse al canal global', () => {
    const authStore = TestBed.inject(AuthStore);
    const realtime = TestBed.inject(RealtimeStompService);
    const connect = spyOn(realtime, 'connect');
    authStore.setAuth({
      token: 'token', refreshToken: 'refresh', roles: ['ROLE_ADMIN'], activeRolePurpose: 'COMPANY_ADMIN',
      companyId: null, passwordChanged: true, needsCompanySelection: false, menu: []
    });

    component.setupWebSocket(undefined);

    expect(connect).not.toHaveBeenCalled();
  });

  it('usa la empresa seleccionada mientras el identificador de sesión aún se inicializa', () => {
    const authStore = TestBed.inject(AuthStore);
    authStore.setAuth({
      token: 'token', refreshToken: 'refresh', roles: ['ROLE_ADMIN'], activeRolePurpose: 'COMPANY_ADMIN',
      companyId: null, selectedEnterprise: { establishmentId: 27, name: 'Clínica' },
      passwordChanged: true, needsCompanySelection: false, menu: []
    });

    const filters = (component as any).buildActiveFilters();

    expect(filters.companyId).toBe(27);
  });
});

describe('AuditoriaComponent - dispositivo', () => {
  let fixture: ComponentFixture<AuditoriaComponent>;
  let component: AuditoriaComponent;

  const registro = (parcial: Record<string, unknown> = {}) => ({
    id: 1, timestamp: '2026-10-06T10:15:00', userEmail: 'felipe@patitas.test', userRole: 'ROLE_ADMIN', companyId: 1,
    companyName: 'Clínica Patitas', action: 'PUBLICAR_AVISO_PRIVACIDAD', module: 'Seguridad',
    details: 'Se publicó la versión 2 del aviso de privacidad', ipAddress: '190.40.10.5', dispositivo: 'Chrome en Windows', ...parcial
  }) as any;
  const texto = () => (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ') ?? '';

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [AuditoriaComponent, HttpClientTestingModule] }).compileComponents();
    fixture = TestBed.createComponent(AuditoriaComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('la tabla tiene una columna de dispositivo junto al origen de la conexión', () => {
    component.logs.set([registro(), registro({ id: 2, dispositivo: null, ipAddress: null })]);
    fixture.detectChanges();

    const cabeceras = [...(fixture.nativeElement as HTMLElement).querySelectorAll('th')].map(th => th.textContent?.trim());
    expect(cabeceras).toContain('Origen IP');
    expect(cabeceras).toContain('Dispositivo');
    expect(cabeceras.indexOf('Dispositivo')).toBe(cabeceras.indexOf('Origen IP') + 1);
    expect(texto()).toContain('Chrome en Windows');
    expect(texto()).toContain('No registrado');
  });

  it('en el listado para celulares también se ve el dispositivo', () => {
    component.logs.set([registro()]);
    fixture.detectChanges();

    expect(texto()).toContain('190.40.10.5 · Chrome en Windows');
  });

  it('un evento antiguo sin dispositivo lo dice en vez de dejarlo en blanco', () => {
    component.logs.set([registro({ dispositivo: undefined })]);
    fixture.detectChanges();

    expect(texto()).toContain('Dispositivo no registrado');
  });

  it('se pueden filtrar los cambios al catálogo de vistas por módulo y por acción', () => {
    expect(component.modulesList).toContain('Catálogo de vistas');
    expect(component.actionsList).toEqual(jasmine.arrayContaining([
      'REGISTRAR_VISTA', 'MODIFICAR_VISTA', 'RETIRAR_VISTA', 'REORDENAR_VISTAS',
      'REGISTRAR_MODULO', 'MODIFICAR_MODULO', 'RETIRAR_MODULO'
    ]));
  });

  it('se pueden filtrar las solicitudes de cancelación de datos y su resolución', () => {
    expect(component.modulesList).toContain('Privacidad');
    expect(component.actionsList).toEqual(jasmine.arrayContaining([
      'SOLICITAR_CANCELACION_DATOS', 'REGISTRAR_SOLICITUD_CANCELACION_DATOS',
      'EJECUTAR_CANCELACION_DATOS', 'RECHAZAR_CANCELACION_DATOS'
    ]));
  });

  it('se pueden filtrar los cambios de roles, permisos y asignaciones, que son las acciones elevadas', () => {
    expect(component.modulesList).toEqual(jasmine.arrayContaining(['Roles', 'Empresa']));
    expect(component.actionsList).toEqual(jasmine.arrayContaining([
      'CREAR_ROL', 'MODIFICAR_ROL', 'ACTIVAR_ROL', 'DESACTIVAR_ROL', 'ELIMINAR_ROL',
      'MODIFICAR_PERMISOS_ROL', 'MODIFICAR_ASIGNACIONES_ROL', 'ACTUALIZAR_EMPRESA'
    ]));
  });
});

describe('AuditoriaComponent - temporizador del estado del tiempo real', () => {
  const DIEZ_MINUTOS = 10 * 60 * 1000;
  let visibilidad: jasmine.Spy;

  beforeEach(async () => {
    visibilidad = spyOnProperty(document, 'visibilityState', 'get').and.returnValue('visible');
    await TestBed.configureTestingModule({ imports: [AuditoriaComponent, HttpClientTestingModule] })
      .overrideComponent(AuditoriaComponent, { set: { template: '' } })
      .compileComponents();
  });

  afterEach(() => {
    localStorage.removeItem('softvet_ahorro_preferencia');
    document.documentElement.classList.remove('modo-ahorro');
  });

  function crear() {
    const fixture = TestBed.createComponent(AuditoriaComponent);
    fixture.detectChanges();
    const consultas = jasmine.createSpy('isConnected').and.returnValue(true);
    (fixture.componentInstance as any).realtimeConnection = { isConnected: consultas, disconnect: () => undefined };
    return { fixture, consultas };
  }

  it('en 10 minutos simulados consulta 200 veces en modo normal', fakeAsync(() => {
    const { fixture, consultas } = crear();

    tick(DIEZ_MINUTOS);

    expect(consultas).toHaveBeenCalledTimes(200);
    fixture.destroy();
  }));

  it('en 10 minutos simulados consulta 66 veces con el modo ahorro activo', fakeAsync(() => {
    TestBed.inject(AhorroEnergiaService).setPreferencia('siempre');
    const { fixture, consultas } = crear();

    tick(DIEZ_MINUTOS);

    expect(consultas).toHaveBeenCalledTimes(66);
    fixture.destroy();
  }));

  it('con la pestaña oculta no consulta y al volver actualiza una vez', fakeAsync(() => {
    visibilidad.and.returnValue('hidden');
    const { fixture, consultas } = crear();

    tick(DIEZ_MINUTOS);
    expect(consultas).not.toHaveBeenCalled();

    visibilidad.and.returnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(consultas).toHaveBeenCalledTimes(1);
    fixture.destroy();
  }));

  it('al destruir el componente deja de consultar y no queda ningún temporizador', fakeAsync(() => {
    const { fixture, consultas } = crear();
    tick(9000);
    expect(consultas).toHaveBeenCalledTimes(3);

    fixture.destroy();
    tick(DIEZ_MINUTOS);

    expect(consultas).toHaveBeenCalledTimes(3);
  }));
});
