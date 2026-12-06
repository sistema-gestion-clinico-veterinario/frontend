import { ChangeDetectionStrategy, Component, OnInit, inject, signal, computed } from '@angular/core';

import { Router, RouterModule } from '@angular/router';
import { AuthStore } from '../../../store/auth.store';
import { CitaService } from '../../../core/services/cita.service';
import { ProfileService } from '../../../core/services/profile.service';
import { HistoriaClinicaService } from '../../../core/services/historia-clinica.service';
import { LoadingStore } from '../../../store/loading.store';
import { ToastModule } from 'primeng/toast';
import { MessageService } from 'primeng/api';
import { catchError, finalize, forkJoin, of } from 'rxjs';
import { DashboardCitasCalendarComponent } from '../../dashboard/citas-calendar/citas-calendar.component';
import { VetIconComponent } from '../../../shared/components/vet-icon/vet-icon.component';
import { VetIlustracionComponent } from '../../../shared/components/vet-ilustracion/vet-ilustracion.component';

@Component({
  selector: 'app-employee-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [RouterModule, ToastModule, DashboardCitasCalendarComponent, VetIconComponent, VetIlustracionComponent],
  providers: [MessageService],
  templateUrl: './employee-dashboard.component.html',
  styleUrls: ['./employee-dashboard.component.scss']
})
export class EmployeeDashboardComponent implements OnInit {
  private authStore = inject(AuthStore);
  private citaService = inject(CitaService);
  private profileService = inject(ProfileService);
  private hcService = inject(HistoriaClinicaService);
  private loadingStore = inject(LoadingStore);
  private router = inject(Router);
  private messageService = inject(MessageService);

  userName = this.authStore.nombreCompleto() ?? '';
  companyName = this.authStore.companyName() ?? '';
  empleadoId = this.authStore.empleadoId();

  get activeCompanyId(): number | undefined {
    return this.authStore.companyId() ?? undefined;
  }

  canViewCitas(): boolean {
    return this.authStore.hasAccess('VISTA_CITAS_AGENDA', 'leer');
  }

  readonly today = new Date();

  // Signals for holding loaded data
  todayAppointments = signal<any[]>([]);
  horariosList = signal<any[]>([]);

  ngOnInit() {
    this.loadDashboardData();
  }

  get userInitials(): string {
    return (this.userName ?? '')
      .split(' ')
      .slice(0, 2)
      .map(n => n[0] ?? '')
      .join('')
      .toUpperCase();
  }

  get dayGreeting(): string {
    const h = new Date().getHours();
    return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
  }

  get rolePrincipal(): string {
    return (this.authStore.activeRoleName() ?? 'Empleado').replace(/^ROLE_/, '').replaceAll('_', ' ');
  }

  get roleBadgeClass(): string {
    return 'bg-slate-100 text-slate-600 border border-slate-200';
  }

  // Today's shifts computed property (puede haber más de un turno el mismo día)
  todayShifts = computed(() => {
    const schedules = this.horariosList();
    if (!schedules || schedules.length === 0) return [];

    const todayStr = this.today.toISOString().split('T')[0];
    return schedules
      .filter(h => h.fecha && h.activo && (h.fecha.startsWith(todayStr) || h.fecha === todayStr))
      .sort((a, b) => a.horaInicio.localeCompare(b.horaInicio))
      .map(h => `${h.horaInicio.substring(0, 5)} - ${h.horaFin.substring(0, 5)}`);
  });

  // KPIs computed properties
  totalCitasCount = computed(() => this.todayAppointments().length);

  completedCitasCount = computed(() => 
    this.todayAppointments().filter(c => c.estado === 'ATENDIDA').length
  );

  pendingCitasCount = computed(() => 
    this.todayAppointments().filter(c => 
      c.estado === 'PENDIENTE' || c.estado === 'PROGRAMADA' || c.estado === 'REPROGRAMADA'
    ).length
  );

  inProgressCitasCount = computed(() => 
    this.todayAppointments().filter(c => c.estado === 'EN_PROCESO').length
  );

  loadDashboardData() {
    this.loadingStore.show();

    const todayStr = this.toDateStr(this.today);
    const profileRequest = this.profileService.getProfile().pipe(
      catchError(() => {
        this.messageService.add({ severity: 'error', summary: 'Error', detail: 'No se pudo cargar el horario de turnos.' });
        return of(null);
      })
    );

    const appointmentsRequest = this.empleadoId
      ? this.citaService.listar(undefined, todayStr, undefined, this.empleadoId, 0, 100).pipe(
        catchError(() => {
          this.messageService.add({ severity: 'error', summary: 'Error', detail: 'No se pudieron recuperar las citas de hoy.' });
          return of(null);
        })
      )
      : of(null);

    forkJoin({ profile: profileRequest, appointments: appointmentsRequest })
      .pipe(finalize(() => this.loadingStore.hide()))
      .subscribe(({ profile, appointments }) => {
        this.horariosList.set(profile?.data?.horarios ?? []);

        const content = appointments?.data?.content ?? [];
        const sorted = [...content].sort(
          (a, b) => new Date(a.fechaHoraInicio).getTime() - new Date(b.fechaHoraInicio).getTime()
        );
        this.todayAppointments.set(sorted);
      });
  }

