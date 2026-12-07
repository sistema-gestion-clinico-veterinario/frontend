import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { DerechosAdminComponent } from './derechos-admin.component';
import { DerechosDatosService } from '../../../../core/services/derechos-datos.service';
import { ResumenPlazosDerechos, SolicitudDerechoDatos } from '../../../../models/privacy/derechos-datos.model';

describe('DerechosAdminComponent', () => {
  let fixture: ComponentFixture<DerechosAdminComponent>;
  let component: DerechosAdminComponent;
  let servicio: jasmine.SpyObj<DerechosDatosService>;

  const respuesta = <T>(data: T) => of({ success: true, message: 'ok', data });
  const html = () => fixture.nativeElement as HTMLElement;
  const texto = () => html().textContent?.replace(/\s+/g, ' ') ?? '';

  const solicitud = (parcial: Partial<SolicitudDerechoDatos> = {}): SolicitudDerechoDatos => ({
    id: 1, tipo: 'ACCESO', estado: 'RECIBIDA', descripcion: 'Quiero conocer mis datos', datoRectificar: null,
    identidadVerificada: true, metodoVerificacion: 'SESION', creadaAt: '2026-10-01T10:00:00', fechaLimite: '2026-10-21',
    vencida: false, respuesta: null, motivoRechazo: null, resueltaAt: null, titular: 'Ana Torres', correoTitular: 'ana@clinica.test',
    diasHabilesRestantes: 7, proximaAVencer: false, ...parcial
  });

  const plazos = (parcial: Partial<ResumenPlazosDerechos['acceso']> = {}) => ({
    abiertas: 3, proximasAVencer: 1, vencidas: 1, resueltas: 10, resueltasEnPlazo: 9, porcentajeEnPlazo: 90, cumpleMeta: false,
    ...parcial
  });
  const resumen = (acceso = plazos()): ResumenPlazosDerechos => ({
    acceso, cancelacion: plazos(), total: acceso, metaPorcentaje: 95, diasHabilesParaAlertar: 3, medidoDesde: '2025-12-01'
  });

  function crear(lista: SolicitudDerechoDatos[] = [solicitud()], resumenDePlazos: ResumenPlazosDerechos = resumen()): void {
    servicio = jasmine.createSpyObj<DerechosDatosService>('DerechosDatosService', ['listar', 'actualizar', 'plazos']);
    servicio.listar.and.returnValue(respuesta(lista));
    servicio.plazos.and.returnValue(respuesta(resumenDePlazos));
    servicio.actualizar.and.returnValue(respuesta(solicitud({ estado: 'ATENDIDA' })));

    TestBed.configureTestingModule({
      imports: [DerechosAdminComponent],
      providers: [provideRouter([]), { provide: DerechosDatosService, useValue: servicio }]
    });
    fixture = TestBed.createComponent(DerechosAdminComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  it('muestra cada solicitud con su tipo y estado en español', () => {
    crear([solicitud(), solicitud({ id: 2, tipo: 'RECTIFICACION', estado: 'EN_REVISION', datoRectificar: 'Mi teléfono es 999' })]);

    expect(texto()).toContain('Acceso · Ana Torres');
    expect(texto()).toContain('Rectificación · Ana Torres');
    expect(texto()).toContain('Recibida');
    expect(texto()).toContain('En revisión');
    expect(texto()).toContain('Mi teléfono es 999');
  });

  it('avisa cuando no hay solicitudes', () => {
    crear([]);
    expect(texto()).toContain('No hay solicitudes.');
  });

  it('si no se pueden cargar, muestra el motivo y permite reintentar', () => {
    crear();
    servicio.listar.and.returnValue(throwError(() => ({ error: { message: 'Sin permiso' } })));

    component.cargar();
    fixture.detectChanges();

    expect(texto()).toContain('Sin permiso');
    expect(texto()).toContain('Reintentar');
  });

  it('marca como vencida solo la solicitud abierta que pasó su límite', () => {
    crear([
      solicitud({ id: 1, vencida: true }),
      solicitud({ id: 2, vencida: true, estado: 'ATENDIDA', respuesta: 'Listo, ya tiene sus datos' })
    ]);

    expect(html().querySelectorAll('article')[0].textContent).toContain('Vencida');
    expect(html().querySelectorAll('article')[1].textContent).not.toContain('Vencida');
  });

  it('muestra el resumen de plazos y si se cumple la meta del 95 %', () => {
    crear();

    expect(texto()).toContain('Cumplimiento de plazos');
    expect(texto()).toContain('Próximas a vencer (3 días hábiles)');
    expect(texto()).toContain('meta 95 %');
    expect(texto()).toContain('90 % no cumple');
  });

  it('indica cuando aún no hay solicitudes resueltas que medir', () => {
    crear([solicitud()], resumen(plazos({ resueltas: 0, resueltasEnPlazo: 0, porcentajeEnPlazo: null, cumpleMeta: null })));

    expect(texto()).toContain('Sin solicitudes resueltas');
  });

  it('si el resumen falla, la lista de solicitudes sigue disponible', () => {
    crear();
    servicio.plazos.and.returnValue(throwError(() => ({ error: { message: 'x' } })));

    component.cargar();
    fixture.detectChanges();

    expect(texto()).not.toContain('Cumplimiento de plazos');
    expect(texto()).toContain('Acceso · Ana Torres');
  });

  it('marca las próximas a vencer con los días hábiles restantes', () => {
    crear([solicitud({ proximaAVencer: true, diasHabilesRestantes: 2 }), solicitud({ id: 2, proximaAVencer: true, diasHabilesRestantes: 0 })]);

    expect(texto()).toContain('Vence en 2 días hábiles');
    expect(texto()).toContain('Vence hoy');
  });

  it('ordena primero las vencidas, luego las próximas, luego el resto y al final las resueltas', () => {
    crear([
      solicitud({ id: 1, titular: 'Resuelta', estado: 'ATENDIDA', fechaLimite: '2026-01-01' }),
      solicitud({ id: 2, titular: 'Normal', fechaLimite: '2026-11-30' }),
      solicitud({ id: 3, titular: 'Proxima', proximaAVencer: true, fechaLimite: '2026-12-09' }),
      solicitud({ id: 4, titular: 'Vencida', vencida: true, fechaLimite: '2026-12-01' })
    ]);

    expect(component.solicitudes().map(s => s.titular)).toEqual(['Vencida', 'Proxima', 'Normal', 'Resuelta']);
  });

  it('una solicitud recibida empieza en revisión y las resueltas no se pueden modificar', () => {
    crear([solicitud(), solicitud({ id: 2, estado: 'RECHAZADA', motivoRechazo: 'No corresponde a la clínica' })]);

    expect(component.formulario(1).controls.estado.value).toBe('EN_REVISION');
    expect(html().querySelectorAll('form').length).toBe(1);
    expect(texto()).toContain('Fundamento: No corresponde a la clínica');
  });

  it('en revisión se puede guardar sin respuesta', () => {
    crear();

    component.resolver(solicitud());

    expect(servicio.actualizar).toHaveBeenCalledWith(1, 'EN_REVISION', null, null);
  });

  it('para atender o pedir información exige una respuesta de al menos 10 caracteres', () => {
    crear();
    const formulario = component.formulario(1);
    formulario.controls.estado.setValue('ATENDIDA');

    component.resolver(solicitud());
    expect(servicio.actualizar).not.toHaveBeenCalled();
    expect(component.textoInvalido(1)).toBeTrue();

    formulario.controls.texto.setValue('   corto   ');
    component.resolver(solicitud());
    expect(servicio.actualizar).not.toHaveBeenCalled();

    formulario.controls.estado.setValue('REQUIERE_INFORMACION');
    formulario.controls.texto.setValue('Envíenos una copia de su documento');
    component.resolver(solicitud());
    expect(servicio.actualizar).toHaveBeenCalledWith(1, 'REQUIERE_INFORMACION', 'Envíenos una copia de su documento', null);
  });

  it('al rechazar envía el texto como fundamento y no como respuesta', () => {
    crear();
    const formulario = component.formulario(1);
    formulario.controls.estado.setValue('RECHAZADA');
    formulario.controls.texto.setValue('  No se puede verificar la identidad  ');

    component.resolver(solicitud());

    expect(servicio.actualizar).toHaveBeenCalledWith(1, 'RECHAZADA', null, 'No se puede verificar la identidad');
  });

  it('respeta los máximos del servidor según el estado', () => {
    crear();
    const formulario = component.formulario(1);
    formulario.controls.estado.setValue('RECHAZADA');
    formulario.controls.texto.setValue('x'.repeat(4001));
    expect(formulario.controls.texto.errors?.['maxlength']).toBeTruthy();

    formulario.controls.estado.setValue('ATENDIDA');
    expect(formulario.controls.texto.errors).toBeNull();
    formulario.controls.texto.setValue('x'.repeat(8001));
    expect(formulario.controls.texto.errors?.['maxlength']).toBeTruthy();
  });

  it('al guardar vuelve a cargar la lista y avisa', () => {
    crear();
    const aviso = spyOn(fixture.debugElement.injector.get(MessageService), 'add');
    const formulario = component.formulario(1);
    formulario.controls.estado.setValue('ATENDIDA');
    formulario.controls.texto.setValue('Adjuntamos copia de sus datos');

    component.resolver(solicitud());

    expect(servicio.listar).toHaveBeenCalledTimes(2);
    expect(component.trabajando()).toBeNull();
    expect(aviso.calls.mostRecent().args[0].severity).toBe('success');
  });

  it('si el servidor rechaza la actuación, muestra su mensaje y conserva lo escrito', () => {
    crear();
    servicio.actualizar.and.returnValue(throwError(() => ({ error: { message: 'Una solicitud resuelta no puede modificarse' } })));
    const aviso = spyOn(fixture.debugElement.injector.get(MessageService), 'add');
    const formulario = component.formulario(1);
    formulario.controls.estado.setValue('ATENDIDA');
    formulario.controls.texto.setValue('Adjuntamos copia de sus datos');

    component.resolver(solicitud());

    expect(aviso.calls.mostRecent().args[0].detail).toBe('Una solicitud resuelta no puede modificarse');
    expect(formulario.controls.texto.value).toBe('Adjuntamos copia de sus datos');
    expect(servicio.listar).toHaveBeenCalledTimes(1);
    expect(component.trabajando()).toBeNull();
  });
});
