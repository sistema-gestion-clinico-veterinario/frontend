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
    expect(texto()).toContain('Cajeros de «Caja 1»');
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

  it('guarda la selección, avisa y cierra', () => {
    const guardar = spyOn(cajaService, 'asignarCajeros').and.returnValue(of({ success: true, message: 'ok', data: { asignados: [], disponibles: [] } }));
    let cerrado = false;
    component.cerrar.subscribe(() => (cerrado = true));
    component.asignar(22);
    component.quitar(21);

    component.guardar();

    expect(guardar).toHaveBeenCalledOnceWith(3, 7, [22]);
    expect(aviso).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'success' }));
    expect(cerrado).toBeTrue();
  });

  it('muestra el error del servidor y no cierra si falla al guardar', () => {
    spyOn(cajaService, 'asignarCajeros').and.returnValue(throwError(() => ({ error: { message: 'Solo se puede asignar personal activo de esta sede' } })));
    let cerrado = false;
    component.cerrar.subscribe(() => (cerrado = true));
    component.asignar(22);

    component.guardar();
    fixture.detectChanges();

    expect(texto()).toContain('Solo se puede asignar personal activo de esta sede');
    expect(cerrado).toBeFalse();
    expect(component.guardando()).toBeFalse();
  });
});
