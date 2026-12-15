import { CommonModule } from '@angular/common';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { HorarioEmpleadoResponse } from '../../../models/response/horario-empleado-response';
import { AgendaComponent } from './agenda.component';

const enDias = (dias: number): string => {
  const fecha = new Date();
  fecha.setDate(fecha.getDate() + dias);
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
};

const horario = (id: number, diaSemana: string, horaInicio: string, horaFin: string, activo = true, fecha: string | null = null): HorarioEmpleadoResponse =>
  ({ id, diaSemana, horaInicio, horaFin, fecha: fecha as string, activo });

describe('AgendaComponent — horario del veterinario elegido', () => {
  let component: AgendaComponent;
  let fixture: ComponentFixture<AgendaComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AgendaComponent, HttpClientTestingModule],
      providers: [
        { provide: Router, useValue: jasmine.createSpyObj('Router', ['navigate', 'navigateByUrl']) },
        { provide: MessageService, useValue: { add: jasmine.createSpy('add') } },
        { provide: ConfirmationService, useValue: { confirm: jasmine.createSpy('confirm') } }
      ]
    })
      .overrideComponent(AgendaComponent, { set: { template: '', imports: [CommonModule, ReactiveFormsModule] } })
      .compileComponents();

    fixture = TestBed.createComponent(AgendaComponent);
    component = fixture.componentInstance;
  });

  it('los horarios activos excluyen los marcados como inactivos', () => {
    component.horariosVeterinario.set([
      horario(1, 'LUNES', '08:00:00', '12:00:00', true, enDias(1)),
      horario(2, 'MARTES', '08:00:00', '12:00:00', false, enDias(2)),
      horario(3, 'MIERCOLES', '08:00:00', '12:00:00', true, enDias(3))
    ]);

    expect(component.horariosActivos().map(h => h.id)).toEqual([1, 3]);
  });

  it('el resumen agrupa por día y hora y conserva el orden de la semana', () => {
    component.horariosVeterinario.set([
      horario(1, 'MARTES', '09:00:00', '13:00:00', true, enDias(1)),
      horario(2, 'LUNES', '14:00:00', '18:00:00', true, enDias(2)),
      horario(3, 'LUNES', '08:00:00', '12:00:00', true, enDias(3))
    ]);

    const resumen = component.horariosResumen();

    expect(resumen.map(h => h.diaSemana + ' ' + h.horaInicio + '-' + h.horaFin)).toEqual([
      'LUNES 08:00-12:00', 'LUNES 14:00-18:00', 'MARTES 09:00-13:00'
    ]);
  });

  it('las lecturas repetidas devuelven la misma lista, de modo que la plantilla no recrea las filas', () => {
    component.horariosVeterinario.set([horario(1, 'LUNES', '08:00:00', '12:00:00', true, enDias(1))]);

    expect(component.horariosResumen()).toBe(component.horariosResumen());
    expect(component.horariosActivos()).toBe(component.horariosActivos());
  });

  it('al cambiar de veterinario, el resumen se actualiza', () => {
    component.horariosVeterinario.set([horario(1, 'LUNES', '08:00:00', '12:00:00', true, enDias(1))]);
    expect(component.horariosResumen().length).toBe(1);

    component.horariosVeterinario.set([horario(2, 'VIERNES', '10:00:00', '14:00:00', true, enDias(1)), horario(3, 'SABADO', '10:00:00', '14:00:00', true, enDias(2))]);

    expect(component.horariosResumen().map(h => h.diaSemana)).toEqual(['VIERNES', 'SABADO']);
  });

  it('sin horarios, el resumen está vacío', () => {
    component.horariosVeterinario.set([]);

    expect(component.horariosActivos()).toEqual([]);
    expect(component.horariosResumen()).toEqual([]);
  });

  it('la plantilla semanal sin fecha no cuenta como turno', () => {
    component.horariosVeterinario.set([
      horario(1, 'LUNES', '08:00:00', '16:00:00'),
      horario(2, 'MARTES', '08:00:00', '16:00:00', true, enDias(1))
    ]);

    expect(component.horariosActivos().map(h => h.id)).toEqual([2]);
    expect(component.horariosResumen().map(h => h.diaSemana)).toEqual(['MARTES']);
  });

  it('los turnos de fechas pasadas no aparecen, pero los de hoy sí', () => {
    component.horariosVeterinario.set([
      horario(1, 'LUNES', '08:00:00', '16:00:00', true, enDias(-30)),
      horario(2, 'LUNES', '08:00:00', '16:00:00', true, enDias(-1)),
      horario(3, 'MARTES', '08:00:00', '16:00:00', true, enDias(0)),
      horario(4, 'MIERCOLES', '08:00:00', '16:00:00', true, enDias(10))
    ]);

    expect(component.horariosActivos().map(h => h.id)).toEqual([3, 4]);
  });

  it('un empleado con solo turnos vencidos queda sin horarios en el panel', () => {
    component.horariosVeterinario.set([horario(1, 'LUNES', '08:00:00', '16:00:00', true, enDias(-20))]);

    expect(component.horariosResumen()).toEqual([]);
  });

  describe('validación de hora de la cita', () => {
    const cita = (dias: number, hora: number, minuto = 0): Date => {
      const fecha = new Date();
      fecha.setDate(fecha.getDate() + dias);
      fecha.setHours(hora, minuto, 0, 0);
      return fecha;
    };

    it('acepta una hora dentro del turno de esa fecha', () => {
      component.horariosVeterinario.set([horario(1, 'LUNES', '08:00:00', '16:00:00', true, enDias(5))]);

      expect(component.isTimeInHorario(cita(5, 10))).toBeTrue();
    });

    it('rechaza una fecha sin turno aunque otro día de la misma semana tenga horario', () => {
      component.horariosVeterinario.set([horario(1, 'LUNES', '08:00:00', '16:00:00', true, enDias(5))]);

      expect(component.isTimeInHorario(cita(12, 10))).toBeFalse();
    });

    it('rechaza una hora fuera del turno de esa fecha', () => {
      component.horariosVeterinario.set([horario(1, 'LUNES', '08:00:00', '16:00:00', true, enDias(5))]);

      expect(component.isTimeInHorario(cita(5, 17))).toBeFalse();
      expect(component.isTimeInHorario(cita(5, 7, 30))).toBeFalse();
    });

    it('no usa la plantilla semanal sin fecha', () => {
      component.horariosVeterinario.set([horario(1, 'LUNES', '08:00:00', '16:00:00')]);

      expect(component.isTimeInHorario(cita(5, 10))).toBeFalse();
    });

    it('con varios turnos el mismo día basta estar en uno', () => {
      component.horariosVeterinario.set([
        horario(1, 'LUNES', '08:00:00', '12:00:00', true, enDias(5)),
        horario(2, 'LUNES', '14:00:00', '18:00:00', true, enDias(5))
      ]);

      expect(component.isTimeInHorario(cita(5, 15))).toBeTrue();
      expect(component.isTimeInHorario(cita(5, 13))).toBeFalse();
    });

    it('ignora los turnos inactivos', () => {
      component.horariosVeterinario.set([horario(1, 'LUNES', '08:00:00', '16:00:00', false, enDias(5))]);

      expect(component.isTimeInHorario(cita(5, 10))).toBeFalse();
    });
  });
});
