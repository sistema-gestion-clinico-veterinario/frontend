import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { ToastModule } from 'primeng/toast';
import { MessageService } from 'primeng/api';

import { ApoderadoService } from '../../../core/services/apoderado.service';
import { CompanyService } from '../../../core/services/company.service';
import { CompanyBrandingResponse } from '../../../models/response/company-public-response';
import { CompanySlugContext } from '../../../core/services/company-slug-context.service';
import { HistoriaClinicaPdfService } from '../../../core/services/historia-clinica-pdf.service';
import { HistoriaClinicaDetalle } from '../../../models/response/historia-clinica-response';
import { VetIconComponent } from '../../../shared/components/vet-icon/vet-icon.component';

@Component({
  selector: 'app-mi-historial',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [VetIconComponent, CommonModule, ToastModule],
  providers: [MessageService],
  templateUrl: './mi-historial.component.html'
})
export class MiHistorialComponent implements OnInit {
  private readonly route      = inject(ActivatedRoute);
  private readonly apoderado  = inject(ApoderadoService);
  private readonly msgService = inject(MessageService);
  private readonly companyService = inject(CompanyService);
  private readonly slugContext = inject(CompanySlugContext);
  private readonly historiaClinicaPdfService = inject(HistoriaClinicaPdfService);
  private historyRequestId = 0;

  descargandoHistoriaCompleta = signal(false);

  // Mascotas del apoderado (panel izquierdo)
  mascotas        = signal<any[]>([]);
  mascotaActiva   = signal<any | null>(null);
  loadingPets     = signal(true);

  // Historia clínica (panel derecho)
  hc             = signal<HistoriaClinicaDetalle | null>(null);
  consultaActiva = signal<any | null>(null);
  tabActiva      = signal<'clinico' | 'recetas' | 'archivos'>('clinico');
  noTieneHc      = signal<boolean>(false);
  loadingHc      = signal<boolean>(false);
  controlesPendientes = computed(() => (this.hc()?.controlesPreventivos ?? [])
    .filter(control => !['APLICADO', 'CANCELADO', 'SUSPENDIDO_POR_CITA'].includes(control.estado))
    .sort((a, b) => a.fechaRecomendada.localeCompare(b.fechaRecomendada)));
  aplicacionesPreventivas = computed(() => [...(this.hc()?.aplicacionesPreventivas ?? [])]
    .sort((a, b) => b.fechaAplicacion.localeCompare(a.fechaAplicacion)));
  vacunasPendientes = computed(() => this.controlesPendientes()
    .filter(control => control.tipo === 'VACUNACION'));
  desparasitacionesPendientes = computed(() => this.controlesPendientes()
    .filter(control => control.tipo === 'DESPARASITACION'));
  vacunasAplicadas = computed(() => this.aplicacionesPreventivas()
    .filter(aplicacion => aplicacion.tipo === 'VACUNACION'));
  desparasitacionesAplicadas = computed(() => this.aplicacionesPreventivas()
    .filter(aplicacion => aplicacion.tipo === 'DESPARASITACION'));

  filasCartillaVacunacion = computed(() => this.filasCartilla(this.vacunasPendientes(), this.vacunasAplicadas()));
  filasCartillaDesparasitacion = computed(() => this.filasCartilla(this.desparasitacionesPendientes(), this.desparasitacionesAplicadas()));

  private filasCartilla(pendientes: any[], aplicadas: any[]) {
    const filasPendientes = pendientes.map(control => ({
      producto: control.nombreControl,
      fecha: control.fechaRecomendada,
      proxima: null as string | null,
      estado: control.estado,
      aplicada: false
    }));
    const filasAplicadas = aplicadas.map(aplicacion => ({
      producto: aplicacion.nombreControl,
      fecha: aplicacion.fechaAplicacion,
      proxima: aplicacion.fechaProximaAplicacion,
      estado: 'APLICADO',
      aplicada: true
    }));
    return [...filasPendientes, ...filasAplicadas];
  }

  ngOnInit() {
    // Lee mascotaId por URL o query para abrir directamente el historial correcto.
    this.route.queryParamMap.subscribe(queryParams => {
      const queryMascotaId = Number(queryParams.get('mascotaId'));
      const pathMascotaId = Number(this.route.snapshot.paramMap.get('mascotaId'));
      this.cargarMascotas(queryMascotaId || pathMascotaId || null);
    });
  }

  cargarMascotas(preselectedId: number | null) {
    this.loadingPets.set(true);
    this.apoderado.getPortalMascotas().subscribe({
      next: (res: any) => {
        this.mascotas.set(res.data || []);
        this.loadingPets.set(false);
        if (preselectedId) {
          const pre = (res.data || []).find((m: any) => m.id === preselectedId);
          if (pre) this.seleccionarMascota(pre);
        } else if (res.data?.length === 1) {
          // Solo una mascota → la selecciona automáticamente
          this.seleccionarMascota(res.data[0]);
        }
      },
      error: () => {
        this.loadingPets.set(false);
        this.msgService.add({ severity: 'error', summary: 'Error', detail: 'No se pudieron cargar tus mascotas.' });
      }
    });
  }

