import { VetIconComponent } from '../../../shared/components/vet-icon/vet-icon.component';
import { HttpClient, HttpContext } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { BackupHealth, BackupSummary } from '../../../models/backup/backup-execution.model';
import { BackupMonitorService } from '../../../core/services/backup-monitor.service';
import { CompanyComplianceService } from '../../../core/services/company-compliance.service';
import { SKIP_GLOBAL_LOADING } from '../../../core/interceptors/http-context.tokens';
import { AuthStore } from '../../../store/auth.store';

type EstadoCarga = 'cargando' | 'listo' | 'error';
type Tono = 'ok' | 'aviso' | 'critico' | 'neutro';

const ETIQUETA_RESPALDO: Record<BackupHealth, string> = {
  AL_DIA: 'Al día',
  ATENCION: 'Requiere atención',
  CRITICO: 'Crítico',
  SIN_DATOS: 'Sin datos'
};

const TONO_RESPALDO: Record<BackupHealth, Tono> = {
  AL_DIA: 'ok',
  ATENCION: 'aviso',
  CRITICO: 'critico',
  SIN_DATOS: 'neutro'
};

@Component({
  selector: 'app-estado-plataforma',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  imports: [RouterLink, VetIconComponent],
  templateUrl: './estado-plataforma.component.html'
})
export class EstadoPlataformaComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly authStore = inject(AuthStore);
  private readonly respaldos = inject(BackupMonitorService);
  private readonly cumplimiento = inject(CompanyComplianceService);
  private readonly destroyRef = inject(DestroyRef);

  readonly puedeVerRespaldos = computed(() => this.authStore.hasAccess('VISTA_RESPALDOS', 'leer'));
  readonly puedeVerSolicitudes = computed(() => this.authStore.hasAccess('VISTA_SOLICITUDES_CUMPLIMIENTO', 'leer'));

  readonly servicio = signal<{ estado: EstadoCarga; operativo: boolean }>({ estado: 'cargando', operativo: false });
  readonly resumenRespaldo = signal<{ estado: EstadoCarga; datos: BackupSummary | null }>({ estado: 'cargando', datos: null });
  readonly solicitudes = signal<{ estado: EstadoCarga; pendientes: number }>({ estado: 'cargando', pendientes: 0 });

  readonly etiquetaRespaldo = computed(() => {
    const datos = this.resumenRespaldo().datos;
    return datos ? ETIQUETA_RESPALDO[datos.health] : '—';
  });

  readonly tonoRespaldo = computed<Tono>(() => {
    const datos = this.resumenRespaldo().datos;
    return datos ? TONO_RESPALDO[datos.health] : 'neutro';
  });

  readonly detalleRespaldo = computed(() => {
    const datos = this.resumenRespaldo().datos;
    if (!datos) return '';
    if (!datos.lastSuccessAt) return 'Aún no hay un respaldo exitoso';
    const minutos = datos.rpoObservedMinutes;
    if (minutos == null) return 'Último respaldo exitoso registrado';
    const horas = Math.floor(minutos / 60);
    const antigüedad = horas >= 1 ? `hace ${horas} h` : `hace ${minutos} min`;
    return `Último respaldo exitoso ${antigüedad}`;
  });

  ngOnInit(): void {
    const sinCargaGlobal = new HttpContext().set(SKIP_GLOBAL_LOADING, true);

    this.http.get(`${environment.apiUrl}/health`, { context: sinCargaGlobal })
      .pipe(catchError(() => of(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe(respuesta => this.servicio.set({ estado: 'listo', operativo: respuesta !== null }));

    if (this.puedeVerRespaldos()) {
      this.respaldos.summary()
        .pipe(catchError(() => of(null)), takeUntilDestroyed(this.destroyRef))
        .subscribe(respuesta => this.resumenRespaldo.set(
          respuesta?.data ? { estado: 'listo', datos: respuesta.data } : { estado: 'error', datos: null }));
    }

    if (this.puedeVerSolicitudes()) {
      this.cumplimiento.contarSolicitudesActivas()
        .pipe(catchError(() => of(null)), takeUntilDestroyed(this.destroyRef))
        .subscribe(respuesta => this.solicitudes.set(
          respuesta ? { estado: 'listo', pendientes: respuesta.data ?? 0 } : { estado: 'error', pendientes: 0 }));
    }
  }

  clasesTono(tono: Tono): string {
    switch (tono) {
      case 'ok': return 'bg-emerald-50 text-emerald-700 border border-emerald-100';
      case 'aviso': return 'bg-orange-50 text-orange-700 border border-orange-100';
      case 'critico': return 'bg-red-50 text-red-600 border border-red-100';
      default: return 'bg-slate-100 text-slate-500 border border-slate-200';
    }
  }
}
