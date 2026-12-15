import { ChangeDetectionStrategy, Component, Input, inject, signal, OnChanges, ViewEncapsulation } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subscription, firstValueFrom } from 'rxjs';
import { DiagnosticoIaService } from '../../../../core/services/diagnostico-ia.service';
import { IaAutorizacionService, esErrorDeAutorizacionIa } from '../../../../core/services/ia-autorizacion.service';
import { AutorizacionIa } from '../../../../models/response/autorizacion-ia-response';
import { HistoriaClinicaService } from '../../../../core/services/historia-clinica.service';
import { AuditLogService } from '../../../../core/services/audit-log.service';
import {
  ESCENARIO_LABEL,
  ConcordanciaClaseRadiografica,
  ContenidoReporteIa,
  RadiografiaAnalizada,
  ReporteIaResumen,
  ResultadoModeloRadiografico,
} from '../../../../models/response/diagnostico-ia-response';
import {
  HistoriaClinicaDetalle,
  ConsultaResumen,
  ArchivoClinico,
} from '../../../../models/response/historia-clinica-response';
import { MarkdownPipe } from './markdown.pipe';
import { formatearFechaClinica } from '../../../../shared/utils/fecha-clinica.util';
import { VetIconComponent } from '../../../../shared/components/vet-icon/vet-icon.component';
import { VisorImagenDirective } from '../../../../core/directives/visor-imagen.directive';

@Component({
  selector: 'app-diagnostico-ia',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [VetIconComponent, CommonModule, MarkdownPipe, VisorImagenDirective],
  templateUrl: './diagnostico-ia.component.html',
  encapsulation: ViewEncapsulation.None,
  styles: [`
    .ia-report h2 {
      font-size: 1rem;
      font-weight: 800;
      color: var(--brand-primary);
      text-transform: uppercase;
      letter-spacing: 0.07em;
      margin: 1rem 0 0.35rem;
      padding-bottom: 0.25rem;
      border-bottom: 1.5px solid #e2e8f0;
    }
    .ia-report h2:first-child { margin-top: 0; }
    .ia-report h3 {
      font-size: 0.95rem;
      font-weight: 700;
      color: #1e293b;
      margin: 0.65rem 0 0.2rem;
    }
    .ia-report p {
      font-size: 0.875rem;
      color: #475569;
      line-height: 1.65;
      margin: 0.2rem 0;
    }
    .ia-report ul {
      margin: 0.3rem 0 0.3rem 0;
      padding-left: 1.1rem;
      list-style-type: disc;
    }
    .ia-report li {
      font-size: 0.875rem;
      color: #475569;
      line-height: 1.6;
      margin: 0.15rem 0;
    }
    .ia-report li.sub {
      margin-left: 1rem;
      list-style-type: circle;
    }
    .ia-report b {
      font-weight: 700;
      color: #0f172a;
    }
    .ia-report em { font-style: italic; }
    .ia-report code {
      font-family: monospace;
      font-size: 0.8rem;
      background: #f1f5f9;
      padding: 1px 5px;
      border-radius: 3px;
      color: #0f172a;
    }
  `],
})
export class DiagnosticoIaComponent implements OnChanges {
  @Input() hc!: HistoriaClinicaDetalle;
  @Input() openInitially = false;

  private readonly iaService = inject(DiagnosticoIaService);
  private readonly autorizacionService = inject(IaAutorizacionService);
  private readonly hcService = inject(HistoriaClinicaService);
  private readonly auditLogService = inject(AuditLogService);
  private streamSub: Subscription | null = null;
  private readonly archivoCache = new Map<string, Promise<File>>();
  private mascotaCacheId: number | null = null;
  private recibioResultadoModelo = false;
  readonly nivelesRadar = [0.25, 0.5, 0.75, 1];
  private readonly ordenRadar = [
    'alveolar_pattern',
    'bronchial_pattern',
    'pleural_effusion',
    'cardiomegaly',
    'no_finding',
  ];

