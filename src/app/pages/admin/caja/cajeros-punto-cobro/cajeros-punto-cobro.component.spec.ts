import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { CajerosPuntoCobroComponent } from './cajeros-punto-cobro.component';
import { CajaService } from '../../../../core/services/caja.service';

describe('CajerosPuntoCobroComponent', () => {
  let fixture: ComponentFixture<CajerosPuntoCobroComponent>;
  let component: CajerosPuntoCobroComponent;
  let cajaService: CajaService;
  let aviso: jasmine.Spy;

  const ana = { usuarioId: 21, nombre: 'Ana Pérez', email: 'ana@x.pe' };
  const luis = { usuarioId: 22, nombre: 'Luis Rojas', email: 'luis@x.pe' };
  const rosa = { usuarioId: 24, nombre: 'Rosa Díaz', email: null };
  const texto = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [CajerosPuntoCobroComponent, HttpClientTestingModule], providers: [MessageService] });
    fixture = TestBed.createComponent(CajerosPuntoCobroComponent);
    component = fixture.componentInstance;
    cajaService = TestBed.inject(CajaService);
    aviso = spyOn(TestBed.inject(MessageService), 'add');
    spyOn(cajaService, 'cajerosDelPunto').and.returnValue(of({ success: true, message: 'ok', data: { asignados: [ana], disponibles: [luis, rosa] } }));
    fixture.componentRef.setInput('companyId', 7);
    fixture.componentRef.setInput('punto', { id: 3, nombre: 'Caja 1' });
    fixture.detectChanges();
  });

  it('separa a los asignados del resto del personal', () => {
    expect(component.asignados().map(c => c.usuarioId)).toEqual([21]);
    expect(component.disponibles().map(c => c.usuarioId)).toEqual([22, 24]);
    expect(texto()).toContain('1 cajero asignado');
  });

  it('asignar y quitar mueven a la persona entre las listas', () => {
    component.asignar(22);
    expect(component.asignados().map(c => c.usuarioId)).toEqual([21, 22]);
    expect(component.disponibles().map(c => c.usuarioId)).toEqual([24]);

    component.quitar(21);
    expect(component.asignados().map(c => c.usuarioId)).toEqual([22]);
  });

  it('no duplica a quien ya está asignado', () => {
    component.asignar(21);
    expect(component.seleccion()).toEqual([21]);
  });

  it('busca sin distinguir mayúsculas ni tildes', () => {
    component.busqueda.set('DIAZ');
    expect(component.disponibles().map(c => c.usuarioId)).toEqual([24]);
  });

  it('solo permite guardar cuando hay cambios', () => {
    const guardar = spyOn(cajaService, 'asignarCajeros');
    component.guardar();
    expect(guardar).not.toHaveBeenCalled();
    expect(component.hayCambios()).toBeFalse();

    component.asignar(22);
    expect(component.hayCambios()).toBeTrue();
    component.quitar(22);
    expect(component.hayCambios()).toBeFalse();
  });

  it('alternar con la casilla asigna y quita a la persona', () => {
    const casilla = (nombre: string) => Array.from(fixture.nativeElement.querySelectorAll('li') as NodeListOf<HTMLElement>)
      .find(li => li.textContent?.includes(nombre))!.querySelector('input') as HTMLInputElement;

    expect(casilla('Ana Pérez').checked).toBeTrue();
    expect(casilla('Luis Rojas').checked).toBeFalse();

    casilla('Luis Rojas').click();
    expect(component.seleccion()).toEqual([21, 22]);
    casilla('Ana Pérez').click();
    expect(component.seleccion()).toEqual([22]);
  });

  it('lista a todo el personal, también al ya asignado, y la búsqueda filtra', () => {
    expect(component.visibles().map(c => c.usuarioId)).toEqual([21, 22, 24]);
    component.busqueda.set('diaz');
    expect(component.visibles().map(c => c.usuarioId)).toEqual([24]);
  });

  it('los botones de guardar y descartar aparecen solo con cambios', () => {
    const botones = () => Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).map(b => b.textContent?.trim());
    expect(botones()).toEqual([]);

    component.asignar(22);
    fixture.detectChanges();
    expect(botones()).toEqual(['Descartar', 'Guardar cajeros']);

    component.descartar();
    fixture.detectChanges();
    expect(component.seleccion()).toEqual([21]);
    expect(botones()).toEqual([]);
  });

  it('guarda la selección, avisa y deja lo guardado como nuevo punto de partida', () => {
    const guardar = spyOn(cajaService, 'asignarCajeros').and.returnValue(of({ success: true, message: 'ok', data: { asignados: [], disponibles: [] } }));
    component.asignar(22);
    component.quitar(21);

    component.guardar();

    expect(guardar).toHaveBeenCalledOnceWith(3, 7, [22]);
    expect(aviso).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'success' }));
    expect(component.hayCambios()).toBeFalse();
    expect(component.guardando()).toBeFalse();
  });

  it('muestra el error del servidor y no cierra si falla al guardar', () => {
    spyOn(cajaService, 'asignarCajeros').and.returnValue(throwError(() => ({ error: { message: 'Solo se puede asignar personal activo de esta sede' } })));
    component.asignar(22);

    component.guardar();
    fixture.detectChanges();

    expect(texto()).toContain('Solo se puede asignar personal activo de esta sede');
    expect(component.hayCambios()).toBeTrue();
    expect(component.guardando()).toBeFalse();
  });

  describe('horarios', () => {
    const conHorario = { usuarioId: 30, nombre: 'Carla Mejía', email: 'c@x.pe', horario: 'Lun–Vie 08:00–13:00', sinHorario: false };
    const sinHorario = { usuarioId: 31, nombre: 'Pablo Ríos', email: 'p@x.pe', horario: null, sinHorario: true };

    function recrear(asignados: any[], disponibles: any[]) {
      (cajaService.cajerosDelPunto as jasmine.Spy).and.returnValue(of({ success: true, message: 'ok', data: { asignados, disponibles } }));
      fixture = TestBed.createComponent(CajerosPuntoCobroComponent);
      component = fixture.componentInstance;
      fixture.componentRef.setInput('companyId', 7);
      fixture.componentRef.setInput('punto', { id: 3, nombre: 'Caja 1' });
      fixture.detectChanges();
    }

    it('muestra el horario de cada persona', () => {
      recrear([], [conHorario]);

      expect(texto()).toContain('Horario: Lun–Vie 08:00–13:00');
    });

    it('marca a quien no tiene horario y explica que no podrá abrir la caja', () => {
      recrear([], [sinHorario]);

      expect(texto()).toContain('Sin horario registrado: no podrá abrir la caja');
    });

    it('avisa cuando un cajero asignado no tiene horario', () => {
      recrear([sinHorario, conHorario], []);

      expect(component.sinHorarioAsignados().map(c => c.usuarioId)).toEqual([31]);
      expect(texto()).toContain('Pablo Ríos no tiene horario registrado');
      expect(texto()).toContain('Regístralo en Personal');
    });

    it('no avisa cuando quien no tiene horario no está asignado', () => {
      recrear([conHorario], [sinHorario]);

      expect(component.sinHorarioAsignados()).toEqual([]);
      expect(texto()).not.toContain('no tiene horario registrado');
    });

    it('resume varios cajeros sin horario en un solo aviso', () => {
      recrear([sinHorario, { ...sinHorario, usuarioId: 32, nombre: 'Marta Soto' }], []);

      expect(texto()).toContain('2 cajeros no tienen horario registrado');
    });

    it('deja primero a los asignados y mantiene el orden aunque se marquen casillas', () => {
      recrear([conHorario], [sinHorario, ana]);

      expect(component.visibles().map(c => c.usuarioId)).toEqual([30, 31, 21]);
      component.alternar(21);
      expect(component.visibles().map(c => c.usuarioId)).toEqual([30, 31, 21]);
    });
  });
});
