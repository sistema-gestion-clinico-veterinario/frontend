import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ReservaRapidaDialogComponent } from './reserva-rapida-dialog.component';
import { CitaService } from '../../../../core/services/cita.service';

describe('ReservaRapidaDialogComponent', () => {
  let fixture: ComponentFixture<ReservaRapidaDialogComponent>;
  let component: ReservaRapidaDialogComponent;
  let citaService: jasmine.SpyObj<CitaService>;

  const servicios = [
    { id: 1, nombre: 'Consulta', activo: true, disponible: true, permiteEmergencia: true },
    { id: 2, nombre: 'Baño', activo: true, disponible: true, permiteEmergencia: false },
    { id: 3, nombre: 'Inactivo', activo: false, disponible: true, permiteEmergencia: true }
  ] as any;

  beforeEach(async () => {
    citaService = jasmine.createSpyObj('CitaService', ['reservaRapida', 'getAdminDisponibilidad']);
    citaService.getAdminDisponibilidad.and.returnValue(of({ data: ['09:00', '09:30'] } as any));
    await TestBed.configureTestingModule({
      imports: [ReservaRapidaDialogComponent],
      providers: [{ provide: CitaService, useValue: citaService }]
    }).compileComponents();
    fixture = TestBed.createComponent(ReservaRapidaDialogComponent);
    fixture.componentRef.setInput('veterinarios', [{ label: 'Dra. Ana', value: 7 }]);
    fixture.componentRef.setInput('servicios', servicios);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('ofrece solo servicios activos y disponibles', () => {
    expect(component.serviciosDisponibles().map(s => s.id)).toEqual([1, 2]);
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

  it('carga los horarios libres al elegir veterinario, servicio y fecha', () => {
    component.elegirVeterinario(7);
    component.elegirServicio(1);
    component.elegirFecha('2026-12-10');
    expect(citaService.getAdminDisponibilidad).toHaveBeenCalledWith(7, '2026-12-10', 1, false);
    expect(component.horarios()).toEqual(['09:00', '09:30']);
  });

  it('no envía si falta el motivo', () => {
    component.elegirVeterinario(7);
    component.elegirServicio(1);
    component.alternarEmergencia(true);

    component.reservar();

    expect(citaService.reservaRapida).not.toHaveBeenCalled();
    expect(component.errorMotivo()).not.toBe('');
  });

  it('no envía una cita normal sin hora elegida', () => {
    component.elegirVeterinario(7);
    component.elegirServicio(1);
    component.motivo.set('Control de vacunas');

    component.reservar();

    expect(citaService.reservaRapida).not.toHaveBeenCalled();
  });

  it('rechaza un teléfono inválido', () => {
    component.telefono.set('12ab');
    expect(component.errorTelefono()).not.toBe('');
    component.telefono.set('987654321');
    expect(component.errorTelefono()).toBe('');
  });

  it('reserva una emergencia para ahora con los datos opcionales recortados', () => {
    citaService.reservaRapida.and.returnValue(of({ data: { id: 5 } } as any));
    const emitido = jasmine.createSpy('reservado');
    component.reservado.subscribe(emitido);
    component.elegirVeterinario(7);
    component.elegirServicio(1);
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
    component.elegirVeterinario(7);
    component.elegirServicio(1);
    component.alternarEmergencia(true);
    component.motivo.set('Atropello');

    component.reservar();

    expect(component.error()).toContain('ya tiene una cita');
    expect(component.enviando()).toBeFalse();
  });
});
