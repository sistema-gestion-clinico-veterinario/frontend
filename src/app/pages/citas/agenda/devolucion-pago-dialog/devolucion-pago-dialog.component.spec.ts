import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { of, throwError } from 'rxjs';
import { DevolucionPagoDialogComponent } from './devolucion-pago-dialog.component';
import { CajaService } from '../../../../core/services/caja.service';
import { DevolucionPendienteResponse } from '../../../../models/response/movimiento-caja-response';

describe('DevolucionPagoDialogComponent', () => {
  let fixture: ComponentFixture<DevolucionPagoDialogComponent>;
  let component: DevolucionPagoDialogComponent;
  let cajaService: CajaService;

  const pendiente = (porMetodo: DevolucionPendienteResponse['porMetodo']): DevolucionPendienteResponse =>
    ({ citaId: 10, total: porMetodo.reduce((suma, fila) => suma + fila.monto, 0), porMetodo });

  function crear(respuesta: DevolucionPendienteResponse) {
    spyOn(cajaService, 'devolucionPendiente').and.returnValue(of({ success: true, message: 'ok', data: respuesta }));
    fixture = TestBed.createComponent(DevolucionPagoDialogComponent);
    fixture.componentRef.setInput('cita', { id: 10, mascotaNombre: 'Firulais' });
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [DevolucionPagoDialogComponent, HttpClientTestingModule] });
    cajaService = TestBed.inject(CajaService);
  });

  it('solo en efectivo se puede registrar sin referencia', () => {
    crear(pendiente([{ metodoPago: 'EFECTIVO', monto: 40, exigeReferencia: false }]));
    const registrar = spyOn(cajaService, 'registrarDevolucion').and.returnValue(of({ success: true, message: 'ok', data: [] }));
    const total: number[] = [];
    component.registrada.subscribe(valor => total.push(valor));

    expect(component.puedeRegistrar()).toBeTrue();
    component.registrar();

    expect(registrar).toHaveBeenCalledWith(10, {});
    expect(total).toEqual([40]);
  });

  it('un método digital no se puede devolver sin el número de operación', () => {
    crear(pendiente([
      { metodoPago: 'EFECTIVO', monto: 50, exigeReferencia: false },
      { metodoPago: 'YAPE', monto: 30, exigeReferencia: true }
    ]));
    const registrar = spyOn(cajaService, 'registrarDevolucion').and.returnValue(of({ success: true, message: 'ok', data: [] }));

    expect(component.puedeRegistrar()).toBeFalse();
    component.registrar();
    expect(registrar).not.toHaveBeenCalled();

    component.cambiarReferencia(component.pendiente()!.porMetodo[1], '12');
    expect(component.puedeRegistrar()).toBeFalse();

    component.cambiarReferencia(component.pendiente()!.porMetodo[1], ' OP-998877 ');
    expect(component.puedeRegistrar()).toBeTrue();
    component.registrar();
    expect(registrar).toHaveBeenCalledWith(10, { YAPE: 'OP-998877' });
  });

  it('muestra el motivo si el servidor rechaza la devolución y no se cierra', () => {
    crear(pendiente([{ metodoPago: 'TARJETA', monto: 30, exigeReferencia: true }]));
    spyOn(cajaService, 'registrarDevolucion').and.returnValue(
      throwError(() => ({ error: { message: 'Debe abrir la caja antes de registrar movimientos' } })));
    const cerrado = jasmine.createSpy('registrada');
    component.registrada.subscribe(cerrado);
    component.cambiarReferencia(component.pendiente()!.porMetodo[0], 'A1B2C3');

    component.registrar();

    expect(component.error()).toBe('Debe abrir la caja antes de registrar movimientos');
    expect(component.enviando()).toBeFalse();
    expect(cerrado).not.toHaveBeenCalled();
  });

  it('indica cómo devolver cada método', () => {
    crear(pendiente([{ metodoPago: 'PLIN', monto: 20, exigeReferencia: true }]));
    const texto = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(texto).toContain('Plin');
    expect(texto).toContain('Devuélvelo desde la app');
    expect(texto).toContain('N.º de operación de la devolución');
  });
});
