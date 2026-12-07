import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { Router } from '@angular/router';
import { VincularPacienteDialogComponent } from './vincular-paciente-dialog.component';
import { CitaService } from '../../../../core/services/cita.service';
import { ApoderadoService } from '../../../../core/services/apoderado.service';
import { MascotaService } from '../../../../core/services/mascota.service';

describe('VincularPacienteDialogComponent', () => {
  let fixture: ComponentFixture<VincularPacienteDialogComponent>;
  let component: VincularPacienteDialogComponent;
  let citaService: jasmine.SpyObj<CitaService>;
  let apoderadoService: jasmine.SpyObj<ApoderadoService>;
  let mascotaService: jasmine.SpyObj<MascotaService>;
  let router: jasmine.SpyObj<Router>;

  beforeEach(async () => {
    citaService = jasmine.createSpyObj('CitaService', ['vincularPaciente']);
    apoderadoService = jasmine.createSpyObj('ApoderadoService', ['listar']);
    mascotaService = jasmine.createSpyObj('MascotaService', ['listar']);
    router = jasmine.createSpyObj('Router', ['navigate']);
    await TestBed.configureTestingModule({
      imports: [VincularPacienteDialogComponent],
      providers: [
        { provide: CitaService, useValue: citaService },
        { provide: ApoderadoService, useValue: apoderadoService },
        { provide: MascotaService, useValue: mascotaService },
        { provide: Router, useValue: router }
      ]
    }).compileComponents();
    fixture = TestBed.createComponent(VincularPacienteDialogComponent);
    fixture.componentRef.setInput('cita', { id: 9, mascotaNombre: 'Firulais', datosPendientes: true } as any);
    fixture.componentRef.setInput('companyId', 4);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('no busca con menos de 2 caracteres', () => {
    component.busqueda.set('a');
    component.buscar();
    expect(apoderadoService.listar).not.toHaveBeenCalled();
  });

  it('busca por documento cuando el texto son solo dígitos', () => {
    apoderadoService.listar.and.returnValue(of({ data: { content: [] } } as any));
    component.busqueda.set('12345678');

    component.buscar();

    expect(apoderadoService.listar).toHaveBeenCalledWith(4, undefined, '12345678', 0, 10, true);
    expect(component.buscado()).toBeTrue();
  });

  it('busca por nombre cuando el texto no es numérico', () => {
    apoderadoService.listar.and.returnValue(of({ data: { content: [{ id: 3, nombre: 'Rosa', apellido: 'Quispe' }] } } as any));
    component.busqueda.set('Rosa');

    component.buscar();

    expect(apoderadoService.listar).toHaveBeenCalledWith(4, 'Rosa', undefined, 0, 10, true);
    expect(component.propietarios().length).toBe(1);
  });

  it('al elegir un cliente carga solo sus mascotas activas', () => {
    mascotaService.listar.and.returnValue(of({ data: { content: [{ id: 11, nombreCompleto: 'Luna' }] } } as any));

    component.elegirPropietario({ id: 3 } as any);

    expect(mascotaService.listar).toHaveBeenCalledWith(4, undefined, undefined, 0, 50, true, true, 3);
    expect(component.mascotas().length).toBe(1);
  });

  it('no vincula sin mascota elegida', () => {
    component.vincular();
    expect(citaService.vincularPaciente).not.toHaveBeenCalled();
  });

  it('vincula la cita con la mascota elegida y avisa', () => {
    citaService.vincularPaciente.and.returnValue(of({ data: { id: 9 } } as any));
    const emitido = jasmine.createSpy('vinculada');
    component.vinculada.subscribe(emitido);
    component.mascotaId.set(11);

    component.vincular();

    expect(citaService.vincularPaciente).toHaveBeenCalledWith(9, 11);
    expect(emitido).toHaveBeenCalled();
  });

  it('muestra el mensaje del servidor si no puede vincular', () => {
    citaService.vincularPaciente.and.returnValue(throwError(() => ({ error: { message: 'La mascota ya tiene otra cita programada en ese horario' } })));
    component.mascotaId.set(11);

    component.vincular();

    expect(component.error()).toContain('otra cita');
    expect(component.enviando()).toBeFalse();
  });

  it('lleva a registrar un cliente nuevo y cierra el modal', () => {
    const cerrado = jasmine.createSpy('closed');
    component.closed.subscribe(cerrado);

    component.registrarCliente();

    expect(cerrado).toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/clientes/nuevo']);
  });
});
