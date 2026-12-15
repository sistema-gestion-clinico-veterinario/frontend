import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MyScheduleComponent } from './my-schedule.component';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { MessageService } from 'primeng/api';

describe('MyScheduleComponent', () => {
  let component: MyScheduleComponent;
  let fixture: ComponentFixture<MyScheduleComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MyScheduleComponent, HttpClientTestingModule],
      providers: [MessageService]
    })
    .compileComponents();

    fixture = TestBed.createComponent(MyScheduleComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});

describe('MyScheduleComponent - calendario solo con turnos por fecha', () => {
  let component: MyScheduleComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MyScheduleComponent, HttpClientTestingModule],
      providers: [MessageService]
    }).compileComponents();
    component = TestBed.createComponent(MyScheduleComponent).componentInstance;
  });

  const turno = (id: number, fecha: string | null, diaSemana: string) =>
    ({ id, fecha, diaSemana, horaInicio: '08:00:00', horaFin: '16:00:00', activo: true } as any);

  it('un turno con fecha aparece solo en su día', () => {
    component.currentDate = new Date(2026, 9, 15);
    component.horarios = [turno(1, '2026-10-12', 'LUNES')];

    component.generateCalendar();

    const conTurno = component.calendarDays.filter(d => !d.otherMonth && d.shifts.length > 0).map(d => d.day);
    expect(conTurno).toEqual([12]);
  });

  it('la plantilla semanal sin fecha no se repite en ningún mes', () => {
    component.horarios = [turno(1, null, 'LUNES'), turno(2, null, 'VIERNES')];

    for (const mes of [9, 10, 11, 0]) {
      component.currentDate = new Date(mes === 0 ? 2027 : 2026, mes, 15);
      component.generateCalendar();
      expect(component.calendarDays.every(d => d.shifts.length === 0)).toBeTrue();
    }
  });
});
