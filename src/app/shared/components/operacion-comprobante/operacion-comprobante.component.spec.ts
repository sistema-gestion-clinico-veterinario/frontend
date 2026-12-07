import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { ComponentRef } from '@angular/core';
import { OperacionComprobanteComponent } from './operacion-comprobante.component';
import { NotaVentaPdfService } from '../../../core/services/nota-venta-pdf.service';
import { EncabezadoEmpresaPdfService } from '../../../core/services/encabezado-empresa-pdf.service';
import { ComprobanteOperacionResponse } from '../../../models/response/comprobante-operacion-response';

const preview = { url: 'blob:test', nombreArchivo: 'NV.pdf', referencia: 'NV-00000091' };

const respuestaCita = (receiptStatus: 'PENDING' | 'GENERATED' = 'GENERATED'): ComprobanteOperacionResponse => ({
  tipo: 'CITA',
  pago: {
    id: 91, citaId: 30, numeroCita: 'CIT-30', metodoPago: 'EFECTIVO', monto: 50, montoRecibido: 60, cambio: 10,
    fechaPago: '2026-12-06T10:00:00', estado: 'PAID', receiptStatus
  },
  cuenta: {
    citaId: 30, numeroCita: 'CIT-30', mascotaNombre: 'Firulais', especie: 'PERRO', apoderadoNombre: 'Ana Pérez',
    servicioNombre: 'Consulta', fechaAtencion: '2026-12-06T09:00:00', estadoCita: 'COMPLETADA', companyId: 7, total: 80,
    montoPagado: 50, saldoPendiente: 30, estadoPago: 'PAGO_PARCIAL',
    detalles: [{ id: 1, tipo: 'SERVICIO', descripcion: 'Consulta general', cantidad: 1, precioUnitario: 80, subtotal: 80, esServicioBase: true }]
  }
});

