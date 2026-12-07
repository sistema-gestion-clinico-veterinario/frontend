import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { HistorialVentasComponent } from './historial-ventas.component';

describe('HistorialVentasComponent', () => {
  let fixture: ComponentFixture<HistorialVentasComponent>;
  let component: HistorialVentasComponent;
  let http: HttpTestingController;
  const texto = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const pagina = (content: unknown[]) => ({ success: true, message: 'ok', data: { content, totalElements: content.length } });

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [HistorialVentasComponent, HttpClientTestingModule] }).compileComponents();
    fixture = TestBed.createComponent(HistorialVentasComponent);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('lista las ventas de productos con su número, cliente y total', () => {
    http.expectOne(r => r.url.endsWith('/ventas-libres')).flush(pagina([
      { id: 12, numeroVenta: 'VL-20261206-ABC123', clienteNombre: 'Ana Pérez', total: 25, metodoPago: 'YAPE', fecha: '2026-12-06T10:00:00' }
    ]));
    fixture.detectChanges();

    expect(texto()).toContain('VL-20261206-ABC123');
    expect(texto()).toContain('Ana Pérez');
    expect(texto()).toContain('S/ 25.00');
  });

  it('sin ventas muestra el estado vacío', () => {
    http.expectOne(r => r.url.endsWith('/ventas-libres')).flush(pagina([]));
    fixture.detectChanges();

    expect(texto()).toContain('Sin ventas de productos registradas.');
  });

  it('al filtrar por fechas vuelve a la primera página y envía el rango', () => {
    http.expectOne(r => r.url.endsWith('/ventas-libres')).flush(pagina([]));
    component.currentPage.set(2);
    component.filtroDesde = '2026-12-01';
    component.filtroHasta = '2026-12-06';

    component.filtrar();

    const r = http.expectOne(req => req.url.endsWith('/ventas-libres'));
    expect(r.request.params.get('page')).toBe('0');
    expect(r.request.params.get('desde')).toBe('2026-12-01');
    expect(r.request.params.get('hasta')).toBe('2026-12-06');
    r.flush(pagina([]));
  });

  it('un rango de fechas invertido no consulta al backend', () => {
    http.expectOne(r => r.url.endsWith('/ventas-libres')).flush(pagina([]));
    component.filtroDesde = '2026-12-06';
    component.filtroHasta = '2026-12-01';

    component.filtrar();

    http.expectNone(r => r.url.endsWith('/ventas-libres'));
    expect(component.error()).toContain('fecha final');
  });

  it('muestra el mensaje del backend si falla la carga', () => {
    http.expectOne(r => r.url.endsWith('/ventas-libres')).flush({ message: 'Sin permiso' }, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();

    expect(texto()).toContain('Sin permiso');
  });
});
