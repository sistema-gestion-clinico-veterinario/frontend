import { Component, HostListener, OnInit, OnDestroy, inject, signal, computed, ViewChild, ElementRef } from '@angular/core';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ToastModule } from 'primeng/toast';
import { DialogModule } from 'primeng/dialog';
import { SkeletonModule } from 'primeng/skeleton';
import { MessageService } from 'primeng/api';
import { Router, RouterLink } from '@angular/router';
import { ProfileService } from '../../core/services/profile.service';
import { MediaService } from '../../core/services/media.service';
import { ProfileResponse } from '../../models/response/profile-response';
import { HorarioEmpleadoResponse } from '../../models/response/horario-empleado-response';
import { LoadingStore } from '../../store/loading.store';
import { AuthStore } from '../../store/auth.store';
import { InputFilterDirective } from '../../core/directives/input-filter.directive';
import { noLeadingTrailingSpaceValidator } from '../../core/validators/no-leading-trailing-space.validator';
import { textContentValidator } from '../../core/validators/text-content.validator';
import { normalizeText } from '../../core/utils/normalize-text.util';
import { AuthService } from '../../core/services/auth.service';
import { LegalService } from '../../core/services/legal.service';
import { LegalAcceptanceDTO } from '../../models/legal/legal.model';
import { PendientesPrivacidadService } from '../../core/services/pendientes-privacidad.service';
import { VetIlustracionComponent } from '../../shared/components/vet-ilustracion/vet-ilustracion.component';
import { CloseAccountCardComponent } from './close-account/close-account-card.component';
import { CancelarDatosCardComponent } from './cancelar-datos/cancelar-datos-card.component';
import { DocumentoLegalComponent } from '../../shared/components/documento-legal/documento-legal.component';
import { PrivacidadService } from '../../core/services/privacidad.service';
import {
  FINALIDAD_RECORDATORIOS as RECORDATORIOS,
  FINALIDAD_USO_IA as USO_IA
} from '../../core/constants/privacidad.constants';
import { AvisoPublico, ConsentimientoEstado } from '../../models/privacy/privacidad.model';
import { CompanyComplianceService } from '../../core/services/company-compliance.service';
import { ThemePreference, ThemeService } from '../../core/services/theme.service';
import { ControlModoAhorroComponent } from '../../shared/components/control-modo-ahorro/control-modo-ahorro.component';
import { VetIconComponent } from '../../shared/components/vet-icon/vet-icon.component';
import { ActivableDirective } from '../../core/directives/activable.directive';

interface HorarioResumen {
  diaSemana: string;
  horaInicio: string;
  horaFin: string;
  rangoFechas: string;
  totalFechas: number;
}

interface HorarioDiaGrupo {
  diaSemana: string;
  label: string;
  bloques: { horaInicio: string; horaFin: string; rangoFechas: string; totalFechas: number }[];
}

