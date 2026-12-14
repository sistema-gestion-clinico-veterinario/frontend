import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ReservaRapidaDialogComponent } from './reserva-rapida-dialog.component';
import { CitaService } from '../../../../core/services/cita.service';

describe('ReservaRapidaDialogComponent', () => {
  let fixture: ComponentFixture<ReservaRapidaDialogComponent>;
  let component: ReservaRapidaDialogComponent;
  let citaService: jasmine.SpyObj<CitaService>;

  const servicios = [
    { id: 1, nombre: 'Consulta', activo: true, disponible: true, permiteEmergencia: true, tipoEmpleadoId: 10 },
    { id: 2, nombre: 'Baño', activo: true, disponible: true, permiteEmergencia: false, tipoEmpleadoId: 20 },
    { id: 3, nombre: 'Inactivo', activo: false, disponible: true, permiteEmergencia: true, tipoEmpleadoId: 10 },
    { id: 4, nombre: 'Cirugía', activo: true, disponible: true, permiteEmergencia: true, tipoEmpleadoId: 10, especialidadId: 100 },
    { id: 5, nombre: 'Sin restricción', activo: true, disponible: true, permiteEmergencia: false }
  ] as any;

  const empleados = [
    { id: 7, nombre: 'Ana', apellido: 'Paz', tipoEmpleadoIds: [10], especialidadIds: [100] },
    { id: 8, nombre: 'Luis', apellido: 'Rojas', tipoEmpleadoIds: [10], especialidadIds: [] },
    { id: 9, nombre: 'Eva', apellido: 'Soto', tipoEmpleadoIds: [20], especialidadIds: [] }
  ];

  beforeEach(async () => {
    citaService = jasmine.createSpyObj('CitaService', ['reservaRapida', 'getAdminDisponibilidad']);
    citaService.getAdminDisponibilidad.and.returnValue(of({ data: ['09:00', '09:30'] } as any));
    await TestBed.configureTestingModule({
      imports: [ReservaRapidaDialogComponent],
      providers: [{ provide: CitaService, useValue: citaService }]
    }).compileComponents();
    fixture = TestBed.createComponent(ReservaRapidaDialogComponent);
    fixture.componentRef.setInput('empleados', empleados);
    fixture.componentRef.setInput('servicios', servicios);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('ofrece solo servicios activos y disponibles', () => {
    expect(component.serviciosDisponibles().map(s => s.id)).toEqual([1, 2, 4, 5]);
  });

  it('no ofrece personal hasta elegir el servicio', () => {
    expect(component.personalDisponible()).toEqual([]);
    const selector = fixture.nativeElement.querySelector('#rrPersonal') as HTMLSelectElement;
    expect(selector.disabled).toBeTrue();
  });

  it('ofrece al personal del tipo que exige el servicio, no solo a veterinarios', () => {
    component.elegirServicio(2);
    expect(component.personalDisponible().map(p => p.value)).toEqual([9]);
    component.elegirServicio(1);
    expect(component.personalDisponible().map(p => p.value)).toEqual([7, 8]);
  });

  it('exige la especialidad cuando el servicio la pide', () => {
    component.elegirServicio(4);
    expect(component.personalDisponible().map(p => p.value)).toEqual([7]);
  });

  it('ofrece a todo el personal si el servicio no exige un tipo', () => {
    component.elegirServicio(5);
    expect(component.personalDisponible().map(p => p.value)).toEqual([7, 8, 9]);
  });

  it('avisa cuando nadie está habilitado para el servicio', () => {
    fixture.componentRef.setInput('empleados', [empleados[2]]);
    component.elegirServicio(1);
    fixture.detectChanges();
    expect(component.personalDisponible()).toEqual([]);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('No hay personal habilitado para este servicio');
  });

  it('ignora a un profesional que no corresponde al servicio elegido', () => {
    component.elegirServicio(2);
    component.elegirVeterinario(7);
    expect(component.veterinarioId()).toBeNull();
    component.elegirVeterinario(9);
    expect(component.veterinarioId()).toBe(9);
  });

  it('ignora al profesional si todavía no hay servicio', () => {
    component.elegirVeterinario(7);
    expect(component.veterinarioId()).toBeNull();
  });

  it('al cambiar de servicio conserva al profesional si sigue habilitado y lo quita si no', () => {
    component.elegirServicio(1);
    component.elegirVeterinario(8);
    component.elegirServicio(5);
    expect(component.veterinarioId()).toBe(8);
    component.elegirServicio(2);
    expect(component.veterinarioId()).toBeNull();
  });

  it('al quitar al profesional por cambio de servicio borra los horarios cargados', () => {
    component.elegirServicio(1);
    component.elegirVeterinario(8);
    component.elegirFecha('2026-12-10');
    expect(component.horarios().length).toBe(2);
    component.elegirServicio(2);
    expect(component.horarios()).toEqual([]);
  });

  it('solo permite emergencia en servicios que la admiten', () => {
    component.elegirServicio(2);
    expect(component.permiteEmergencia()).toBeFalse();
    component.elegirServicio(1);
    expect(component.permiteEmergencia()).toBeTrue();
  });

  it('desmarca la emergencia al cambiar a un servicio que no la admite', () => {
    component.elegirServicio(1);
    component.alternarEmergencia(true);
    component.elegirServicio(2);
    expect(component.esEmergencia()).toBeFalse();
  });

  it('carga los horarios libres al elegir servicio, profesional y fecha', () => {
    component.elegirServicio(1);
    component.elegirVeterinario(7);
    component.elegirFecha('2026-12-10');
    expect(citaService.getAdminDisponibilidad).toHaveBeenCalledWith(7, '2026-12-10', 1, false);
    expect(component.horarios()).toEqual(['09:00', '09:30']);
  });

  it('no envía si falta el motivo', () => {
    component.elegirServicio(1);
    component.elegirVeterinario(7);
    component.alternarEmergencia(true);

    component.reservar();

    expect(citaService.reservaRapida).not.toHaveBeenCalled();
    expect(component.errorMotivo()).not.toBe('');
  });

  it('no envía una cita normal sin hora elegida', () => {
    component.elegirServicio(1);
    component.elegirVeterinario(7);
    component.motivo.set('Control de vacunas');

    component.reservar();

    expect(citaService.reservaRapida).not.toHaveBeenCalled();
  });

  it('no envía sin profesional', () => {
    component.elegirServicio(1);
    component.alternarEmergencia(true);
    component.motivo.set('Atropello');

    component.reservar();

    expect(citaService.reservaRapida).not.toHaveBeenCalled();
  });

  it('rechaza un teléfono inválido', () => {
    component.telefono.set('12ab');
    expect(component.errorTelefono()).not.toBe('');
    component.telefono.set('987654321');
    expect(component.errorTelefono()).toBe('');
  });

  it('reserva con un profesional que no es veterinario cuando el servicio lo pide', () => {
    citaService.reservaRapida.and.returnValue(of({ data: { id: 6 } } as any));
    component.elegirServicio(2);
    component.elegirVeterinario(9);
    component.elegirFecha('2026-12-10');
    component.hora.set('09:00');
    component.motivo.set('Baño y corte');

    component.reservar();

    const enviado = citaService.reservaRapida.calls.mostRecent().args[0];
    expect(enviado.veterinarioId).toBe(9);
    expect(enviado.servicioId).toBe(2);
  });

  it('reserva una emergencia para ahora con los datos opcionales recortados', () => {
    citaService.reservaRapida.and.returnValue(of({ data: { id: 5 } } as any));
    const emitido = jasmine.createSpy('reservado');
    component.reservado.subscribe(emitido);
    component.elegirServicio(1);
    component.elegirVeterinario(7);
    component.alternarEmergencia(true);
    component.motivo.set('  Atropello  ');
    component.nombreMascota.set(' Firulais ');
    component.telefono.set('');
    const antes = Date.now();

    component.reservar();

    const enviado = citaService.reservaRapida.calls.mostRecent().args[0];
    expect(enviado.esEmergencia).toBeTrue();
    expect(enviado.motivoCita).toBe('Atropello');
    expect(enviado.nombreMascota).toBe('Firulais');
    expect(enviado.telefono).toBeUndefined();
    expect(new Date(enviado.fechaHoraInicio).getTime()).toBeGreaterThan(antes + 60_000);
    expect(emitido).toHaveBeenCalled();
  });

  it('muestra el mensaje del servidor si falla', () => {
    citaService.reservaRapida.and.returnValue(throwError(() => ({ error: { message: 'El veterinario ya tiene una cita programada en ese horario' } })));
    component.elegirServicio(1);
    component.elegirVeterinario(7);
    component.alternarEmergencia(true);
    component.motivo.set('Atropello');

    component.reservar();

    expect(component.error()).toContain('ya tiene una cita');
    expect(component.enviando()).toBeFalse();
  });
});