  abierto            = signal(false);
  analizando         = signal(false);
  streaming          = signal(false);
  error              = signal<string | null>(null);
  texto              = signal('');
  escenario          = signal('');
  copiado            = signal(false);
  imageQualityIssues = signal<string[]>([]);
  estadoProceso      = signal('');
  resultadoModelo    = signal<ResultadoModeloRadiografico | null>(null);
  evidenciaAnterior  = signal(false);
  advertenciaEvidencia = signal<string | null>(null);
  explicacionSeleccionada = signal<Record<string, string>>({});
  autorizacion       = signal<AutorizacionIa | null>(null);
  verificandoAutorizacion = signal(false);
  errorAutorizacion  = signal(false);
  historialReportes = signal<ReporteIaResumen[]>([]);
  cargandoHistorial = signal(false);
  guardandoReporte = signal(false);
  reporteActivoId = signal<number | null>(null);
  reporteGuardadoId = signal<number | null>(null);

  get todasConsultas(): ConsultaResumen[] {
    return this.hc?.consultas ?? [];
  }

  get archivosLab(): ArchivoClinico[] {
    return this.todasConsultas.flatMap(c => c.archivos.filter(a => a.tipo === 'LABORATORIO'));
  }

  get archivosRadio(): ArchivoClinico[] {
    return this.todasConsultas.flatMap(c => c.archivos.filter(a => a.tipo === 'RADIOGRAFIA'));
  }

  get tieneHemograma(): boolean  { return this.archivosLab.length > 0; }
  get tieneRadiografia(): boolean { return this.archivosRadio.length > 0; }
  get tieneEcografia(): boolean {
    return this.todasConsultas.some(c => c.archivos.some(a => a.tipo === 'ECOGRAFIA'));
  }

  get totalDiagnosticos(): number {
    return this.todasConsultas.reduce((acc, c) => acc + c.diagnosticos.length, 0);
  }

  get escenarioLabel(): string {
    return ESCENARIO_LABEL[this.escenario()] ?? this.escenario();
  }

  get escenarioPrevio(): string {
    if (this.tieneHemograma && this.tieneRadiografia) return 'HC + Hemograma + Radiografía';
    if (this.tieneHemograma)                          return 'HC + Hemograma';
    if (this.tieneRadiografia)                        return 'HC + Radiografía';
    return 'Historia Clínica';
  }

  get estadoProcesoLabel(): string {
    const labels: Record<string, string> = {
      procesando_radiografias: 'Analizando radiografías y generando el mapa explicativo…',
      procesando_laboratorio: 'Procesando los resultados de laboratorio…',
      redactando_informe: 'Preparando la interpretación clínica…',
    };
    return labels[this.estadoProceso()] ?? 'Analizando…';
  }

  prediccionesDe(radiografia: RadiografiaAnalizada) {
    return Object.entries(radiografia.predictions)
      .map(([key, value]) => ({ key, ...value }))
      .sort((a, b) => b.probability - a.probability);
  }

  radarDatosDe(radiografia: RadiografiaAnalizada) {
    const entradas = Object.entries(radiografia.predictions)
      .map(([key, value]) => ({ key, ...value }))
      .sort((a, b) => {
        const ia = this.ordenRadar.indexOf(a.key);
        const ib = this.ordenRadar.indexOf(b.key);
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      });
    const total = Math.max(entradas.length, 1);
    return entradas.map((item, index) => {
      const angle = -Math.PI / 2 + (index * 2 * Math.PI) / total;
      const labelRadius = 116;
      const labelX = 150 + Math.cos(angle) * labelRadius;
      return {
        ...item,
        axisX: 150 + Math.cos(angle) * 88,
        axisY: 130 + Math.sin(angle) * 88,
        labelX,
        labelY: 130 + Math.sin(angle) * labelRadius,
        anchor: labelX < 140 ? 'end' : labelX > 160 ? 'start' : 'middle',
      };
    });
  }

  radarPuntosDe(
    radiografia: RadiografiaAnalizada,
    campo: 'probability' | 'threshold',
    escala = 1,
  ): string {
    const datos = this.radarDatosDe(radiografia);
    const total = Math.max(datos.length, 1);
    return datos.map((item, index) => {
      const angle = -Math.PI / 2 + (index * 2 * Math.PI) / total;
      const value = campo === 'probability' ? item.probability : item.threshold;
      const radius = 88 * Math.max(0, Math.min(1, value)) * escala;
      return `${150 + Math.cos(angle) * radius},${130 + Math.sin(angle) * radius}`;
    }).join(' ');
  }