const DIAS_SEMANA_ORDEN = ['LUNES', 'MARTES', 'MIERCOLES', 'JUEVES', 'VIERNES', 'SABADO', 'DOMINGO'];

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [ActivableDirective, VetIconComponent, VetIlustracionComponent, CommonModule, ReactiveFormsModule, RouterLink, ToastModule, DialogModule, SkeletonModule, InputFilterDirective, CloseAccountCardComponent, CancelarDatosCardComponent, DocumentoLegalComponent, ControlModoAhorroComponent],
  providers: [MessageService],
  templateUrl: './profile.component.html',
  styleUrls: ['./profile.component.scss']
})
export class ProfileComponent implements OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly profileService = inject(ProfileService);
  private readonly mediaService = inject(MediaService);
  private readonly messageService = inject(MessageService);
  private readonly authStore = inject(AuthStore);
  private readonly authService = inject(AuthService);
  private readonly legalService = inject(LegalService);
  private readonly privacidadService = inject(PrivacidadService);
  private readonly pendientesPrivacidad = inject(PendientesPrivacidadService);
  private readonly complianceService = inject(CompanyComplianceService);
  private readonly router = inject(Router);
  private readonly sanitizer = inject(DomSanitizer);
  readonly loadingStore = inject(LoadingStore);
  readonly theme = inject(ThemeService);

  readonly themeOptions: ReadonlyArray<{
    value: ThemePreference;
    label: string;
    description: string;
    icon: string;
  }> = [
    { value: 'light', label: 'Claro', description: 'Fondo claro', icon: 'pi pi-sun' },
    { value: 'dark', label: 'Oscuro', description: 'Reduce el brillo', icon: 'pi pi-moon' },
    { value: 'system', label: 'Sistema', description: 'Usa tu dispositivo', icon: 'pi pi-desktop' }
  ];

  @ViewChild('fileInput') fileInput!: ElementRef<HTMLInputElement>;

  profile = signal<ProfileResponse | null>(null);
  editMode = signal(false);
  uploadingPhoto = signal(false);
  previewUrl = signal<string | null>(null);
  selectedFile = signal<File | null>(null);
  mostrarHorario = signal(false);
  cargando = signal(true);
  showEmailChangeModal = signal(false);
  requestingEmailChange = signal(false);
  legalAcceptances = signal<LegalAcceptanceDTO[]>([]);
  avisoPrivacidad = signal<AvisoPublico | null>(null);
  estadoPrivacidad = signal<ConsentimientoEstado | null>(null);
  actualizandoPrivacidad = signal(false);
  derechosDatosDisponibles = signal(true);
  readonly safePreviewUrl = computed(() => {
    const url = this.previewUrl();
    return url ? this.sanitizer.bypassSecurityTrustUrl(url) : null;
  });

  form: FormGroup = this.fb.group({
    nombre:        ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80), Validators.pattern(/^[a-zA-ZáéíóúÁÉÍÓÚüÜñÑ\s]+$/), noLeadingTrailingSpaceValidator()]],
    apellido:      ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80), Validators.pattern(/^[a-zA-ZáéíóúÁÉÍÓÚüÜñÑ\s]+$/), noLeadingTrailingSpaceValidator()]],
    telefono:      ['', [Validators.pattern(/^\d{9}$/)]],
    direccion:     ['', [Validators.maxLength(200), noLeadingTrailingSpaceValidator(), textContentValidator()]],
    observaciones: ['', [Validators.maxLength(500), noLeadingTrailingSpaceValidator(), textContentValidator()]],
    fotoUrl:       ['', [Validators.maxLength(500)]]
  });

  emailChangeForm: FormGroup = this.fb.group({
    newEmail: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    confirmEmail: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    currentPassword: ['', [Validators.required, Validators.maxLength(72)]],
    codigo: ['', [Validators.maxLength(20)]]
  });
  readonly pideCodigoDeVerificacion = signal(false);

  ngOnInit() {
    this.loadProfile();
    this.loadLegalAcceptances();
    this.complianceService.actualesDeMiClinica().subscribe({
      next: ({ data }) => {
        const aviso = data.find(c => c.control === 'AVISO_PRIVACIDAD');
        const derechos = data.find(c => c.control === 'DERECHOS_DATOS');
        this.derechosDatosDisponibles.set(!!derechos?.gestionadoPorSoftvet);
        if (aviso?.gestionadoPorSoftvet) this.loadPrivacy();
      },
      error: () => this.loadPrivacy()
    });
  }

  loadPrivacy() {
    this.privacidadService.avisoVigente().subscribe({
      next: ({ data }) => {
        this.avisoPrivacidad.set(data ?? null);
        if (!data) return;
        this.privacidadService.miEstado().subscribe({
          next: ({ data: estado }) => {
            this.estadoPrivacidad.set(estado);
            this.irAPrivacidadSiSeLaPidieron();
          },
          error: () => this.estadoPrivacidad.set(null)
        });
      },
      error: () => {
        this.avisoPrivacidad.set(null);
        this.estadoPrivacidad.set(null);
      }
    });
  }

  private irAPrivacidadSiSeLaPidieron(): void {
    if (this.router.parseUrl(this.router.url).fragment !== 'privacidad') return;
    let intentos = 0;
    const desplazar = () => {
      const bloque = document.getElementById('privacidad');
      if (bloque) {
        bloque.scrollIntoView({ block: 'start' });
        setTimeout(() => bloque.scrollIntoView({ block: 'start' }), 400);
      } else if (intentos++ < 20) {
        requestAnimationFrame(desplazar);
      }
    };
    requestAnimationFrame(desplazar);
  }

  registrarLecturaAviso() {
    if (this.actualizandoPrivacidad()) return;
    this.actualizandoPrivacidad.set(true);
    this.privacidadService.leiElAviso().subscribe({
      next: ({ data }) => {
        this.estadoPrivacidad.set(data);
        this.actualizandoPrivacidad.set(false);
        this.pendientesPrivacidad.refrescar();
        this.messageService.add({ severity: 'success', summary: 'Lectura registrada', detail: 'Guardamos la versión del aviso que leíste.' });
      },
      error: (err) => this.privacyError(err)
    });
  }

  decidirRecordatorios(otorgar: boolean) {
    if (this.actualizandoPrivacidad()) return;
    this.actualizandoPrivacidad.set(true);
    this.privacidadService.decidir(RECORDATORIOS, otorgar,
      otorgar ? undefined : 'Revocación solicitada por el titular desde su portal').subscribe({
      next: ({ data }) => {
        this.estadoPrivacidad.set(data);
        this.actualizandoPrivacidad.set(false);
        this.messageService.add({
          severity: 'success',
          summary: 'Preferencia actualizada',
          detail: otorgar ? 'Recibirás recordatorios preventivos.' : 'Ya no recibirás recordatorios preventivos.'
        });
      },
      error: (err) => this.privacyError(err)
    });
  }

  decidirIa(otorgar: boolean) {
    if (this.actualizandoPrivacidad()) return;
    this.actualizandoPrivacidad.set(true);
    this.privacidadService.decidir(USO_IA, otorgar,
      otorgar ? undefined : 'Revocación solicitada por el titular desde su portal').subscribe({
      next: ({ data }) => {
        this.estadoPrivacidad.set(data);
        this.actualizandoPrivacidad.set(false);
        this.pendientesPrivacidad.refrescar();
        this.messageService.add({
          severity: 'success',
          summary: 'Preferencia actualizada',
          detail: otorgar
            ? 'Autorizaste el uso de inteligencia artificial con los datos clínicos de tus mascotas.'
            : 'La clínica ya no usará inteligencia artificial con los datos clínicos de tus mascotas.'
        });
      },
      error: (err) => this.privacyError(err)
    });
  }

  estadoIa(): 'OTORGADO' | 'RETIRADO' | 'SIN_REGISTRO' {
    return this.estadoPrivacidad()?.finalidades.find(f => f.codigo === USO_IA)?.estado ?? 'SIN_REGISTRO';
  }

  estadoRecordatorios(): 'OTORGADO' | 'RETIRADO' | 'SIN_REGISTRO' {
    return this.estadoPrivacidad()?.finalidades.find(f => f.codigo === RECORDATORIOS)?.estado ?? 'SIN_REGISTRO';
  }

  iaDisponible(): boolean {
    return this.estadoPrivacidad()?.finalidades.some(f => f.codigo === USO_IA) ?? false;
  }

  recordatoriosDisponibles(): boolean {
    return this.estadoPrivacidad()?.finalidades.some(f => f.codigo === RECORDATORIOS) ?? false;
  }

  private privacyError(err: any) {
    this.actualizandoPrivacidad.set(false);
    this.messageService.add({
      severity: 'error',
      summary: 'No se pudo actualizar tu privacidad',
      detail: err?.error?.message ?? 'Inténtalo nuevamente.'
    });
  }

  loadLegalAcceptances() {
    this.legalService.getMyAcceptances().subscribe({
      next: ({ data }) => this.legalAcceptances.set(data ?? []),
      error: () => this.legalAcceptances.set([])
    });
  }

  legalLabel(tipo: LegalAcceptanceDTO['tipo']): string {
    return tipo === 'TERMINOS_Y_CONDICIONES' ? 'Términos y Condiciones' : 'Política de privacidad de la plataforma';
  }

  loadProfile() {
    this.cargando.set(true);
    this.loadingStore.show();
    this.profileService.getProfile().subscribe({
      next: (res) => {
        this.profile.set(res.data);
        this.patchForm(res.data);
        this.loadingStore.hide();
        this.cargando.set(false);
      },
      error: () => {
        this.messageService.add({ severity: 'error', summary: 'Error', detail: 'No se pudo cargar el perfil' });
        this.loadingStore.hide();
        this.cargando.set(false);
      }
    });
  }

  patchForm(p: ProfileResponse) {
    this.form.patchValue({
      nombre:      p.nombre ?? '',
      apellido:    p.apellido ?? '',
      telefono:    p.telefono ?? '',
      direccion:   p.direccion ?? '',
      observaciones: p.observaciones ?? '',
      fotoUrl:     p.fotoUrl ?? ''
    });
    this.previewUrl.set(this.mediaService.resolveUrl(p.fotoUrl));
  }

  toggleEdit() {
    if (!this.canModifyProfile) return;
    if (this.editMode()) {
      const p = this.profile();
      if (p) this.patchForm(p);
    }
    this.editMode.update(v => !v);
  }

  triggerFileInput() {
    this.fileInput.nativeElement.click();
  }

  onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      this.messageService.add({ severity: 'warn', summary: 'Formato no válido', detail: 'Solo se permiten imágenes JPG, PNG o WEBP' });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      this.messageService.add({ severity: 'warn', summary: 'Archivo muy grande', detail: 'El tamaño máximo permitido es 5 MB' });
      return;
    }

    if (this.previewUrl() && this.previewUrl()!.startsWith('blob:')) {
      URL.revokeObjectURL(this.previewUrl()!);
    }
    this.selectedFile.set(file);
    this.previewUrl.set(URL.createObjectURL(file));
    input.value = '';
  }

  ngOnDestroy() {
    if (this.previewUrl() && this.previewUrl()!.startsWith('blob:')) {
      URL.revokeObjectURL(this.previewUrl()!);
    }
  }

  save() {
    if (!this.canModifyProfile) {
      this.editMode.set(false);
      this.messageService.add({ severity: 'warn', summary: 'Sin permiso', detail: 'No tienes permiso para editar tu perfil' });
      return;
    }

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.messageService.add({ severity: 'warn', summary: 'Campos inválidos', detail: 'Revisa los campos del formulario' });
      return;
    }

    const doSave = (fotoUrl?: string) => {
      this.loadingStore.show();
      const raw = this.form.value;
      const payload = {
        ...raw,
        nombre:        normalizeText(raw.nombre),
        apellido:      normalizeText(raw.apellido),
        telefono:      raw.telefono?.trim(),
        direccion:     normalizeText(raw.direccion),
        observaciones: normalizeText(raw.observaciones)
      };
      if (fotoUrl) payload.fotoUrl = fotoUrl;

      this.profileService.updateProfile(payload).subscribe({
        next: (res) => {
          this.profile.set(res.data);
          this.patchForm(res.data);
          this.editMode.set(false);
          this.messageService.add({ severity: 'success', summary: 'Perfil actualizado', detail: 'Tus datos han sido guardados correctamente' });
          this.loadingStore.hide();
        },
        error: (err) => {
          this.messageService.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'No se pudo actualizar el perfil' });
          this.loadingStore.hide();
        }
      });
    };

    const file = this.selectedFile();
    if (file) {
      this.uploadingPhoto.set(true);
      this.mediaService.upload(file).subscribe({
        next: (url) => {
          this.selectedFile.set(null);
          this.uploadingPhoto.set(false);
          doSave(url);
        },
        error: (err) => {
          this.uploadingPhoto.set(false);
          this.messageService.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'No se pudo subir la imagen' });
        }
      });
    } else {
      doSave();
    }
  }

  get roleLabel(): string {
    const roles = this.profile()?.roles ?? [];
    return roles.map(role => role.replace(/^ROLE_/, '').replaceAll('_', ' ')).join(', ');
  }

  get roleIcon(): string {
    const rol = this.roleLabel.toUpperCase();
    if (rol.includes('VETERINARIO')) return 'estetoscopio';
    if (rol.includes('ADMIN')) return 'escudo';
    if (rol.includes('APODERADO') || rol.includes('PROPIETARIO')) return 'huella';
    return 'usuario';
  }

  get userInitials(): string {
    const p = this.profile();
    if (!p) return '?';
    return `${p.nombre?.charAt(0) ?? ''}${p.apellido?.charAt(0) ?? ''}`.toUpperCase();
  }

  isInvalid(field: string): boolean {
    const c = this.form.get(field);
    return !!(c?.invalid && c?.touched);
  }

  get canModifyProfile(): boolean {
    return this.authStore.hasAccess('VISTA_PROFILE', 'modificar');
  }

  openEmailChange() {
    this.emailChangeForm.reset();
    this.fijarCodigoDeVerificacion(this.authStore.isSuperAdmin());
    this.showEmailChangeModal.set(true);
  }

  private fijarCodigoDeVerificacion(obligatorio: boolean): void {
    this.pideCodigoDeVerificacion.set(obligatorio);
    const control = this.emailChangeForm.get('codigo');
    control?.setValidators(obligatorio
      ? [Validators.required, Validators.maxLength(20)]
      : [Validators.maxLength(20)]);
    control?.updateValueAndValidity({ emitEvent: false });
  }

  requestEmailChange() {
    if (this.emailChangeForm.invalid) {
      this.emailChangeForm.markAllAsTouched();
      return;
    }
    const { newEmail, confirmEmail, currentPassword, codigo } = this.emailChangeForm.getRawValue();
    if (newEmail.trim().toLowerCase() !== confirmEmail.trim().toLowerCase()) {
      this.messageService.add({ severity: 'warn', summary: 'Revisa los correos', detail: 'Los correos nuevos no coinciden' });
      return;
    }

    this.requestingEmailChange.set(true);
    const codigoDeVerificacion = this.pideCodigoDeVerificacion() ? String(codigo ?? '').trim() : undefined;
    this.authService.requestEmailChange(currentPassword, newEmail.trim().toLowerCase(), codigoDeVerificacion).subscribe({
      next: () => {
        this.requestingEmailChange.set(false);
        this.showEmailChangeModal.set(false);
        this.messageService.add({
          severity: 'success',
          summary: 'Confirmaciones enviadas',
          detail: 'Confirma la operación desde tu correo actual y desde el nuevo.'
        });
      },
      error: (err) => {
        this.requestingEmailChange.set(false);
        const detalle: string = err.error?.message || 'Inténtalo nuevamente';
        this.emailChangeForm.get('codigo')?.setValue('', { emitEvent: false });
        if (!this.pideCodigoDeVerificacion() && /código de verificación/i.test(detalle)) {
          this.fijarCodigoDeVerificacion(true);
        }
        this.messageService.add({ severity: 'error', summary: 'No se pudo solicitar el cambio', detail: detalle });
      }
    });
  }

  private readonly diaActual = signal(this.claveDeHoy());

  @HostListener('document:visibilitychange')
  actualizarDiaActual(): void {
    this.diaActual.set(this.claveDeHoy());
  }

  readonly horariosResumen = computed<HorarioResumen[]>(() => {
    this.diaActual();
    const horarios = this.profile()?.horarios?.filter(h => h.activo !== false) ?? [];
    return this.buildHorarioResumen(horarios).filter(h => this.estaVigente(h));
  });

  readonly semanaCompleta = computed<HorarioDiaGrupo[]>(() => {
    const resumen = this.horariosResumen();
    const groups = new Map<string, HorarioDiaGrupo>();

    for (const h of resumen) {
      if (!groups.has(h.diaSemana)) {
        groups.set(h.diaSemana, { diaSemana: h.diaSemana, label: this.formatDiaSemana(h.diaSemana), bloques: [] });
      }
      groups.get(h.diaSemana)!.bloques.push({
        horaInicio: h.horaInicio,
        horaFin: h.horaFin,
        rangoFechas: h.rangoFechas,
        totalFechas: h.totalFechas
      });
    }

    return DIAS_SEMANA_ORDEN.map(dia =>
      groups.get(dia) ?? { diaSemana: dia, label: this.formatDiaSemana(dia), bloques: [] }
    );
  });

  readonly diaDeHoy = computed<HorarioDiaGrupo>(() => {
    this.diaActual();
    const nombres = ['DOMINGO', 'LUNES', 'MARTES', 'MIERCOLES', 'JUEVES', 'VIERNES', 'SABADO'];
    const dia = nombres[new Date().getDay()];
    return this.semanaCompleta().find(d => d.diaSemana === dia) ?? { diaSemana: dia, label: this.formatDiaSemana(dia), bloques: [] };
  });

  readonly turnosHoy = computed<string[]>(() => {
    this.diaActual();
    const ahora = new Date();
    const fechaHoy = `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, '0')}-${String(ahora.getDate()).padStart(2, '0')}`;
    const dias = ['DOMINGO', 'LUNES', 'MARTES', 'MIERCOLES', 'JUEVES', 'VIERNES', 'SABADO'];
    const diaHoy = dias[ahora.getDay()];

    const turnos = (this.profile()?.horarios ?? [])
      .filter(horario => horario.activo !== false)
      .filter(horario => {
        const fecha = horario.fecha ? String(horario.fecha).substring(0, 10) : null;
        return fecha ? fecha === fechaHoy : horario.diaSemana === diaHoy;
      })
      .sort((a, b) => (a.horaInicio ?? '').localeCompare(b.horaInicio ?? ''))
      .map(horario => {
        const inicio = this.formatHora(horario.horaInicio);
        const fin = this.formatHora(horario.horaFin);
        return inicio && fin ? `${inicio} – ${fin}` : '';
      })
      .filter((turno): turno is string => turno.length > 0);

    return Array.from(new Set(turnos));
  });

  readonly gridHorario = computed<{ hora: string; dias: boolean[] }[]>(() => {
    const bloquesPorDia = new Map<string, { inicio: number; fin: number }[]>();
    for (const h of this.horariosResumen()) {
      if (!bloquesPorDia.has(h.diaSemana)) bloquesPorDia.set(h.diaSemana, []);
      bloquesPorDia.get(h.diaSemana)!.push({
        inicio: parseInt(h.horaInicio.split(':')[0], 10),
        fin: parseInt(h.horaFin.split(':')[0], 10)
      });
    }
    let minHora = 24, maxHora = 0;
    for (const bloques of bloquesPorDia.values()) {
      for (const b of bloques) {
        if (b.inicio < minHora) minHora = b.inicio;
        if (b.fin > maxHora) maxHora = b.fin;
      }
    }
    if (minHora >= maxHora) return [];
    const filas: { hora: string; dias: boolean[] }[] = [];
    for (let h = minHora; h < maxHora; h++) {
      const horaInicio = `${String(h).padStart(2, '0')}:00`;
      const horaFin = `${String(h + 1).padStart(2, '0')}:00`;
      const dias = DIAS_SEMANA_ORDEN.map(dia => {
        const bloques = bloquesPorDia.get(dia) ?? [];
        return bloques.some(b => h >= b.inicio && h < b.fin);
      });
      filas.push({ hora: `${horaInicio} – ${horaFin}`, dias });
    }
    return filas;
  });

  fechaInicioSemana(): string {
    const hoy = new Date();
    const dia = hoy.getDay();
    const diff = dia === 0 ? 6 : dia - 1;
    const inicio = new Date(hoy);
    inicio.setDate(hoy.getDate() - diff);
    return this.formatFechaCorta(inicio.toISOString().substring(0, 10));
  }

  fechaFinSemana(): string {
    const hoy = new Date();
    const dia = hoy.getDay();
    const diff = dia === 0 ? 0 : 7 - dia;
    const fin = new Date(hoy);
    fin.setDate(hoy.getDate() + diff);
    return this.formatFechaCorta(fin.toISOString().substring(0, 10));
  }

  esHoy(colIndex: number): boolean {
    const hoy = new Date().getDay();
    const map = [1, 2, 3, 4, 5, 6, 0];
    return map[colIndex] === hoy;
  }

  formatDiaSemana(dia: string): string {
    const labels: Record<string, string> = {
      LUNES: 'Lunes',
      MARTES: 'Martes',
      MIERCOLES: 'Miércoles',
      JUEVES: 'Jueves',
      VIERNES: 'Viernes',
      SABADO: 'Sábado',
      DOMINGO: 'Domingo'
    };
    return labels[dia] ?? dia;
  }

  private buildHorarioResumen(horarios: HorarioEmpleadoResponse[]): HorarioResumen[] {
    const groups = new Map<string, {
      diaSemana: string;
      horaInicio: string;
      horaFin: string;
      fechas: Set<string>;
    }>();

    for (const horario of horarios) {
      const horaInicio = this.formatHora(horario.horaInicio);
      const horaFin = this.formatHora(horario.horaFin);
      const key = `${horario.diaSemana}|${horaInicio}|${horaFin}`;
      const current = groups.get(key) ?? {
        diaSemana: horario.diaSemana,
        horaInicio,
        horaFin,
        fechas: new Set<string>()
      };

      if (horario.fecha) {
        current.fechas.add(String(horario.fecha).substring(0, 10));
      }

      groups.set(key, current);
    }

    const order = ['LUNES', 'MARTES', 'MIERCOLES', 'JUEVES', 'VIERNES', 'SABADO', 'DOMINGO'];
    return Array.from(groups.values())
      .sort((a, b) => {
        const dayCmp = order.indexOf(a.diaSemana) - order.indexOf(b.diaSemana);
        if (dayCmp !== 0) return dayCmp;
        return a.horaInicio.localeCompare(b.horaInicio);
      })
      .map(group => {
        const fechas = Array.from(group.fechas).sort();
        return {
          diaSemana: group.diaSemana,
          horaInicio: group.horaInicio,
          horaFin: group.horaFin,
          rangoFechas: this.formatRangoFechas(fechas),
          totalFechas: fechas.length
        };
      });
  }

  private claveDeHoy(): string {
    const ahora = new Date();
    return `${ahora.getFullYear()}-${ahora.getMonth() + 1}-${ahora.getDate()}`;
  }

  private formatHora(hora: string): string {
    return hora?.substring(0, 5) ?? '';
  }

  private formatRangoFechas(fechas: string[]): string {
    if (fechas.length === 0) return 'Horario recurrente';
    if (fechas.length === 1) return `Fecha: ${this.formatFechaCorta(fechas[0])}`;
    return `${this.formatFechaCorta(fechas[0])} - ${this.formatFechaCorta(fechas[fechas.length - 1])}`;
  }

  private formatFechaCorta(fecha: string): string {
    const [year, month, day] = fecha.split('-');
    if (!year || !month || !day) return fecha;
    return `${day}/${month}/${year}`;
  }

  private estaVigente(h: HorarioResumen): boolean {
    if (h.rangoFechas === 'Horario recurrente') return true;
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    const inicioSemana = new Date(hoy);
    inicioSemana.setDate(hoy.getDate() - hoy.getDay() + 1);
    const finSemana = new Date(inicioSemana);
    finSemana.setDate(inicioSemana.getDate() + 6);
    let fechaInicio: string | null = null;
    let fechaFin: string | null = null;
    if (h.rangoFechas.startsWith('Fecha:')) {
      const f = h.rangoFechas.replace('Fecha: ', '').split('/').reverse().join('-');
      fechaInicio = f;
      fechaFin = f;
    } else if (h.rangoFechas.includes(' - ')) {
      const parts = h.rangoFechas.split(' - ');
      fechaInicio = parts[0].split('/').reverse().join('-');
      fechaFin = parts[1].split('/').reverse().join('-');
    }
    if (!fechaInicio || !fechaFin) return true;
    const [yi, mi, di] = fechaInicio.split('-').map(Number);
    const [yf, mf, df] = fechaFin.split('-').map(Number);
    const inicio = new Date(yi, mi - 1, di);
    const fin = new Date(yf, mf - 1, df);
    return fin >= inicioSemana && inicio <= finSemana;
  }
}
