import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { DescargasMasivasComponent } from './descargas-masivas.component';
import { DescargasMasivasService } from '../../../../core/services/descargas-masivas.service';
import { AlertaDescargaMasiva, ResumenAlertasDescarga } from '../../../../models/privacy/descargas-masivas.model';

describe('DescargasMasivasComponent', () => {
  let fixture: ComponentFixture<DescargasMasivasComponent>;
  let component: DescargasMasivasComponent;
  let servicio: jasmine.SpyObj<DescargasMasivasService>;

  const respuesta = <T>(data: T) => of({ success: true, message: 'ok', data });
  const texto = () => (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ') ?? '';

  const alerta = (parcial: Partial<AlertaDescargaMasiva> = {}): AlertaDescargaMasiva => ({
    id: 1, usuarioId: 7, usuarioCorreo: 'ana@clinica.test', descargas: 34, umbral: 30, ventanaMinutos: 60,
    detectadaAt: '2026-12-07T09:00:00', actualizadaAt: '2026-12-07T09:10:00', revisada: false, revisadaAt: null, ...parcial
  });
  const resumen = (alertas: AlertaDescargaMasiva[] = [alerta()]): ResumenAlertasDescarga => ({
    pendientes: alertas.filter(a => !a.revisada).length, umbral: 30, ventanaMinutos: 60, alertas
  });

  function crear(datos: ResumenAlertasDescarga = resumen()): void {
    servicio = jasmine.createSpyObj<DescargasMasivasService>('DescargasMasivasService', ['listar', 'marcarRevisada']);
    servicio.listar.and.returnValue(respuesta(datos));
    servicio.marcarRevisada.and.returnValue(respuesta(alerta({ revisada: true, revisadaAt: '2026-12-07T10:00:00' })));
    TestBed.configureTestingModule({
      imports: [DescargasMasivasComponent],
      providers: [provideRouter([]), { provide: DescargasMasivasService, useValue: servicio }]
    });
    fixture = TestBed.createComponent(DescargasMasivasComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  it('muestra el umbral configurado y a quién corresponde cada alerta', () => {
    crear();

    expect(texto()).toContain('llega a 30 descargas en 60 minutos');
    expect(texto()).toContain('ana@clinica.test');
    expect(texto()).toContain('34 descargas en 60 minutos (umbral 30)');
    expect(texto()).toContain('Pendiente');
  });

  it('carga por defecto solo las pendientes y permite ver todas', () => {
    crear();
    expect(servicio.listar).toHaveBeenCalledWith(true);

    component.cambiarFiltro(false);

    expect(servicio.listar).toHaveBeenCalledWith(false);
  });

  it('avisa cuando no hay alertas pendientes', () => {
    crear(resumen([]));
    expect(texto()).toContain('No hay alertas pendientes.');
  });

  it('marca una alerta como revisada y recarga la lista', () => {
    crear();

    component.marcarRevisada(1);

    expect(servicio.marcarRevisada).toHaveBeenCalledWith(1);
    expect(servicio.listar).toHaveBeenCalledTimes(2);
  });

  it('si no se pueden cargar, muestra el motivo y permite reintentar', () => {
    crear();
    servicio.listar.and.returnValue(throwError(() => ({ error: { message: 'Sin permiso' } })));

    component.cargar();
    fixture.detectChanges();

    expect(texto()).toContain('Sin permiso');
    expect(texto()).toContain('Reintentar');
  });

  it('una alerta revisada ya no ofrece marcarla de nuevo', () => {
    crear(resumen([alerta({ revisada: true, revisadaAt: '2026-12-07T10:00:00' })]));

    expect(texto()).toContain('Revisada');
    expect(texto()).not.toContain('Marcar como revisada');
  });
});