  canIniciar(cita: any): boolean {
    if (!cita?.fechaHoraInicio) return false;
    const ahora = Date.now();
    const inicio = new Date(cita.fechaHoraInicio).getTime();
    const minutosRestantes = (inicio - ahora) / 60000;
    return minutosRestantes <= 60;
  }

  tiempoParaIniciar(cita: any): string {
    if (!cita?.fechaHoraInicio) return '';
    const ahora = Date.now();
    const inicio = new Date(cita.fechaHoraInicio).getTime();
    const mins = Math.ceil((inicio - ahora) / 60000);
    if (mins <= 60) return '';
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return h > 0 ? `Disponible en ${h}h ${m}min` : `Disponible en ${m} min`;
  }

  iniciarAtencion(cita: any) {
    if (!this.canIniciar(cita)) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Muy pronto',
        detail: `Solo puedes iniciar la atención dentro de la hora previa a la cita. ${this.tiempoParaIniciar(cita)}`
      });
      return;
    }
    this.loadingStore.show();
    this.citaService.iniciarAtencion(cita.id).subscribe({
      next: (res) => {
        const esConsultaClinica = cita.requiereConsultaClinica !== false;
        this.messageService.add({
          severity: 'success',
          summary: 'Listo',
          detail: esConsultaClinica ? 'Consulta iniciada con éxito.' : 'Servicio iniciado con éxito.'
        });
        this.loadingStore.hide();
        if (cita.tipoControlPreventivo) {
          this.irACartillaPreventiva(cita);
        } else if (esConsultaClinica && res.data) {
          this.router.navigate(['/historias-clinicas/consulta', res.data], { queryParams: { returnUrl: '/employee/dashboard' } });
        } else {
          this.loadDashboardData();
        }
      },
      error: (err) => {
        this.messageService.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'Error al iniciar la atención.' });
        this.loadingStore.hide();
      }
    });
  }

  irACartillaPreventiva(cita: any) {
    this.router.navigate(['/historias-clinicas/cartilla'], {
      queryParams: {
        petId: cita.mascotaId,
        modo: cita.tipoControlPreventivo,
        citaId: cita.id,
        servicioId: cita.servicioId,
        controlId: cita.controlPreventivoIds?.[0],
        returnUrl: '/employee/dashboard'
      }
    });
  }

  finalizarServicio(cita: any) {
    this.loadingStore.show();
    this.citaService.finalizarServicio(cita.id).subscribe({
      next: () => {
        this.messageService.add({ severity: 'success', summary: 'Servicio completado', detail: 'El servicio quedó registrado en el historial de la mascota.' });
        this.loadingStore.hide();
        this.loadDashboardData();
      },
      error: (err) => {
        this.messageService.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'No se pudo finalizar el servicio.' });
        this.loadingStore.hide();
      }
    });
  }

  verHistorialClinico(cita: any) {
    this.hcService.getPorMascota(cita.mascotaId).subscribe({
      next: (res) => this.router.navigate(['/historias-clinicas/mascota', res.data.numeroHc], { queryParams: { returnUrl: '/employee/dashboard' } }),
      error: () => this.messageService.add({ severity: 'error', summary: 'Error', detail: 'No se encontró la historia clínica de esta mascota.' })
    });
  }

  formatTime(dateStr: string): string {
    if (!dateStr) return '';
    try {
      const d = new Date(dateStr);
      const h = d.getHours();
      const m = d.getMinutes();
      return `${h < 10 ? '0' + h : h}:${m < 10 ? '0' + m : m}`;
    } catch {
      return '';
    }
  }

  formatDate(d: Date): string {
    return d.toLocaleDateString('es-PE', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
    });
  }

  private toDateStr(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }


  get quickActions(): { label: string; icon: string; route: string; colorClass: string; permission?: string }[] {
    const list = [
      {
        label: 'Mi Horario',
        icon: 'pi pi-clock text-xl',
        route: '/mi-horario',
        colorClass: 'bg-emerald-50 text-emerald-700 border-emerald-100 hover:bg-emerald-100/50'
      },
      {
        label: 'Historias Clínicas',
        icon: 'pi pi-book text-xl',
        route: '/historias-clinicas',
        colorClass: 'bg-indigo-50 text-indigo-700 border-indigo-100 hover:bg-blue-100/50',
        permission: 'VISTA_HISTORIAS'
      },
      {
        label: 'Mascotas',
        icon: 'pi pi-heart-fill text-xl',
        route: '/mascotas',
        colorClass: 'bg-pink-50 text-pink-700 border-pink-100 hover:bg-pink-100/50',
        permission: 'VISTA_MASCOTAS'
      },
      {
        label: 'Agenda de Citas',
        icon: 'pi pi-calendar text-xl',
        route: '/citas/agenda',
        colorClass: 'bg-blue-50 text-blue-700 border-blue-100 hover:bg-blue-100/50',
        permission: 'VISTA_CITAS_AGENDA'
      }
    ];

    return list.filter(act => !act.permission || this.authStore.hasAccess(act.permission, 'leer'));
  }
}