  radarAnilloDe(radiografia: RadiografiaAnalizada, escala: number): string {
    return this.radarPuntosDe(radiografia, 'probability', escala)
      .split(' ')
      .map((_, index) => {
        const total = Math.max(this.radarDatosDe(radiografia).length, 1);
        const angle = -Math.PI / 2 + (index * 2 * Math.PI) / total;
        const radius = 88 * escala;
        return `${150 + Math.cos(angle) * radius},${130 + Math.sin(angle) * radius}`;
      })
      .join(' ');
  }

  claveRadiografia(radiografia: RadiografiaAnalizada): string {
    return radiografia.analysis_id || `${radiografia.source_context?.consulta_id ?? 'sin-consulta'}:${radiografia.filename}`;
  }

  explicacionesDe(radiografia: RadiografiaAnalizada) {
    return radiografia.explanations?.length ? radiografia.explanations : [radiografia.explanation];
  }

  explicacionActiva(radiografia: RadiografiaAnalizada) {
    const explicaciones = this.explicacionesDe(radiografia);
    const seleccionada = this.explicacionSeleccionada()[this.claveRadiografia(radiografia)];
    return explicaciones.find(e => e.class_name === seleccionada) ?? explicaciones[0];
  }

  explicacionesComplementariasDe(radiografia: RadiografiaAnalizada) {
    const activa = this.explicacionActiva(radiografia)?.class_name;
    return this.explicacionesDe(radiografia).filter(item => item.class_name !== activa);
  }

  clasesConcordancia(resultado: ResultadoModeloRadiografico): ConcordanciaClaseRadiografica[] {
    const clases = resultado.concordance?.classes ?? [];
    const relevantes = clases.filter(item => item.positive_count > 0);
    return (relevantes.length ? relevantes : clases).slice(0, 4);
  }

  etiquetaConcordancia(estado: string): string {
    const etiquetas: Record<string, string> = {
      concordant: 'Coincide entre proyecciones',
      partial: 'Coincidencia parcial',
      below_threshold: 'Sin proyecciones sobre el umbral',
      no_positive_concordance: 'Sin coincidencia positiva',
      single_projection: 'Una sola proyección',
    };
    return etiquetas[estado] ?? 'Resultado no determinado';
  }

  seleccionarExplicacion(radiografia: RadiografiaAnalizada, clase: string): void {
    this.explicacionSeleccionada.update(actual => ({
      ...actual,
      [this.claveRadiografia(radiografia)]: clase,
    }));
  }

  imagenOriginalDe(radiografia: RadiografiaAnalizada): string {
    return radiografia.original_data_url || radiografia.explanation?.original_data_url || '';
  }

  get consultasConFuentes() {
    return this.todasConsultas
      .map(consulta => ({
        consulta,
        radiografias: consulta.archivos.filter(a => a.tipo === 'RADIOGRAFIA'),
        laboratorios: consulta.archivos.filter(a => a.tipo === 'LABORATORIO'),
      }))
      .filter(item => item.radiografias.length || item.laboratorios.length);
  }

  ngOnChanges(): void {
    if (this.mascotaCacheId !== this.hc?.mascotaId) {
      this.archivoCache.clear();
      this.mascotaCacheId = this.hc?.mascotaId ?? null;
    }
    this.limpiarReporte();
    this.autorizacion.set(null);
    this.errorAutorizacion.set(false);
    this.historialReportes.set([]);
    if (this.openInitially && !this.abierto()) {
      this.abrir();
    }
  }

  abrir(): void {
    this.abierto.set(true);
    this.verificarAutorizacion();
    this.cargarHistorialReportes();
  }

  cargarHistorialReportes(): void {
    if (!this.hc?.mascotaId || this.cargandoHistorial()) return;
    this.cargandoHistorial.set(true);
    this.iaService.listarReportes(this.hc.mascotaId).subscribe({
      next: ({ data }) => {
        this.historialReportes.set(data ?? []);
        this.cargandoHistorial.set(false);
      },
      error: () => this.cargandoHistorial.set(false),
    });
  }

