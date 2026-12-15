import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { ConsultaFormComponent } from './consulta-form.component';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { MessageService, ConfirmationService } from 'primeng/api';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { AuthStore } from '../../../store/auth.store';
import { of, throwError } from 'rxjs';
import { MenuItemDTO } from '../../../models/response/auth-login-response.model';
import { HistoriaClinicaService } from '../../../core/services/historia-clinica.service';

describe('ConsultaFormComponent – permission computed signals', () => {
  let component: ConsultaFormComponent;
  let fixture: ComponentFixture<ConsultaFormComponent>;
  let store: InstanceType<typeof AuthStore>;

  function makeHistoriasItem(overrides: Partial<MenuItemDTO> = {}): MenuItemDTO {
    return {
      id: 1, codigo: 'VISTA_HISTORIAS', nombre: 'Historias', activo: true,
      leer: true, escribir: true, modificar: true, eliminar: true,
      ruta: '/historias-clinicas', ...overrides,
    } as MenuItemDTO;
  }

  const baseAuth = {
    token: null as null, refreshToken: null as null,
    roles: [] as string[], menu: [] as any[],
    passwordChanged: false, needsCompanySelection: false,
  };

  beforeEach(async () => {
    localStorage.clear();

    await TestBed.configureTestingModule({
      imports: [ConsultaFormComponent, HttpClientTestingModule],
      providers: [
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: { get: () => '1' } },
            params: of({ id: '1' }),
            queryParams: of({}),
            queryParamMap: of(convertToParamMap({})),
          },
        },
        { provide: Router, useValue: jasmine.createSpyObj('Router', ['navigate', 'navigateByUrl']) },
        { provide: MessageService, useValue: { add: jasmine.createSpy('add') } },
        { provide: ConfirmationService, useValue: { confirm: jasmine.createSpy('confirm') } },
      ],
    })
      .overrideComponent(ConsultaFormComponent, { set: { template: '' } })
      .compileComponents();

    fixture = TestBed.createComponent(ConsultaFormComponent);
    component = fixture.componentInstance;
    store = TestBed.inject(AuthStore);
    store.logout();
  });

  it('canCreateReceta is true when user has write access and consulta is open', () => {
    store.setAuth({ ...baseAuth, roles: ['ROLE_EMPLEADO'], menu: [makeHistoriasItem()] });
    component.isCerrada.set(false);
    expect(component.canCreateReceta()).toBeTrue();
  });

  it('canCreateReceta is false when user has no write access', () => {
    store.setAuth({ ...baseAuth, roles: ['ROLE_EMPLEADO'], menu: [] });
    component.isCerrada.set(false);
    expect(component.canCreateReceta()).toBeFalse();
  });

  it('keeps a closed consultation read-only even for an administrator', () => {
    store.setAuth({ ...baseAuth, activeRolePurpose: 'COMPANY_ADMIN', menu: [makeHistoriasItem()] });
    component.isCerrada.set(true);
    component.accessMode.set('edit');
    expect(component.canEditConsulta()).toBeFalse();
    expect(component.canModifyReceta()).toBeFalse();
  });

  it('canDeleteReceta is true when user has delete access and consulta is open', () => {
    store.setAuth({ ...baseAuth, roles: ['ROLE_EMPLEADO'], menu: [makeHistoriasItem()] });
    component.isCerrada.set(false);
    expect(component.canDeleteReceta()).toBeTrue();
  });

  it('muestra desde el primer render los botones para cerrar y reabrir la consulta', () => {
    spyOn(component, 'canEditConsulta').and.returnValue(true);
    spyOn(component, 'canReabrirConsulta').and.returnValue(true);
    const confirm = (component as any).confirmSvc.confirm as jasmine.Spy;

    component.confirmarCerrar();
    const cerrar = confirm.calls.mostRecent().args[0] as any;

    expect(cerrar.acceptLabel).toBe('Sí, cerrar');
    expect(cerrar.rejectLabel).toBe('Cancelar');

    component.confirmarReabrir();
    const reabrir = confirm.calls.mostRecent().args[0] as any;

    expect(reabrir.acceptLabel).toBe('Sí, reabrir');
    expect(reabrir.rejectLabel).toBe('Cancelar');
  });

  it('does not persist the consultation when a clinical field changes', fakeAsync(() => {
    const http = TestBed.inject(HttpTestingController);
    store.setAuth({ ...baseAuth, roles: ['ROLE_EMPLEADO'], menu: [makeHistoriasItem()] });

    component.ngOnInit();
    component.form.patchValue({
      version: 1,
      tipoConsulta: 'CONTROL_RUTINA',
      pesoEnConsulta: 10,
      anamnesis: 'Paciente estable',
    });
    tick(1500);

    http.expectNone(req => req.method === 'PUT' && req.url.includes('/consultations/'));
  }));

  it('si la consulta no se puede abrir, indica el motivo en lugar de dejar la pantalla vacía', () => {
    const hcService = TestBed.inject(HistoriaClinicaService);
    const getConsulta = spyOn(hcService, 'getConsulta');

    getConsulta.and.returnValue(throwError(() => ({ status: 404 })));
    component.loadConsulta();
    expect(component.errorCarga()).toBe('NO_ENCONTRADO');
    expect(component.consulta()).toBeNull();

    getConsulta.and.returnValue(throwError(() => ({ status: 403 })));
    component.loadConsulta();
    expect(component.errorCarga()).toBe('SIN_PERMISO');

    getConsulta.and.returnValue(throwError(() => ({ status: 500 })));
    component.loadConsulta();
    expect(component.errorCarga()).toBe('FALLO');
  });

  it('exige anotar cuál fue la vacuna o la desparasitación cuando se marca como aplicada', () => {
    expect(component.observacionPreventivaFaltante()).toBeNull();

    component.form.patchValue({ vacunacionAplicada: true, observacionVacunacion: '   ' });
    expect(component.observacionPreventivaFaltante()?.control).toBe('observacionVacunacion');

    component.form.patchValue({ observacionVacunacion: 'Antirrábica en otra veterinaria' });
    expect(component.observacionPreventivaFaltante()).toBeNull();

    component.form.patchValue({ desparasitacionAplicada: true, observacionDesparasitacion: '' });
    expect(component.observacionPreventivaFaltante()?.control).toBe('observacionDesparasitacion');

    component.form.patchValue({ desparasitacionAplicada: false });
    expect(component.observacionPreventivaFaltante()).toBeNull();
  });
});
