import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HistorialPagosComponent } from './historial-pagos.component';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';

describe('HistorialPagosComponent', () => {
  let component: HistorialPagosComponent;
  let fixture: ComponentFixture<HistorialPagosComponent>;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HistorialPagosComponent, HttpClientTestingModule],
    })
    .overrideComponent(HistorialPagosComponent, { set: { template: '' } })
    .compileComponents();

    fixture = TestBed.createComponent(HistorialPagosComponent);
    component = fixture.componentInstance;
    httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    httpMock.expectOne((request) => request.url.endsWith('/payments/history')).flush({
      success: true,
      message: 'ok',
      data: { content: [], totalElements: 0 }
    });
  });

  afterEach(() => httpMock.verify());

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('vuelve a la primera página y solicita los filtros al backend', () => {
    component.currentPage.set(3);
    component.onEstadoChange('PAID');

    const estadoRequest = httpMock.expectOne((request) =>
      request.url.endsWith('/payments/history') && request.params.get('estado') === 'PAID'
    );
    expect(estadoRequest.request.params.get('page')).toBe('0');
    estadoRequest.flush({ success: true, message: 'ok', data: { content: [], totalElements: 0 } });

    component.onMetodoChange('YAPE');
    const metodoRequest = httpMock.expectOne((request) =>
      request.url.endsWith('/payments/history')
      && request.params.get('estado') === 'PAID'
      && request.params.get('metodoPago') === 'YAPE'
    );
    metodoRequest.flush({ success: true, message: 'ok', data: { content: [], totalElements: 0 } });
  });

  it('marca como pendiente solo el pago cuyo comprobante no se generó', () => {
    expect(component.comprobantePendiente({ receiptStatus: 'PENDING' } as any)).toBeTrue();
    expect(component.comprobantePendiente({ receiptStatus: 'GENERATED' } as any)).toBeFalse();
    expect(component.comprobantePendiente({ receiptStatus: null } as any)).toBeFalse();
  });

  it('muestra la referencia solo cuando el pago la tiene', () => {
    expect(component.referenciaDelPago({ metodoPago: 'YAPE', referenciaOperacion: '12345678' } as any)).toBe('Op. 12345678');
    expect(component.referenciaDelPago({ metodoPago: 'TARJETA', referenciaOperacion: 'A1B2C3', ultimosDigitos: '4242' } as any))
      .toBe('Aut. A1B2C3 · ****4242');
    expect(component.referenciaDelPago({ metodoPago: 'EFECTIVO', referenciaOperacion: null } as any)).toBeNull();
  });

  it('abrir el comprobante no abre además el panel de la fila y al cerrarlo recarga la lista', () => {
    const evento = jasmine.createSpyObj<Event>('Event', ['stopPropagation']);

    component.abrirComprobante({ id: 91 } as any, evento);
    expect(evento.stopPropagation).toHaveBeenCalled();
    expect(component.comprobantePagoId()).toBe(91);

    component.cerrarComprobante();
    expect(component.comprobantePagoId()).toBeNull();
    httpMock.expectOne((request) => request.url.endsWith('/payments/history')).flush({
      success: true, message: 'ok', data: { content: [], totalElements: 0 }
    });
  });
});
