import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthStore } from '../../../store/auth.store';
import { EstadoPlataformaComponent } from './estado-plataforma.component';

describe('EstadoPlataformaComponent', () => {
  function crear(permisos: string[]) {
    TestBed.configureTestingModule({
      imports: [EstadoPlataformaComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthStore, useValue: { hasAccess: (vista: string) => permisos.includes(vista) } }
      ]
    });
    const fixture = TestBed.createComponent(EstadoPlataformaComponent);
    fixture.detectChanges();
    return { fixture, http: TestBed.inject(HttpTestingController), el: fixture.nativeElement as HTMLElement };
  }

  const resumen = (over: object = {}) => ({
    data: {
      health: 'AL_DIA', lastSuccessAt: '2026-12-06T08:00:00Z', rpoObservedMinutes: 125, rpoCompliant: true, ...over
    }
  });

  it('muestra servicio, respaldos y solicitudes cuando tiene los permisos', () => {
    const { fixture, http, el } = crear(['VISTA_RESPALDOS', 'VISTA_SOLICITUDES_CUMPLIMIENTO']);
    http.expectOne(r => r.url.endsWith('/health')).flush({ status: 'UP' });
    http.expectOne(r => r.url.endsWith('/admin/backups/summary')).flush(resumen());
    http.expectOne(r => r.url.endsWith('/platform/compliance/requests/pending-count')).flush({ data: 3 });
    fixture.detectChanges();

    const texto = el.textContent ?? '';
    expect(texto).toContain('Operativo');
    expect(texto).toContain('Al día');
    expect(texto).toContain('Último respaldo exitoso hace 2 h');
    expect(texto).toContain('3');
    expect(el.querySelectorAll('a[href]').length).toBe(2);
  });

  it('se muestra como bloque para que el espaciado del panel le aplique', () => {
    const { fixture } = crear([]);
    expect(getComputedStyle(fixture.nativeElement).display).toBe('block');
  });

  it('no consulta ni muestra lo que no tiene permitido', () => {
    const { fixture, http, el } = crear([]);
    http.expectOne(r => r.url.endsWith('/health')).flush({ status: 'UP' });
    http.expectNone(r => r.url.includes('/admin/backups'));
    http.expectNone(r => r.url.includes('/platform/compliance'));
    fixture.detectChanges();

    expect(el.textContent).not.toContain('Respaldos');
    expect(el.textContent).not.toContain('Solicitudes de cumplimiento');
  });

  it('marca el servicio sin respuesta cuando la verificación falla', () => {
    const { fixture, http, el } = crear([]);
    http.expectOne(r => r.url.endsWith('/health')).flush('error', { status: 503, statusText: 'Unavailable' });
    fixture.detectChanges();

    expect(el.textContent).toContain('Sin respuesta');
  });

  it('avisa cuando el respaldo está fuera del objetivo y cuando el resumen no carga', () => {
    const { fixture, http, el } = crear(['VISTA_RESPALDOS']);
    http.expectOne(r => r.url.endsWith('/health')).flush({ status: 'UP' });
    http.expectOne(r => r.url.endsWith('/admin/backups/summary')).flush(resumen({ health: 'CRITICO', rpoCompliant: false }));
    fixture.detectChanges();
    expect(el.textContent).toContain('Crítico');
    expect(el.textContent).toContain('fuera del objetivo');
  });

  it('indica que no está disponible si el resumen falla', () => {
    const { fixture, http, el } = crear(['VISTA_RESPALDOS']);
    http.expectOne(r => r.url.endsWith('/health')).flush({ status: 'UP' });
    http.expectOne(r => r.url.endsWith('/admin/backups/summary')).flush('x', { status: 500, statusText: 'Error' });
    fixture.detectChanges();
    expect(el.textContent).toContain('No disponible');
  });
});