describe('OperacionComprobanteComponent', () => {
  let fixture: ComponentFixture<OperacionComprobanteComponent>;
  let ref: ComponentRef<OperacionComprobanteComponent>;
  let component: OperacionComprobanteComponent;
  let http: HttpTestingController;
  let notaVenta: jasmine.SpyObj<NotaVentaPdfService>;

  const crear = (entradas: Record<string, unknown>) => {
    fixture = TestBed.createComponent(OperacionComprobanteComponent);
    ref = fixture.componentRef;
    component = fixture.componentInstance;
    Object.entries(entradas).forEach(([nombre, valor]) => ref.setInput(nombre, valor));
    fixture.detectChanges();
  };
  const texto = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  beforeEach(async () => {
    notaVenta = jasmine.createSpyObj<NotaVentaPdfService>('NotaVentaPdfService', ['mostrar', 'mostrarVentaLibre', 'liberar', 'descargar']);
    notaVenta.mostrar.and.resolveTo(preview);
    notaVenta.mostrarVentaLibre.and.resolveTo(preview);
    await TestBed.configureTestingModule({
      imports: [OperacionComprobanteComponent, HttpClientTestingModule],
      providers: [
        { provide: NotaVentaPdfService, useValue: notaVenta },
        { provide: EncabezadoEmpresaPdfService, useValue: { obtener: () => Promise.resolve({ empresa: null, logoDataUrl: null }) } }
      ]
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('desde un movimiento de caja pide el comprobante del movimiento y muestra el detalle de la cita', () => {
    crear({ movimientoId: 5, companyId: 7 });
    http.expectOne(r => r.url.endsWith('/caja/movimientos/5/comprobante')).flush({ success: true, message: 'ok', data: respuestaCita() });
    fixture.detectChanges();

    expect(texto()).toContain('Consulta general');
    expect(texto()).toContain('Ana Pérez');
    expect(texto()).toContain('S/ 30.00');
    expect(texto()).toContain('Ver comprobante');
  });

  it('desde un pago pide el comprobante del pago', () => {
    crear({ pagoId: 91, companyId: 7 });
    http.expectOne(r => r.url.endsWith('/payments/91/comprobante')).flush({ success: true, message: 'ok', data: respuestaCita() });
    expect(component.esCita()).toBeTrue();
  });

  it('desde una venta de productos muestra sus items y el total', () => {
    crear({ ventaId: 12, companyId: 7 });
    http.expectOne(r => r.url.endsWith('/ventas-libres/12') || r.url.includes('/12')).flush({
      success: true, message: 'ok',
      data: {
        id: 12, numeroVenta: 'VL-20261206-ABC123', clienteNombre: null, total: 25, metodoPago: 'YAPE', fecha: '2026-12-06T10:00:00',
        items: [{ productoId: 1, productoNombre: 'Shampoo', cantidad: 2, precioUnitario: 12.5, subtotal: 25 }]
      }
    });
    fixture.detectChanges();

    expect(component.esCita()).toBeFalse();
    expect(texto()).toContain('Shampoo');
    expect(texto()).toContain('Cliente de mostrador');
    expect(texto()).toContain('Yape');
  });

  it('si el backend rechaza la consulta muestra el mensaje y no ofrece el comprobante', () => {
    crear({ movimientoId: 5, companyId: 7 });
    http.expectOne(r => r.url.endsWith('/caja/movimientos/5/comprobante'))
      .flush({ message: 'No se encontró el detalle de esta operación.' }, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();

    expect(texto()).toContain('No se encontró el detalle');
    expect(texto()).not.toContain('Ver comprobante');
  });

  it('un comprobante pendiente se ofrece como regenerar y al generarlo se informa al backend', async () => {
    crear({ pagoId: 91, companyId: 7 });
    http.expectOne(r => r.url.endsWith('/payments/91/comprobante')).flush({ success: true, message: 'ok', data: respuestaCita('PENDING') });
    fixture.detectChanges();
    expect(texto()).toContain('Regenerar comprobante');

    await component.verComprobante();
    const informe = http.expectOne(r => r.url.endsWith('/payments/91/receipt-result'));
    expect(informe.request.body.generated).toBeTrue();
    informe.flush({ success: true, message: 'ok', data: {} });

    expect(component.preview()?.referencia).toBe('NV-00000091');
    expect(component.comprobantePendiente()).toBeFalse();
  });

  it('reimprimir un comprobante ya generado no vuelve a informar al backend', async () => {
    crear({ pagoId: 91, companyId: 7 });
    http.expectOne(r => r.url.endsWith('/payments/91/comprobante')).flush({ success: true, message: 'ok', data: respuestaCita('GENERATED') });

    await component.verComprobante();

    expect(notaVenta.mostrar).toHaveBeenCalled();
    http.expectNone(r => r.url.endsWith('/receipt-result'));
  });

  it('si no se puede generar el PDF de un pago pendiente lo reporta como fallido y avisa', async () => {
    notaVenta.mostrar.and.rejectWith(new Error('jsPDF falló'));
    crear({ pagoId: 91, companyId: 7 });
    http.expectOne(r => r.url.endsWith('/payments/91/comprobante')).flush({ success: true, message: 'ok', data: respuestaCita('PENDING') });

    await component.verComprobante();

    const informe = http.expectOne(r => r.url.endsWith('/payments/91/receipt-result'));
    expect(informe.request.body).toEqual({ generated: false, error: 'jsPDF falló' });
    informe.flush({ success: true, message: 'ok', data: {} });
    expect(component.errorComprobante()).toContain('No se pudo generar el comprobante');
    expect(component.preview()).toBeNull();
  });

  it('cerrar emite el evento y libera el PDF al destruir el componente', () => {
    crear({ ventaId: 12, companyId: 7 });
    http.expectOne(r => r.url.includes('/12')).flush({ success: true, message: 'ok', data: { id: 12, numeroVenta: 'VL-1', items: [], total: 0, metodoPago: 'EFECTIVO', fecha: '2026-12-06T10:00:00' } });
    const cerrado = jasmine.createSpy('cerrado');
    component.cerrado.subscribe(cerrado);

    component.cerrar();
    fixture.destroy();

    expect(cerrado).toHaveBeenCalled();
    expect(notaVenta.liberar).toHaveBeenCalled();
  });
});