  seleccionarMascota(mascota: any) {
    if (this.mascotaActiva()?.id === mascota.id) return;
    this.mascotaActiva.set(mascota);
    this.hc.set(null);
    this.noTieneHc.set(false);
    this.consultaActiva.set(null);
    this.cargarHistoria(mascota.id);
  }

  cargarHistoria(mascotaId: number) {
    const requestId = ++this.historyRequestId;
    this.loadingHc.set(true);
    this.apoderado.getPortalMascotaHistoria(mascotaId).subscribe({
      next: (res: any) => {
        if (requestId !== this.historyRequestId) return;
        this.hc.set(res.data);
        if (res.data?.consultas?.length > 0) {
          this.consultaActiva.set(res.data.consultas[0]);
        }
        this.loadingHc.set(false);
      },
      error: (err: any) => {
        if (requestId !== this.historyRequestId) return;
        this.loadingHc.set(false);
        if (err.status === 404) this.noTieneHc.set(true);
        else this.msgService.add({ severity: 'error', summary: 'Error', detail: 'No se pudo cargar la historia clínica.' });
      }
    });
  }

  seleccionarConsulta(consulta: any) {
    this.consultaActiva.set(consulta);
    this.tabActiva.set('clinico');
  }

  async descargarHistoriaCompleta(): Promise<void> {
    const hc = this.hc();
    if (!hc || this.descargandoHistoriaCompleta()) return;
    this.descargandoHistoriaCompleta.set(true);
    try {
      const slug = this.slugContext.slug();
      const branding = slug
        ? await new Promise<CompanyBrandingResponse | null>(resolve => {
            this.companyService.getBrandingBySlug(slug).subscribe({
              next: res => resolve(res.data ?? null),
              error: () => resolve(null)
            });
          })
        : null;
      const logoDataUrl = branding?.logoUrl ? await this.descargarComoDataUrl(branding.logoUrl) : null;
      await this.historiaClinicaPdfService.generarPdf(hc, branding ? { name: branding.name } : null, logoDataUrl);
    } catch {
      this.msgService.add({ severity: 'error', summary: 'Error', detail: 'No se pudo generar el PDF de la historia clínica.' });
    } finally {
      this.descargandoHistoriaCompleta.set(false);
    }
  }

  private async descargarComoDataUrl(url: string): Promise<string | null> {
    try {
      const blob = await fetch(url).then(r => r.blob());
      return await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    } catch {
      return null;
    }
  }

  formatFecha(fecha: string): string {
    if (!fecha) return '—';
    return new Date(fecha).toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  formatFechaHora(fecha: string): string {
    if (!fecha) return '—';
    return new Date(fecha).toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  edadTexto(meses: number | undefined): string {
    if (!meses) return '—';
    if (meses >= 12) { const a = Math.floor(meses / 12); return `${a} año${a > 1 ? 's' : ''}`; }
    return `${meses} mes${meses > 1 ? 'es' : ''}`;
  }

  tipoConsultaLabel(tipo: string): string {
    const map: Record<string, string> = {
      CONSULTA_GENERAL: 'General', URGENCIA: 'Urgencia', CONTROL: 'Control',
      CIRUGIA: 'Cirugía', VACUNACION: 'Vacunación', DESPARASITACION: 'Desparasitación'
    };
    return map[tipo] ?? tipo;
  }

  tipoArchivoLabel(tipo: string): string {
    const map: Record<string, string> = {
      IMAGEN: 'Imagen', PDF: 'PDF', LABORATORIO: 'Laboratorio',
      RADIOGRAFIA: 'Radiografía', ECOGRAFIA: 'Ecografía', OTRO: 'Otro'
    };
    return map[tipo] ?? tipo;
  }

  tipoArchivoBadge(tipo: string): string {
    switch (tipo) {
      case 'RADIOGRAFIA': return 'bg-violet-50 text-violet-700';
      case 'LABORATORIO': return 'bg-amber-50 text-amber-700';
      case 'ECOGRAFIA':   return 'bg-teal-50 text-teal-700';
      case 'PDF':         return 'bg-red-50 text-red-600';
      case 'IMAGEN':      return 'bg-blue-50 text-blue-700';
      default:            return 'bg-slate-100 text-slate-500';
    }
  }

  estadoCartillaLabel(estado: string): string {
    const map: Record<string, string> = {
      APLICADO: 'Aplicada', PROGRAMADO: 'Programada', PROXIMO: 'Próximo',
      PENDIENTE: 'Pendiente', ATRASADO: 'Atrasado'
    };
    return map[estado] ?? estado;
  }

  estadoCartillaBadge(estado: string): string {
    switch (estado) {
      case 'APLICADO':  return 'bg-emerald-50 text-emerald-700 border border-emerald-200';
      case 'ATRASADO':  return 'bg-red-50 text-red-600 border border-red-200';
      case 'PENDIENTE':
      case 'PROXIMO':   return 'bg-amber-50 text-amber-700 border border-amber-200';
      default:          return 'bg-slate-100 text-slate-500 border border-slate-200';
    }
  }

  formatBytes(bytes: number | undefined): string {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
}
