import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { Subject, of, throwError } from 'rxjs';
import { ReportePuntoCobroComponent, fechaIso } from './reporte-punto-cobro.component';
import { CajaService } from '../../../../core/services/caja.service';
import { ReportePuntoCobro } from '../../../../models/response/reporte-punto-cobro';

describe('ReportePuntoCobroComponent', () => {
  let fixture: ComponentFixture<ReportePuntoCobroComponent>;
  let component: ReportePuntoCobroComponent;
  let cajaService: CajaService;

  const reporte = (parcial: Partial<ReportePuntoCobro> = {}): ReportePuntoCobro => ({
    cajaId: 1, nombre: 'Caja 1', desde: '2026-12-14', hasta: '2026-12-14',
    totales: { ingresos: 350, egresos: 20, devoluciones: 10, saldo: 320, cobros: 6, ventasDeProductos: 5, cobrosDeCitas: 1, ticketPromedio: 58.33, unidadesVendidas: 17 },
    ingresosPorMetodo: { EFECTIVO: 90, YAPE: 60, PLIN: 0, TARJETA: 200, TRANSFERENCIA: 0 },
    vueltos: { operacionesConVuelto: 2, totalVuelto: 35.5 },
    masVendidos: [{ productoId: 1, nombre: 'Alimento', cantidad: 10, monto: 300 }],
    menosVendidos: [{ productoId: 2, nombre: 'Collar', cantidad: 2, monto: 40 }],
    vendedores: [
      { email: 'luis@x.pe', nombre: 'Luis Rojas', cobros: 2, ingresos: 200 },
      { email: 'ana@x.pe', nombre: 'Ana Pérez', cobros: 4, ingresos: 150 }
    ],
    turnos: [{ sesionId: 11, abiertaPor: 'Luis Rojas', cerradaPor: null, abiertaAt: '2026-12-14T08:00:00', cerradaAt: null, abierta: true,
      montoApertura: 100, ingresos: 200, egresos: 0, devoluciones: 10, efectivoEsperado: null, efectivoContado: null, diferencia: null, cobros: 2 }],
    asignados: [{ usuarioId: 21, nombre: 'Ana Pérez', email: 'ana@x.pe' }],
    ...parcial
  });

  const texto = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  function crear(puntos: { id: number; nombre: string; activa: boolean }[], puntoInicial: number | null = null) {
    spyOn(cajaService, 'misPuntosCobro').and.returnValue(of({ success: true, message: 'ok', data: puntos }));
    fixture.componentRef.setInput('companyId', 7);
    fixture.componentRef.setInput('puntoInicialId', puntoInicial);
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [ReportePuntoCobroComponent, HttpClientTestingModule] });
    fixture = TestBed.createComponent(ReportePuntoCobroComponent);
    component = fixture.componentInstance;
    cajaService = TestBed.inject(CajaService);
  });

  it('avisa cuando no hay puntos asignados y no pide ningún reporte', () => {
    const pedir = spyOn(cajaService, 'reportePuntoCobro');
    crear([]);

    expect(texto()).toContain('No tienes puntos de cobro asignados');
    expect(pedir).not.toHaveBeenCalled();
  });

  it('carga el reporte de hoy del punto indicado al abrir', () => {
    const pedir = spyOn(cajaService, 'reportePuntoCobro').and.returnValue(of({ success: true, message: 'ok', data: reporte() }));
    crear([{ id: 1, nombre: 'Caja 1', activa: true }, { id: 2, nombre: 'Caja 2', activa: true }], 2);

    const hoy = fechaIso(new Date());
    expect(pedir).toHaveBeenCalledOnceWith(2, 7, hoy, hoy);
  });

  it('empieza por el primer punto activo si no se indica ninguno', () => {
    const pedir = spyOn(cajaService, 'reportePuntoCobro').and.returnValue(of({ success: true, message: 'ok', data: reporte() }));
    crear([{ id: 1, nombre: 'Caja vieja', activa: false }, { id: 2, nombre: 'Caja 2', activa: true }]);

    expect(pedir.calls.mostRecent().args[0]).toBe(2);
  });

  it('muestra totales, vueltos, métodos, vendedores, productos y turnos', () => {
    spyOn(cajaService, 'reportePuntoCobro').and.returnValue(of({ success: true, message: 'ok', data: reporte() }));
    crear([{ id: 1, nombre: 'Caja 1', activa: true }]);

    const t = texto();
    expect(t).toContain('S/ 350.00');
    expect(t).toContain('S/ 320.00');
    expect(t).toContain('S/ 35.50');
    expect(t).toContain('2 operaciones');
    expect(t).toContain('Tarjeta');
    expect(t).toContain('S/ 200.00');
    expect(t).not.toContain('Plin');
    expect(t).toContain('Alimento');
    expect(t).toContain('Collar');
    expect(t).toContain('Abierta');
    expect(t).toContain('Ana Pérez');
  });

  it('marca como mayor venta al primer cajero solo si hay varios', () => {
    spyOn(cajaService, 'reportePuntoCobro').and.returnValue(of({ success: true, message: 'ok', data: reporte() }));
    crear([{ id: 1, nombre: 'Caja 1', activa: true }]);
    expect(texto()).toContain('Mayor venta');

    component.reporte.set(reporte({ vendedores: [{ email: null, nombre: 'Luis Rojas', cobros: 1, ingresos: 50 }] }));
    fixture.detectChanges();
    expect(texto()).not.toContain('Mayor venta');
  });

  it('cambiar el periodo pide el reporte con las fechas calculadas', () => {
    const pedir = spyOn(cajaService, 'reportePuntoCobro').and.returnValue(of({ success: true, message: 'ok', data: reporte() }));
    crear([{ id: 1, nombre: 'Caja 1', activa: true }]);
    pedir.calls.reset();

    component.elegirPeriodo('SEMANA');
    const hoy = new Date();
    const inicio = new Date(hoy);
    inicio.setDate(hoy.getDate() - 6);
    expect(pedir).toHaveBeenCalledOnceWith(1, 7, fechaIso(inicio), fechaIso(hoy));

    pedir.calls.reset();
    component.elegirPeriodo('MES');
    expect(pedir.calls.mostRecent().args[2]).toBe(fechaIso(new Date(hoy.getFullYear(), hoy.getMonth(), 1)));
  });

  it('un rango propio no consulta hasta que las fechas son válidas', () => {
    const pedir = spyOn(cajaService, 'reportePuntoCobro').and.returnValue(of({ success: true, message: 'ok', data: reporte() }));
    crear([{ id: 1, nombre: 'Caja 1', activa: true }]);
    pedir.calls.reset();

    component.elegirPeriodo('RANGO');
    expect(pedir).not.toHaveBeenCalled();

    component.cambiarFecha('hasta', '2026-12-01');
    component.cambiarFecha('desde', '2026-12-10');
    expect(pedir).not.toHaveBeenCalled();
    expect(component.rangoValido).toBeFalse();

    component.cambiarFecha('hasta', '2026-12-12');
    expect(pedir).toHaveBeenCalledOnceWith(1, 7, '2026-12-10', '2026-12-12');
  });

  it('cambiar de punto vuelve a consultar con ese punto', () => {
    const pedir = spyOn(cajaService, 'reportePuntoCobro').and.returnValue(of({ success: true, message: 'ok', data: reporte() }));
    crear([{ id: 1, nombre: 'Caja 1', activa: true }, { id: 2, nombre: 'Caja 2', activa: true }]);

    component.elegirPunto('2');

    expect(pedir.calls.mostRecent().args[0]).toBe(2);
  });

  it('muestra el mensaje del servidor si el reporte falla y no deja datos viejos', () => {
    spyOn(cajaService, 'reportePuntoCobro').and.returnValue(throwError(() => ({ error: { message: 'No tienes asignado este punto de cobro' } })));
    crear([{ id: 1, nombre: 'Caja 1', activa: true }]);

    expect(texto()).toContain('No tienes asignado este punto de cobro');
    expect(component.reporte()).toBeNull();
  });

  it('las barras guardan la proporción respecto al mayor monto', () => {
    spyOn(cajaService, 'reportePuntoCobro').and.returnValue(of({ success: true, message: 'ok', data: reporte() }));
    crear([{ id: 1, nombre: 'Caja 1', activa: true }]);

    expect(component.metodos().map(m => m.etiqueta)).toEqual(['Efectivo', 'Yape', 'Tarjeta']);
    expect(component.metodos().find(m => m.etiqueta === 'Tarjeta')!.porcentaje).toBe(100);
    expect(component.metodos().find(m => m.etiqueta === 'Efectivo')!.porcentaje).toBe(45);
    expect(component.vendedores()[0].porcentaje).toBe(100);
    expect(component.vendedores()[1].porcentaje).toBe(75);
  });

  it('mientras recarga mantiene el reporte anterior a la vista, atenuado, sin pantalla de carga', () => {
    const respuesta = new Subject<any>();
    const pedir = spyOn(cajaService, 'reportePuntoCobro').and.returnValue(of({ success: true, message: 'ok', data: reporte() }));
    crear([{ id: 1, nombre: 'Caja 1', activa: true }, { id: 2, nombre: 'Caja 2', activa: true }]);
    pedir.and.returnValue(respuesta);

    component.elegirPunto('2');
    fixture.detectChanges();

    expect(component.cargando()).toBeTrue();
    expect(texto()).toContain('S/ 350.00');
    expect(texto()).toContain('Actualizando');
    expect(texto()).not.toContain('Cargando');
    expect((fixture.nativeElement as HTMLElement).querySelector('[aria-busy="true"]')).not.toBeNull();

    respuesta.next({ success: true, message: 'ok', data: reporte({ nombre: 'Caja 2' }) });
    respuesta.complete();
    fixture.detectChanges();
    expect(texto()).not.toContain('Actualizando');
    expect((fixture.nativeElement as HTMLElement).querySelector('[aria-busy="true"]')).toBeNull();
  });

  it('el botón Volver a caja emite el cierre', () => {
    spyOn(cajaService, 'reportePuntoCobro').and.returnValue(of({ success: true, message: 'ok', data: reporte() }));
    crear([{ id: 1, nombre: 'Caja 1', activa: true }]);
    let cerrado = false;
    component.cerrar.subscribe(() => (cerrado = true));

    Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find(b => b.textContent?.includes('Volver a caja'))!.click();

    expect(cerrado).toBeTrue();
  });
});