  abrirReporte(reporte: ReporteIaResumen): void {
    this.iaService.obtenerReporte(this.hc.mascotaId, reporte.id).subscribe(({ data }) => {
      this.resultadoModelo.set(data.contenido.resultadoModelo);
      this.texto.set(data.contenido.texto ?? '');
      this.escenario.set(data.contenido.escenario ?? data.escenario ?? '');
      this.imageQualityIssues.set(data.contenido.imageQualityIssues ?? []);
      this.reporteActivoId.set(data.id);
      this.reporteGuardadoId.set(data.id);
      this.error.set(null);
    });
  }

  guardarReporte(): void {
    if (this.guardandoReporte() || (!this.resultadoModelo() && !this.texto())) return;
    this.guardandoReporte.set(true);
    const contenido: ContenidoReporteIa = {
      resultadoModelo: this.resultadoModelo(),
      texto: this.texto(),
      escenario: this.escenario(),
      imageQualityIssues: this.imageQualityIssues(),
    };
    this.iaService.guardarReporte(this.hc.mascotaId, this.escenario(), contenido).subscribe({
      next: ({ data }) => {
        this.reporteGuardadoId.set(data.id);
        this.reporteActivoId.set(data.id);
        this.guardandoReporte.set(false);
        this.cargarHistorialReportes();
      },
      error: () => {
        this.guardandoReporte.set(false);
        this.error.set('No se pudo guardar el reporte. Inténtalo nuevamente.');
      },
    });
  }

  fechaHoraReporte(valor: string): string {
    return new Date(valor).toLocaleString('es-PE', {
      timeZone: 'America/Lima', day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
    });
  }

  rolReporte(rol: string): string {
    const normalizado = rol.toUpperCase();
    if (normalizado.includes('VETER')) return 'Veterinario';
    if (normalizado.includes('ADMIN')) return 'Administrador';
    if (normalizado.includes('CLIENT') || normalizado.includes('PROPIET')) return 'Propietario';
    return rol;
  }

  verificarAutorizacion(): void {
    if (!this.hc?.mascotaId || this.verificandoAutorizacion()) return;
    this.verificandoAutorizacion.set(true);
    this.errorAutorizacion.set(false);
    this.autorizacionService.autorizacion(this.hc.mascotaId).subscribe({
      next: ({ data }) => {
        this.autorizacion.set(data);
        this.verificandoAutorizacion.set(false);
      },
      error: () => {
        this.autorizacion.set(null);
        this.errorAutorizacion.set(true);
        this.verificandoAutorizacion.set(false);
      },
    });
  }

  cerrar(): void {
    this.abierto.set(false);
    if (this.streaming()) {
      this.streamSub?.unsubscribe();
      this.streaming.set(false);
    }
    if (this.reporteActivoId() !== null) {
      this.limpiarReporte();
    }
  }

  cerrarReporte(): void {
    if (this.streaming()) {
      this.streamSub?.unsubscribe();
      this.streaming.set(false);
    }
    this.limpiarReporte();
  }

  private limpiarReporte(): void {
    this.texto.set('');
    this.error.set('');
    this.escenario.set('');
    this.copiado.set(false);
    this.imageQualityIssues.set([]);
    this.estadoProceso.set('');
    this.resultadoModelo.set(null);
    this.evidenciaAnterior.set(false);
    this.advertenciaEvidencia.set(null);
    this.explicacionSeleccionada.set({});
    this.reporteActivoId.set(null);
    this.reporteGuardadoId.set(null);
  }

  copiarTexto(): void {
    navigator.clipboard.writeText(this.texto()).then(() => {
      this.copiado.set(true);
      setTimeout(() => this.copiado.set(false), 2000);
    });
  }

  descargando = signal(false);

