import { ConfirmationService } from 'primeng/api';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { RosterComponent } from './roster.component';
import { AhorroEnergiaService } from '../../../../core/services/ahorro-energia.service';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { RouterTestingModule } from '@angular/router/testing';

describe('RosterComponent', () => {
  let component: RosterComponent;
  let fixture: ComponentFixture<RosterComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RosterComponent, HttpClientTestingModule, RouterTestingModule],
      providers: [ConfirmationService]
    })
    .compileComponents();

    fixture = TestBed.createComponent(RosterComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});

describe('RosterComponent - temporizador de la hora actual', () => {
  const DIEZ_MINUTOS = 10 * 60 * 1000;
  let visibilidad: jasmine.Spy;

  beforeEach(async () => {
    visibilidad = spyOnProperty(document, 'visibilityState', 'get').and.returnValue('visible');
    await TestBed.configureTestingModule({
      imports: [RosterComponent, HttpClientTestingModule, RouterTestingModule],
      providers: [ConfirmationService]
    }).compileComponents();
  });

  afterEach(() => {
    localStorage.removeItem('softvet_ahorro_preferencia');
    document.documentElement.classList.remove('modo-ahorro');
  });

  function crear() {
    const fixture = TestBed.createComponent(RosterComponent);
    fixture.detectChanges();
    fixture.componentInstance.viewMode.set('day');
    const actualizaciones = spyOn(fixture.componentInstance as any, 'updateTimeOffset');
    return { fixture, actualizaciones };
  }

  it('en 10 minutos simulados actualiza 10 veces en modo normal', fakeAsync(() => {
    const { fixture, actualizaciones } = crear();

    tick(DIEZ_MINUTOS);

    expect(actualizaciones).toHaveBeenCalledTimes(10);
    fixture.destroy();
  }));

  it('en 10 minutos simulados actualiza 3 veces con el modo ahorro activo', fakeAsync(() => {
    TestBed.inject(AhorroEnergiaService).setPreferencia('siempre');
    const { fixture, actualizaciones } = crear();

    tick(DIEZ_MINUTOS);

    expect(actualizaciones).toHaveBeenCalledTimes(3);
    fixture.destroy();
  }));

  it('con la pestaña oculta no actualiza y al volver actualiza una vez', fakeAsync(() => {
    visibilidad.and.returnValue('hidden');
    const { fixture, actualizaciones } = crear();

    tick(DIEZ_MINUTOS);
    expect(actualizaciones).not.toHaveBeenCalled();

    visibilidad.and.returnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(actualizaciones).toHaveBeenCalledTimes(1);
    fixture.destroy();
  }));

  it('solo actualiza la línea de la hora en la vista de día', fakeAsync(() => {
    const { fixture, actualizaciones } = crear();
    fixture.componentInstance.viewMode.set('week');

    tick(DIEZ_MINUTOS);

    expect(actualizaciones).not.toHaveBeenCalled();
    fixture.destroy();
  }));

  it('al destruir el componente deja de actualizar y no queda ningún temporizador', fakeAsync(() => {
    const { fixture, actualizaciones } = crear();
    tick(120000);
    expect(actualizaciones).toHaveBeenCalledTimes(2);

    fixture.destroy();
    tick(DIEZ_MINUTOS);

    expect(actualizaciones).toHaveBeenCalledTimes(2);
  }));
});

describe('RosterComponent - calendario solo con turnos por fecha', () => {
  let component: RosterComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RosterComponent, HttpClientTestingModule, RouterTestingModule],
      providers: [ConfirmationService]
    }).compileComponents();
    const fixture = TestBed.createComponent(RosterComponent);
    fixture.detectChanges();
    component = fixture.componentInstance;
  });

  const turno = (id: number, fecha: string | null, diaSemana: string) =>
    ({ id, fecha, diaSemana, horaInicio: '08:00:00', horaFin: '16:00:00', activo: true });

  const diasConTurno = () => component.calendarDays().filter(d => !d.otherMonth && d.shifts.length > 0).map(d => d.day);

  it('dibuja los turnos con fecha solo en su día', () => {
    component.viewMode.set('month');
    component.currentDate.set(new Date(2026, 9, 15));
    component.shifts.set([turno(1, '2026-10-12', 'LUNES'), turno(2, '2026-10-13', 'MARTES')]);

    component.generateCalendar();

    expect(diasConTurno()).toEqual([12, 13]);
  });

  it('la plantilla semanal sin fecha no se repite en los meses siguientes', () => {
    component.viewMode.set('month');
    component.shifts.set([turno(1, '2026-10-12', 'LUNES'), turno(2, null, 'LUNES'), turno(3, null, 'MARTES')]);

    component.currentDate.set(new Date(2026, 10, 15));
    component.generateCalendar();
    expect(diasConTurno()).toEqual([]);

    component.currentDate.set(new Date(2027, 0, 15));
    component.generateCalendar();
    expect(diasConTurno()).toEqual([]);
  });

  it('la vista de semana tampoco pinta la plantilla', () => {
    component.viewMode.set('week');
    component.currentDate.set(new Date(2026, 11, 16));
    component.shifts.set([turno(1, null, 'LUNES'), turno(2, null, 'MIERCOLES'), turno(3, '2026-12-17', 'JUEVES')]);

    component.generateCalendar();

    expect(component.calendarDays().filter(d => d.shifts.length > 0).map(d => d.day)).toEqual([17]);
  });

  it('la vista de día solo muestra turnos de esa fecha', () => {
    component.viewMode.set('day');
    component.currentDate.set(new Date(2026, 11, 14));
    component.shifts.set([turno(1, null, 'LUNES')]);

    component.generateCalendar();

    expect(component.calendarDays()[0].shifts).toEqual([]);
  });
});
