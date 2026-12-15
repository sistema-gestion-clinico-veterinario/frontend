import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { Subject, of, throwError } from 'rxjs';
import { DiagnosticoIaComponent } from './diagnostico-ia.component';
import { DiagnosticoIaService } from '../../../../core/services/diagnostico-ia.service';
import { IaAutorizacionService } from '../../../../core/services/ia-autorizacion.service';
import { AuditLogService } from '../../../../core/services/audit-log.service';
import { AutorizacionIa } from '../../../../models/response/autorizacion-ia-response';
import { SseEvento } from '../../../../models/response/diagnostico-ia-response';
import { VisorImagenService } from '../../../../core/services/visor-imagen.service';

describe('DiagnosticoIaComponent', () => {
  let component: DiagnosticoIaComponent;
  let fixture: ComponentFixture<DiagnosticoIaComponent>;
  let autorizaciones: jasmine.SpyObj<IaAutorizacionService>;
  let diagnostico: jasmine.SpyObj<DiagnosticoIaService>;

  const autorizacion = (parcial: Partial<AutorizacionIa> = {}): AutorizacionIa => ({
    autorizada: true, apoderadoId: 5, titular: 'Ana Pérez', fecha: '2026-10-06T10:00:00', canal: 'PORTAL', ...parcial
  });
  const respuesta = (data: AutorizacionIa) => of({ success: true, message: 'ok', data });

  const historia = () => ({
    id: 1, numeroHc: 'HC-1', activa: true, mascotaId: 7, mascotaNombre: 'Luna', especie: 'Perro', sexo: 'Hembra',
    edadAproximadaMeses: 30,
    consultas: [{
      id: 3, fechaConsulta: '2026-10-01', motivoConsulta: 'Tos', diagnosticos: [], prescripciones: [], archivos: []
    }]
  }) as any;

  beforeEach(async () => {
    autorizaciones = jasmine.createSpyObj<IaAutorizacionService>('IaAutorizacionService', ['autorizacion']);
    diagnostico = jasmine.createSpyObj<DiagnosticoIaService>('DiagnosticoIaService',
      ['analizarStream', 'listarReportes', 'obtenerReporte', 'guardarReporte']);
    diagnostico.listarReportes.and.returnValue(of({ success: true, message: 'ok', data: [] }));
    await TestBed.configureTestingModule({
      imports: [DiagnosticoIaComponent, HttpClientTestingModule],
      providers: [
        { provide: IaAutorizacionService, useValue: autorizaciones },
        { provide: DiagnosticoIaService, useValue: diagnostico },
      ],
    })
    .overrideComponent(DiagnosticoIaComponent, { set: { template: '' } })
    .compileComponents();

    fixture = TestBed.createComponent(DiagnosticoIaComponent);
    component = fixture.componentInstance;
    component.hc = historia();
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('al descargar la síntesis en Word registra la descarga con el nombre de la mascota', async () => {
    const registrar = spyOn(TestBed.inject(AuditLogService), 'registrarDescarga').and.returnValue(of(null));
    spyOn(URL, 'createObjectURL').and.returnValue('blob:prueba');
    spyOn(URL, 'revokeObjectURL');
    spyOn(HTMLAnchorElement.prototype, 'click');

    await component.descargarComoWord();

    expect(registrar).toHaveBeenCalledOnceWith('SINTESIS_CLINICA_IA_WORD', 'Luna');
    expect(component.descargando()).toBeFalse();
  });

  it('al abrir el asistente consulta si el titular de esa mascota autorizó la IA', () => {
    autorizaciones.autorizacion.and.returnValue(respuesta(autorizacion()));

    component.abrir();

    expect(autorizaciones.autorizacion).toHaveBeenCalledWith(7);
    expect(component.autorizacion()?.autorizada).toBeTrue();
    expect(component.verificandoAutorizacion()).toBeFalse();
    expect(diagnostico.listarReportes).toHaveBeenCalledWith(7);
  });

  it('guarda manualmente el resultado y vuelve a cargar el historial', () => {
    component.texto.set('Interpretación clínica');
    component.escenario.set('HC_Radiografia');
    diagnostico.guardarReporte.and.returnValue(of({ success: true, message: 'ok', data: {
      id: 12, mascotaId: 7, escenario: 'HC_Radiografia', creadoPorNombre: 'María Vet',
      creadoPorEmail: 'maria@vet.test', rol: 'VETERINARIAN', creadoEn: '2026-12-03T15:20:00',
      contenido: { resultadoModelo: null, texto: 'Interpretación clínica', escenario: 'HC_Radiografia', imageQualityIssues: [] },
    } }));

    component.guardarReporte();

    expect(diagnostico.guardarReporte).toHaveBeenCalled();
    expect(component.reporteGuardadoId()).toBe(12);
    expect(diagnostico.listarReportes).toHaveBeenCalledWith(7);
  });

  it('abre un reporte histórico sin volver a ejecutar el modelo', () => {
    const resumen = { id: 9, mascotaId: 7, escenario: 'HC_Radiografia', creadoPorNombre: 'María Vet',
      creadoPorEmail: 'maria@vet.test', rol: 'VETERINARIAN', creadoEn: '2026-12-03T15:00:00' };
    diagnostico.obtenerReporte.and.returnValue(of({ success: true, message: 'ok', data: {
      ...resumen, contenido: { resultadoModelo: null, texto: 'Reporte anterior', escenario: 'HC_Radiografia', imageQualityIssues: [] },
    } }));

    component.abrirReporte(resumen);

    expect(component.texto()).toBe('Reporte anterior');
    expect(component.reporteActivoId()).toBe(9);
    expect(diagnostico.analizarStream).not.toHaveBeenCalled();
  });

  describe('cerrar un reporte guardado', () => {
    const resumen = { id: 9, mascotaId: 7, escenario: 'HC_Radiografia', creadoPorNombre: 'María Vet',
      creadoPorEmail: 'maria@vet.test', rol: 'VETERINARIAN', creadoEn: '2026-12-03T15:00:00' };

    beforeEach(() => {
      diagnostico.obtenerReporte.and.returnValue(of({ success: true, message: 'ok', data: {
        ...resumen, contenido: { resultadoModelo: null, texto: 'Reporte anterior', escenario: 'HC_Radiografia', imageQualityIssues: ['Borrosa'] },
      } }));
      component.abrirReporte(resumen);
    });

    it('cerrarReporte deja el panel como un reporte nuevo', () => {
      component.explicacionSeleccionada.set({ a: 'b' } as any);

      component.cerrarReporte();

      expect(component.reporteActivoId()).toBeNull();
      expect(component.reporteGuardadoId()).toBeNull();
      expect(component.texto()).toBe('');
      expect(component.resultadoModelo()).toBeNull();
      expect(component.escenario()).toBe('');
      expect(component.imageQualityIssues()).toEqual([]);
      expect(component.explicacionSeleccionada()).toEqual({});
    });

    it('cerrarReporte conserva el historial para poder abrir otro', () => {
      component.historialReportes.set([resumen]);

      component.cerrarReporte();

      expect(component.historialReportes()).toEqual([resumen]);
      expect(component.abierto()).toBeFalse();
    });

    it('cerrar la ventana mientras se ve un reporte guardado no lo deja pegado al volver a abrir', () => {
      autorizaciones.autorizacion.and.returnValue(respuesta({ autorizada: true, apoderadoId: 5, titular: 'Ana', fecha: null, canal: null }));
      component.abierto.set(true);

      component.cerrar();
      component.abrir();

      expect(component.texto()).toBe('');
      expect(component.reporteActivoId()).toBeNull();
    });

    it('cerrar la ventana no descarta un análisis nuevo que aún no se guardó', () => {
      component.cerrarReporte();
      component.texto.set('Análisis recién generado');
      component.abierto.set(true);

      component.cerrar();

      expect(component.texto()).toBe('Análisis recién generado');
    });

    it('cerrarReporte cancela una generación en curso', () => {
      const cancelar = jasmine.createSpyObj('Subscription', ['unsubscribe']);
      (component as any).streamSub = cancelar;
      component.streaming.set(true);

      component.cerrarReporte();

      expect(cancelar.unsubscribe).toHaveBeenCalled();
      expect(component.streaming()).toBeFalse();
    });
  });

  it('se abre con el primer clic cuando fue cargado bajo demanda', () => {
    autorizaciones.autorizacion.and.returnValue(respuesta(autorizacion()));
    component.openInitially = true;

    component.ngOnChanges();

    expect(component.abierto()).toBeTrue();
    expect(autorizaciones.autorizacion).toHaveBeenCalledOnceWith(7);
  });

  it('si el titular no autorizó, no se envía nada a la IA aunque se fuerce el análisis', async () => {
    autorizaciones.autorizacion.and.returnValue(respuesta(autorizacion({ autorizada: false, fecha: null, canal: null })));
    component.abrir();

    await component.analizar();

    expect(diagnostico.analizarStream).not.toHaveBeenCalled();
  });

  it('antes de saber si hay autorización tampoco se analiza', async () => {
    await component.analizar();

    expect(diagnostico.analizarStream).not.toHaveBeenCalled();
  });

  it('si no se pudo verificar, lo indica y permite reintentar', () => {
    autorizaciones.autorizacion.and.returnValues(throwError(() => ({ status: 500 })), respuesta(autorizacion()));

    component.abrir();
    expect(component.errorAutorizacion()).toBeTrue();
    expect(component.autorizacion()).toBeNull();

    component.verificarAutorizacion();
    expect(component.errorAutorizacion()).toBeFalse();
    expect(component.autorizacion()?.autorizada).toBeTrue();
  });

  it('con autorización envía la consulta con la mascota para que el servidor la compruebe', async () => {
    autorizaciones.autorizacion.and.returnValue(respuesta(autorizacion()));
    diagnostico.analizarStream.and.returnValue(new Subject<SseEvento>());
    component.abrir();

    await component.analizar();

    const formulario = diagnostico.analizarStream.calls.mostRecent().args[0];
    expect(formulario.get('mascotaId')).toBe('7');
    expect(formulario.get('especie')).toBe('Perro');
    expect(formulario.get('nombre_paciente')).toBe('Luna');
  });

  it('si el servidor responde que el titular retiró la autorización, la pantalla pasa a bloqueada', async () => {
    autorizaciones.autorizacion.and.returnValue(respuesta(autorizacion()));
    diagnostico.analizarStream.and.returnValue(throwError(() => ({
      status: 403, error: JSON.stringify({ success: false, message: 'x', data: { code: 'IA_SIN_AUTORIZACION' } })
    })));
    component.abrir();

    await component.analizar();

    expect(component.autorizacion()?.autorizada).toBeFalse();
    expect(component.error()).toBeNull();
    expect(component.streaming()).toBeFalse();
  });

  it('un error de conexión se muestra como tal y no bloquea la autorización', async () => {
    autorizaciones.autorizacion.and.returnValue(respuesta(autorizacion()));
    diagnostico.analizarStream.and.returnValue(throwError(() => ({ status: 502 })));
    component.abrir();

    await component.analizar();

    expect(component.error()).toContain('No se pudo conectar');
    expect(component.autorizacion()?.autorizada).toBeTrue();
  });

  it('el evento de error del servicio de IA y una respuesta vacía se muestran como error', async () => {
    autorizaciones.autorizacion.and.returnValue(respuesta(autorizacion()));
    const flujo = new Subject<SseEvento>();
    diagnostico.analizarStream.and.returnValue(flujo);
    component.abrir();
    await component.analizar();

    flujo.next({ type: 'error' });
    flujo.complete();

    expect(component.error()).toContain('no pudo responder');
  });

  it('conserva el resultado radiográfico separado del texto generado por OpenAI', async () => {
    autorizaciones.autorizacion.and.returnValue(respuesta(autorizacion()));
    const flujo = new Subject<SseEvento>();
    diagnostico.analizarStream.and.returnValue(flujo);
    component.abrir();
    await component.analizar();

    flujo.next({
      type: 'model_result', model: 'densenet121', errors: [],
      summary: { diagnoses: ['cardiomegaly'], predictions: {} },
      radiographs: [{
        analysis_id: '3:9', filename: 'torax.png', model: 'densenet121', inference_ms: 800,
        diagnoses: ['cardiomegaly'], image_quality: { parece_radiografia: true, issues: [] },
        original_data_url: 'data:image/jpeg;base64,AA==',
        technical_conclusion: '',
        predictions: {
          cardiomegaly: { label: 'Cardiomegalia', probability: 0.81, threshold: 0.77, margin: 0.04, positive: true },
        },
        explanations: [{
          class_name: 'cardiomegaly', class_label: 'Cardiomegalia', method: 'Grad-CAM',
          probability: 0.81, threshold: 0.77, margin: 0.04, positive: true,
          heatmap_data_url: 'data:image/jpeg;base64,AA==', highlighted_area_percent: 18,
          focus: { x_percent: 50, y_percent: 50, zone: 'sector visual medio central' },
          narrative: '',
        }],
        explanation: {
          class_name: 'cardiomegaly', class_label: 'Cardiomegalia', method: 'Grad-CAM',
          probability: 0.81, threshold: 0.77, margin: 0.04, positive: true,
          original_data_url: 'data:image/jpeg;base64,AA==', heatmap_data_url: 'data:image/jpeg;base64,AA==',
          highlighted_area_percent: 18, focus: { x_percent: 50, y_percent: 50, zone: 'centro' },
          narrative: '',
        },
      }],
    });

    expect(component.resultadoModelo()?.radiographs[0].filename).toBe('torax.png');
    expect(component.texto()).toBe('');
  });

  it('una respuesta que termina sin texto ni error avisa que no hubo respuesta', async () => {
    autorizaciones.autorizacion.and.returnValue(respuesta(autorizacion()));
    const flujo = new Subject<SseEvento>();
    diagnostico.analizarStream.and.returnValue(flujo);
    component.abrir();
    await component.analizar();

    flujo.complete();

    expect(component.error()).toContain('no devolvió respuesta');
  });

  it('al cambiar de historia la autorización anterior no se arrastra', () => {
    autorizaciones.autorizacion.and.returnValue(respuesta(autorizacion()));
    component.abrir();

    component.ngOnChanges();

    expect(component.autorizacion()).toBeNull();
  });
});

describe('DiagnosticoIaComponent - pantalla', () => {
  let fixture: ComponentFixture<DiagnosticoIaComponent>;
  let component: DiagnosticoIaComponent;

  const autorizacion = (autorizada: boolean): AutorizacionIa => ({
    autorizada, apoderadoId: 5, titular: 'Ana Pérez', fecha: autorizada ? '2026-10-06T10:00:00' : null, canal: autorizada ? 'PORTAL' : null
  });
  const texto = () => (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ') ?? '';
  const botonAnalizar = () => [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')]
    .find(b => /Iniciar análisis|Actualizar análisis/.test(b.textContent ?? ''));

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DiagnosticoIaComponent, HttpClientTestingModule],
      providers: [
        { provide: IaAutorizacionService, useValue: jasmine.createSpyObj('IaAutorizacionService', ['autorizacion']) },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(DiagnosticoIaComponent);
    component = fixture.componentInstance;
    component.hc = {
      id: 1, numeroHc: 'HC-1', activa: true, mascotaId: 7, mascotaNombre: 'Luna', especie: 'Perro',
      consultas: [{ id: 3, fechaConsulta: '2026-10-01', motivoConsulta: 'Tos', diagnosticos: [], prescripciones: [], archivos: [] }]
    } as any;
    component.abierto.set(true);
    fixture.detectChanges();
  });

  it('muestra la X para cerrar solo cuando se está viendo un reporte guardado', () => {
    component.autorizacion.set(autorizacion(true));
    fixture.detectChanges();
    const cerrarReporte = () => (fixture.nativeElement as HTMLElement).querySelector('[aria-label="Cerrar reporte"]');

    expect(cerrarReporte()).toBeNull();

    component.historialReportes.set([{ id: 9, mascotaId: 7, escenario: 'HC_Radiografia', creadoPorNombre: 'María Vet',
      creadoPorEmail: 'm@v.test', rol: 'VETERINARIAN', creadoEn: '2026-12-03T15:00:00' }]);
    component.texto.set('Reporte anterior');
    component.reporteActivoId.set(9);
    fixture.detectChanges();

    expect(cerrarReporte()).not.toBeNull();
    expect(texto()).not.toContain('Reporte guardado');
    expect(botonAnalizar()?.textContent).toContain('Actualizar análisis');

    (cerrarReporte() as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(cerrarReporte()).toBeNull();
    expect(texto()).toContain('Evidencia clínica lista para revisar');
    expect(botonAnalizar()?.textContent).toContain('Iniciar análisis');
  });

  it('mientras verifica la autorización no ofrece analizar', () => {
    component.verificandoAutorizacion.set(true);
    fixture.detectChanges();

    expect(texto()).toContain('Verificando la autorización del titular');
    expect(botonAnalizar()).toBeUndefined();
  });

  it('si el titular no autorizó, explica por qué y no ofrece analizar', () => {
    component.autorizacion.set(autorizacion(false));
    fixture.detectChanges();

    expect(texto()).toContain('La IA no se puede usar con los datos de Luna');
    expect(texto()).toContain('Ana Pérez, titular de la mascota, no ha autorizado');
    expect(botonAnalizar()).toBeUndefined();
  });

  it('con la autorización del titular ofrece analizar', () => {
    component.autorizacion.set(autorizacion(true));
    fixture.detectChanges();

    expect(texto()).not.toContain('La IA no se puede usar');
    expect(botonAnalizar()).toBeDefined();
  });

  it('si no se pudo verificar, avisa y permite reintentar', () => {
    component.errorAutorizacion.set(true);
    fixture.detectChanges();

    expect(texto()).toContain('No se pudo verificar la autorización del titular');
    expect(botonAnalizar()).toBeUndefined();
  });
  it('las imágenes de la radiografía analizada se pueden ampliar con un clic', () => {
    const visor = TestBed.inject(VisorImagenService);
    component.autorizacion.set(autorizacion(true));
    component.resultadoModelo.set({
      model: 'densenet121', errors: [], summary: { diagnoses: ['cardiomegaly'], predictions: {} },
      radiographs: [{
        analysis_id: '3:9', filename: 'torax.png', model: 'densenet121', inference_ms: 800,
        diagnoses: ['cardiomegaly'], image_quality: { parece_radiografia: true, issues: [] },
        original_data_url: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
        technical_conclusion: '',
        predictions: { cardiomegaly: { label: 'Cardiomegalia', probability: 0.81, threshold: 0.77, margin: 0.04, positive: true } },
        explanations: [{
          class_name: 'cardiomegaly', class_label: 'Cardiomegalia', method: 'Grad-CAM', probability: 0.81, threshold: 0.77, margin: 0.04,
          positive: true, heatmap_data_url: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
          highlighted_area_percent: 18, focus: { x_percent: 50, y_percent: 50, zone: 'centro' }, narrative: ''
        }],
        explanation: {
          class_name: 'cardiomegaly', class_label: 'Cardiomegalia', method: 'Grad-CAM', probability: 0.81, threshold: 0.77, margin: 0.04,
          positive: true, original_data_url: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
          heatmap_data_url: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
          highlighted_area_percent: 18, focus: { x_percent: 50, y_percent: 50, zone: 'centro' }, narrative: ''
        }
      }]
    } as any);
    fixture.detectChanges();
    const ampliables = [...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLImageElement>('img[role="button"]')];

    expect(ampliables.map(img => img.alt)).toEqual([
      'Radiografía original del estudio', 'Mapa de influencia para Cardiomegalia'
    ]);

    ampliables[0].click();
    expect(visor.imagen()?.descripcion).toBe('Radiografía original del estudio');
    expect(visor.imagen()?.src).toContain('data:image/gif');
    visor.cerrar();
  });
});