  async descargarComoWord(): Promise<void> {
    if (this.descargando()) return;
    this.descargando.set(true);
    try {
      const { Document, Packer, Paragraph, TextRun, HeadingLevel, BorderStyle } = await import('docx');

      const nombre  = this.hc.mascotaNombre ?? 'Paciente';
      const especie = this.hc.especie       ?? '—';
      const raza    = this.hc.raza          ?? '—';
      const sexo    = this.hc.sexo          ?? '—';
      const fecha   = new Date().toLocaleDateString('es-PE', { day: '2-digit', month: 'long', year: 'numeric' });

      const encabezado: InstanceType<typeof Paragraph>[] = [
        new Paragraph({
          text: 'Síntesis clínica asistida por IA',
          heading: HeadingLevel.HEADING_1,
          spacing: { after: 120 },
        }),
        new Paragraph({
          children: [
            new TextRun({ text: 'Paciente: ', bold: true }),
            new TextRun({ text: nombre }),
            new TextRun({ text: '   •   ', color: 'AAAAAA' }),
            new TextRun({ text: 'Especie: ', bold: true }),
            new TextRun({ text: especie }),
            new TextRun({ text: '   •   ', color: 'AAAAAA' }),
            new TextRun({ text: 'Raza: ', bold: true }),
            new TextRun({ text: raza }),
          ],
          spacing: { after: 60 },
        }),
        new Paragraph({
          children: [
            new TextRun({ text: 'Sexo: ', bold: true }),
            new TextRun({ text: sexo }),
            new TextRun({ text: '   •   ', color: 'AAAAAA' }),
            new TextRun({ text: 'Fecha de análisis: ', bold: true }),
            new TextRun({ text: fecha }),
            ...(this.escenario() ? [
              new TextRun({ text: '   •   ', color: 'AAAAAA' }),
              new TextRun({ text: 'Tipo de análisis: ', bold: true }),
              new TextRun({ text: this.escenarioLabel }),
            ] : []),
          ],
          spacing: { after: 200 },
        }),
        new Paragraph({
          border: { bottom: { color: 'CCCCCC', space: 1, style: BorderStyle.SINGLE, size: 4 } },
          spacing: { after: 240 },
        }),
      ];

      const contenido: InstanceType<typeof Paragraph>[] = [];
      for (const rawLine of this.texto().split('\n')) {
        const line = rawLine.replace(/\r$/, '');
        if (line.startsWith('## ')) {
          contenido.push(new Paragraph({
            text: line.slice(3).trim(),
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 240, after: 80 },
          }));
        } else if (line.startsWith('### ')) {
          contenido.push(new Paragraph({
            text: line.slice(4).trim(),
            heading: HeadingLevel.HEADING_3,
            spacing: { before: 160, after: 60 },
          }));
        } else if (line.startsWith('- ') || line.startsWith('* ')) {
          contenido.push(new Paragraph({
            bullet: { level: 0 },
            children: this.parseLine(line.slice(2), TextRun),
            spacing: { after: 40 },
          }));
        } else if (line.trim() === '') {
          contenido.push(new Paragraph({ text: '', spacing: { after: 80 } }));
        } else {
          contenido.push(new Paragraph({
            children: this.parseLine(line, TextRun),
            spacing: { after: 80 },
          }));
        }
      }

      const pie = new Paragraph({
        children: [new TextRun({
          text: 'Este análisis es orientativo y generado por inteligencia artificial. '
              + 'No reemplaza el criterio clínico del médico veterinario ni constituye un diagnóstico definitivo.',
          italics: true,
          color: '999999',
          size: 18,
        })],
        border: { top: { color: 'CCCCCC', space: 1, style: BorderStyle.SINGLE, size: 4 } },
        spacing: { before: 240 },
      });

      const doc = new Document({
        sections: [{
          properties: {
            page: { margin: { top: 1440, right: 1080, bottom: 1440, left: 1080 } },
          },
          children: [...encabezado, ...contenido, pie],
        }],
      });

      const blob = await Packer.toBlob(doc);
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement('a');
      a.href     = url;
      a.download = `sintesis_clinica_ia_${nombre.replace(/\s+/g, '_')}.docx`;
      a.click();
      URL.revokeObjectURL(url);
      this.auditLogService.registrarDescarga('SINTESIS_CLINICA_IA_WORD', nombre).subscribe();
    } finally {
      this.descargando.set(false);
    }
  }

  private parseLine(text: string, TextRun: any): any[] {
    const parts: any[] = [];
    const regex = /\*\*(.+?)\*\*/g;
    let last = 0;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(text)) !== null) {
      if (m.index > last) parts.push(new TextRun({ text: text.slice(last, m.index) }));
      parts.push(new TextRun({ text: m[1], bold: true }));
      last = m.index + m[0].length;
    }
    if (last < text.length) parts.push(new TextRun({ text: text.slice(last) }));
    return parts.length ? parts : [new TextRun({ text: ' ' })];
  }

  async analizar(): Promise<void> {
    if (!this.todasConsultas.length || !this.autorizacion()?.autorizada) return;

    this.streamSub?.unsubscribe();
    this.analizando.set(true);
    this.streaming.set(false);
    this.texto.set('');
    this.error.set(null);
    this.escenario.set('');
    this.imageQualityIssues.set([]);
    this.estadoProceso.set('');
    this.evidenciaAnterior.set(!!this.resultadoModelo());
    this.advertenciaEvidencia.set(null);
    this.recibioResultadoModelo = false;
    this.reporteActivoId.set(null);
    this.reporteGuardadoId.set(null);

    let formData: FormData;
    try {
      formData = await this.buildFormData();
    } catch {
      this.error.set('No se pudieron cargar los archivos de la consulta.');
      this.analizando.set(false);
      return;
    }

    this.streaming.set(true);
    this.analizando.set(false);

    this.streamSub = this.iaService.analizarStream(formData).subscribe({
      next: evt => {
        if (evt.type === 'status') this.estadoProceso.set(evt.stage);
        if (evt.type === 'meta') {
          this.escenario.set(evt.escenario);
          if (evt.image_quality && !evt.image_quality.parece_radiografia) {
            this.imageQualityIssues.set(evt.image_quality.issues ?? []);
          }
        }
        if (evt.type === 'model_result') {
          const { type: _type, ...resultado } = evt;
          this.resultadoModelo.set(resultado);
          this.recibioResultadoModelo = true;
          this.evidenciaAnterior.set(false);
          this.explicacionSeleccionada.set(Object.fromEntries(
            resultado.radiographs
              .filter(radio => this.explicacionesDe(radio).length)
              .map(radio => [this.claveRadiografia(radio), this.explicacionesDe(radio)[0].class_name])
          ));
        }
        if (evt.type === 'chunk')  this.texto.update(t => t + evt.text);
        if (evt.type === 'error')  this.error.set(evt.message || 'El asistente de IA no pudo responder. Inténtalo nuevamente.');
        if (evt.type === 'done')   this.estadoProceso.set('');
      },
      error: (err) => {
        this.streaming.set(false);
        this.estadoProceso.set('');
        if (esErrorDeAutorizacionIa(err)) {
          const actual = this.autorizacion();
          if (actual) this.autorizacion.set({ ...actual, autorizada: false, fecha: null, canal: null });
          return;
        }
        if (this.resultadoModelo() && this.tieneRadiografia) {
          this.advertenciaEvidencia.set(
            'La nueva ejecución no terminó. Se conserva la última evidencia radiográfica completa disponible.'
          );
        }
        this.error.set('No se pudo conectar con el asistente de IA. Inténtalo nuevamente.');
      },
      complete: () => {
        this.streaming.set(false);
        this.estadoProceso.set('');
        if (this.tieneRadiografia && !this.recibioResultadoModelo) {
          this.advertenciaEvidencia.set(
            'Esta ejecución no devolvió evidencia radiográfica nueva. Se conserva el resultado anterior para no perder información.'
          );
        }
        if (!this.texto() && !this.error()) {
          this.error.set('El asistente de IA no devolvió respuesta. Inténtalo nuevamente.');
        }
      },
    });
  }

  private async buildFormData(): Promise<FormData> {
    const fd = new FormData();
    const consultas = this.todasConsultas;
    fd.append('mascotaId', String(this.hc.mascotaId));

    const edadMeses = this.hc.edadAproximadaMeses ?? 0;
    const edadStr   = edadMeses >= 12
      ? `${Math.floor(edadMeses / 12)} año(s)${edadMeses % 12 ? ` y ${edadMeses % 12} mes(es)` : ''}`
      : `${edadMeses} mes(es)`;

    const historialCompleto = consultas.map((uc, i) => [
      `=== CONSULTA ${i + 1} | FECHA: ${this.formatFechaLarga(uc.fechaConsulta)} ===`,
      uc.motivoConsulta,
      uc.anamnesis      ? `Anamnesis: ${uc.anamnesis}` : '',
      uc.examenFisico   ? `Examen físico: ${uc.examenFisico}` : '',
      uc.observaciones  ? `Observaciones: ${uc.observaciones}` : '',
      uc.pesoEnConsulta ? `Peso: ${uc.pesoEnConsulta} kg` : '',
      uc.temperatura    ? `Temperatura: ${uc.temperatura}°C` : '',
      uc.diagnosticos.length   ? `Diagnósticos: ${uc.diagnosticos.map(d => d.nombre).join(', ')}` : '',
      uc.prescripciones.length ? `Medicación: ${uc.prescripciones.map(p => `${p.medicamento} ${p.dosis}`).join(', ')}` : '',
    ].filter(Boolean).join('\n')).join('\n\n');

    fd.append('motivo_consulta', historialCompleto);
    fd.append('especie', this.hc.especie ?? 'Perro');
    fd.append('edad',    edadStr);
    if (this.hc.mascotaNombre) fd.append('nombre_paciente', this.hc.mascotaNombre);
    if (this.hc.sexo) fd.append('sexo', this.hc.sexo);

    const conPeso = consultas.find(c => c.pesoEnConsulta);
    if (conPeso?.pesoEnConsulta) fd.append('peso', `${conPeso.pesoEnConsulta} kg`);

    const contextoArchivos: Record<string, unknown>[] = [];
    for (const { consulta, archivo } of this.archivosLabConConsulta) {
      const consultaId = consulta.id;
      const file = await this.fetchAsFile(consultaId, archivo);
      fd.append('archivo_hemograma', file, file.name);
      contextoArchivos.push(this.contextoDeArchivo('archivo_hemograma', consulta, archivo));
    }
    for (const { consulta, archivo } of this.archivosRadioConConsulta) {
      const consultaId = consulta.id;
      const file = await this.fetchAsFile(consultaId, archivo);
      fd.append('archivo_radiografia', file, file.name);
      contextoArchivos.push(this.contextoDeArchivo('archivo_radiografia', consulta, archivo));
    }
    fd.append('contexto_archivos', JSON.stringify(contextoArchivos));

    return fd;
  }

  private get archivosLabConConsulta(): { consulta: ConsultaResumen; archivo: ArchivoClinico }[] {
    return this.todasConsultas.flatMap(c =>
      c.archivos.filter(a => a.tipo === 'LABORATORIO').map(archivo => ({ consulta: c, archivo }))
    );
  }

  private get archivosRadioConConsulta(): { consulta: ConsultaResumen; archivo: ArchivoClinico }[] {
    return this.todasConsultas.flatMap(c =>
      c.archivos.filter(a => a.tipo === 'RADIOGRAFIA').map(archivo => ({ consulta: c, archivo }))
    );
  }

  private contextoDeArchivo(field: string, consulta: ConsultaResumen, archivo: ArchivoClinico) {
    return {
      field,
      consulta_id: consulta.id,
      consulta_fecha: consulta.fechaConsulta,
      consulta_motivo: consulta.motivoConsulta,
      archivo_id: archivo.id,
      filename: archivo.nombre,
      descripcion: archivo.descripcion ?? null,
      fecha_carga: archivo.fechaCarga,
    };
  }

  private async fetchAsFile(consultaId: number, archivo: ArchivoClinico): Promise<File> {
    const key = `${consultaId}:${archivo.id}`;
    const existente = this.archivoCache.get(key);
    if (existente) return existente;

    const carga = firstValueFrom(this.hcService.obtenerContenidoArchivo(consultaId, archivo.id))
      .then(blob => new File([blob], archivo.nombre, {
        type: archivo.tipoMime ?? blob.type ?? 'application/octet-stream',
      }))
      .catch(error => {
        this.archivoCache.delete(key);
        throw error;
      });
    this.archivoCache.set(key, carga);
    return carga;
  }

  formatFecha(fecha: string): string {
    return formatearFechaClinica(fecha);
  }

  private formatFechaLarga(fecha: string): string {
    if (!fecha) return 'fecha desconocida';
    return formatearFechaClinica(fecha, { day: '2-digit', month: 'long', year: 'numeric' });
  }
}
