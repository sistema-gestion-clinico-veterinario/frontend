import { Component, OnInit, inject, computed, signal } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { ReactiveFormsModule, FormBuilder, FormGroup, FormArray, Validators, AbstractControl, ValidationErrors } from '@angular/forms';
import { TableModule } from 'primeng/table';
import { MenuModule } from 'primeng/menu';
import { SkeletonModule } from 'primeng/skeleton';
import { Toast } from 'primeng/toast';
import { MessageService, MenuItem } from 'primeng/api';
import { CompanyService } from '../../../core/services/company.service';
import { MediaService } from '../../../core/services/media.service';
import { RoleService } from '../../../core/services/role.service';
import { CompanyListResponse } from '../../../models/response/company-list-response';
import { CompanyDTO, CompanyOperatingHourDTO } from '../../../models/request/company-dto';
import { Role } from '../../../models/response/permission';
import { EmpleadoAfectado, TurnoAfectado } from '../../../models/response/horarios-afectados';
import { AuthStore } from '../../../store/auth.store';
import { HasPermissionDirective } from '../../../core/directives/has-permission.directive';
import { InputFilterDirective } from '../../../core/directives/input-filter.directive';
import { noLeadingTrailingSpaceValidator } from '../../../core/validators/no-leading-trailing-space.validator';
import { lowercaseEmailValidator } from '../../../core/validators/lowercase-email.validator';
import { textContentValidator } from '../../../core/validators/text-content.validator';
import { normalizeText } from '../../../core/utils/normalize-text.util';
import { SOFTVET_BRAND_COLOR } from '../../../core/constants/branding.constants';
import { VetIconComponent } from '../../../shared/components/vet-icon/vet-icon.component';
import { VetIlustracionComponent } from '../../../shared/components/vet-ilustracion/vet-ilustracion.component';
import { ActivableDirective } from '../../../core/directives/activable.directive';

@Component({
  selector: 'app-company',
  standalone: true,
  imports: [ActivableDirective, VetIconComponent, VetIlustracionComponent, 
    CommonModule,
    RouterModule,
    ReactiveFormsModule,
    TableModule,
    MenuModule,
    SkeletonModule,
    Toast,
    HasPermissionDirective,
    InputFilterDirective
  ],
  providers: [MessageService],
  templateUrl: './company.component.html',
  styleUrl: './company.component.scss'
})
export class CompanyComponent implements OnInit {
  private readonly companyActionItemsCache = new WeakMap<CompanyListResponse, MenuItem[]>();
  private readonly fb = inject(FormBuilder);
  private readonly companyService = inject(CompanyService);
  private readonly messageService = inject(MessageService);
  private readonly mediaService = inject(MediaService);
  private readonly roleService = inject(RoleService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly router = inject(Router);
  readonly authStore = inject(AuthStore);

  readonly isSuperAdmin = computed(() => this.authStore.isSuperAdmin());

  readonly mapUrl = computed<SafeResourceUrl>(() => {
    const addr = this.ownCompany()?.address;
    if (!addr) return this.sanitizer.bypassSecurityTrustResourceUrl('');
    return this.sanitizer.bypassSecurityTrustResourceUrl(
      `https://www.google.com/maps?q=${encodeURIComponent(addr)}&output=embed`
    );
  });

  cargando = signal(true);

  companies: CompanyListResponse[] = [];
  ownCompany = signal<CompanyDTO | null>(null);
  loadingOwnCompany = signal(false);
  displayModal: boolean = false;
  isEdit: boolean = false;
  loading: boolean = false;
  totalRecords: number = 0;
  companyPendingStatus: CompanyListResponse | null = null;

  
  displayDetailPanel = signal(false);
  selectedCompanyDetail = signal<CompanyDTO | null>(null);

  confirmDialog = signal<{ title: string; message: string; afectados?: EmpleadoAfectado[]; onConfirm: () => void } | null>(null);

  private static readonly DIA_CORTO: Record<string, string> = {
    LUNES: 'Lun', MARTES: 'Mar', MIERCOLES: 'Mié', JUEVES: 'Jue', VIERNES: 'Vie', SABADO: 'Sáb', DOMINGO: 'Dom'
  };

  textoDelTurno(turno: TurnoAfectado): string {
    const dia = CompanyComponent.DIA_CORTO[turno.diaSemana] ?? turno.diaSemana;
    const horas = `${turno.horaInicio}–${turno.horaFin}`;
    if (turno.motivo === 'CLINICA_CERRADA') return `${dia} ${horas} (cerrado)`;
    return turno.semanal || turno.fechas <= 1 ? `${dia} ${horas}` : `${dia} ${horas} · ${turno.fechas} fechas`;
  }

  companyRoles: Role[] = [];
  loadingRoles = signal(false);

  daysOfWeek = ['LUNES', 'MARTES', 'MIERCOLES', 'JUEVES', 'VIERNES', 'SABADO', 'DOMINGO'];

  sortOperatingHours(hours: CompanyOperatingHourDTO[] | undefined): CompanyOperatingHourDTO[] {
    if (!hours) return [];
    return [...hours].sort(
      (a, b) => this.daysOfWeek.indexOf(a.diaSemana) - this.daysOfWeek.indexOf(b.diaSemana)
    );
  }

  esHoy(dia: string): boolean {
    const hoy = new Date().getDay();
    return this.daysOfWeek.indexOf(dia) === (hoy + 6) % 7;
  }

  roleLabel(nombre: string): string {
    const texto = nombre.replace(/^ROLE_/, '').replaceAll('_', ' ').toLowerCase();
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  }

  roleIcon(nombre: string): string {
    const rol = nombre.toUpperCase();
    if (rol.includes('VETERINARIO')) return 'estetoscopio';
    if (rol.includes('CAJA')) return 'dinero';
    if (rol.includes('ADMIN')) return 'escudo';
    if (rol.includes('APODERADO') || rol.includes('PROPIETARIO')) return 'huella';
    if (rol.includes('RECEPCION')) return 'calendario';
    if (rol.includes('ASISTENTE')) return 'usuarios';
    if (rol.includes('LABORATORIO')) return 'frasco';
    return 'credencial';
  }

  companyForm: FormGroup = this.fb.group({
    id: [null],
    name: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(100), Validators.pattern(/^(?=.*\p{L})[\p{L}\p{N}\s.&,()'-]+$/u), noLeadingTrailingSpaceValidator()]],
    ruc: ['', [Validators.required, Validators.pattern('^(10|20)[0-9]{9}$')]],
    address: ['', [Validators.required, Validators.minLength(5), Validators.maxLength(200), Validators.pattern(/^[a-zA-Z0-9áéíóúÁÉÍÓÚüÜñÑ\s\.,#\-\/°:]+$/), noLeadingTrailingSpaceValidator(), textContentValidator()]],
    phone: ['', [Validators.required, Validators.pattern(/^\d{9}$/)]],
    email: ['', [Validators.required, Validators.email, lowercaseEmailValidator(), Validators.maxLength(100)]],
    hasWebsite: [false],
    website: ['', [Validators.maxLength(200), Validators.pattern(/^$|^(https?:\/\/)?[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(\/\S*)?$/)]],
    description: ['', [Validators.maxLength(500), noLeadingTrailingSpaceValidator(), textContentValidator()]],
    businessHours: ['', [Validators.maxLength(100), textContentValidator({ requireLetter: false })]],
    logoUrl: ['', [Validators.maxLength(500), Validators.pattern(/^$|^https?:\/\/[^\s<>]+$/)]],
    slug: ['', [
      Validators.required,
      Validators.maxLength(100),
      Validators.pattern(/^[a-z0-9]+(-[a-z0-9]+)*$/)
    ]],
    colorPrimario: [SOFTVET_BRAND_COLOR, [Validators.pattern(/^#[0-9a-fA-F]{6}$/)]],
    modoAccesoPropietario: ['PORTAL_POR_DEFECTO', Validators.required],
    operatingHours: this.fb.array([])
  });


  readonly currentOrigin = window.location.origin;

  private slugTouchedManually = false;

  originalSlug: string | null = null;
  originalOwnerPortalMode: CompanyDTO['modoAccesoPropietario'] = undefined;

  private slugify(value: string): string {
    return value
      .toLowerCase()
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  onSlugInput() {
    this.slugTouchedManually = true;
  }

  loginUrlFor(slug: string | null | undefined): string {
    return slug ? `${this.currentOrigin}/${slug}/login` : '';
  }

  copyLoginUrl(slug: string | null | undefined) {
    const url = this.loginUrlFor(slug);
    if (!url) return;
    navigator.clipboard.writeText(url).then(() => {
      this.messageService.add({ severity: 'success', summary: 'Copiado', detail: 'Enlace de acceso copiado' });
    });
  }

  get operatingHours() {
    return this.companyForm.get('operatingHours') as FormArray;
  }

  private initOperatingHours() {
    this.operatingHours.clear();
    this.daysOfWeek.forEach(day => {
      this.operatingHours.push(this.fb.group({
        diaSemana: [day],
        openingTime: ['08:00', Validators.required],
        closingTime: ['18:00', Validators.required],
        isOpen: [true]
      }, { validators: this.rangoHorarioValidator }));
    });
  }

  ngOnInit() {
    if (this.isSuperAdmin()) {
      this.loadCompanies();
    } else {
      this.loadOwnCompany();
      const companyId = this.authStore.companyId();
      if (companyId) this.loadCompanyRoles(companyId);
    }

    this.companyForm.get('name')?.valueChanges.subscribe(name => {
      if (this.slugTouchedManually || !name) return;
      this.companyForm.get('slug')?.setValue(this.slugify(name), { emitEvent: false });
    });
  }

  loadCompanies(event: any = { first: 0, rows: 10 }) {
    const page = event.first / event.rows;
    this.loading = true;
    this.cargando.set(true);
    this.companyService.listar(page, event.rows).subscribe({
      next: (res) => {
        this.companies = res.data.content;
        this.totalRecords = res.data?.page?.totalElements ?? res.data?.totalElements ?? 0;
        this.loading = false;
        this.cargando.set(false);
      },
      error: () => {
        this.messageService.add({ severity: 'error', summary: 'Error', detail: 'No se pudieron cargar las empresas' });
        this.loading = false;
        this.cargando.set(false);
      }
    });
  }

  loadOwnCompany() {
    this.loadingOwnCompany.set(true);
    this.cargando.set(true);
    const companyId = this.authStore.companyId();
    if (!companyId) {
      this.messageService.add({ severity: 'warn', summary: 'Sin empresa', detail: 'No se encontró una empresa asociada a tu cuenta' });
      this.loadingOwnCompany.set(false);
      this.cargando.set(false);
      return;
    }
    this.companyService.getById(companyId).subscribe({
      next: (res) => {
        this.ownCompany.set(res.data);
        this.loadingOwnCompany.set(false);
        this.cargando.set(false);
      },
      error: () => {
        this.messageService.add({ severity: 'error', summary: 'Error', detail: 'No se pudo cargar la información de tu empresa' });
        this.loadingOwnCompany.set(false);
        this.cargando.set(false);
      }
    });
  }

  private loadCompanyRoles(companyId: number) {
    this.loadingRoles.set(true);
    this.roleService.listarPorEmpresa(companyId).subscribe({
      next: (res) => {
        this.companyRoles = res.data;
        this.loadingRoles.set(false);
      },
      error: () => this.loadingRoles.set(false)
    });
  }

  viewCompanyDetail(company: CompanyListResponse) {
    this.companyService.getById(company.id).subscribe({
      next: (res) => {
        this.selectedCompanyDetail.set(res.data);
        this.displayDetailPanel.set(true);
      },
      error: () => {
        this.messageService.add({ severity: 'error', summary: 'Error', detail: 'No se pudo cargar la información de la empresa' });
      }
    });
  }

  companyActionItems(company: CompanyListResponse): MenuItem[] {
    const cached = this.companyActionItemsCache.get(company);
    if (cached) return cached;

    const canModify = this.authStore.hasAccess('VISTA_COMPANY', 'modificar');
    const items: MenuItem[] = [
      {
        label: 'Ver información',
        icon: 'pi pi-eye',
        command: () => this.viewCompanyDetail(company)
      }
    ];
    items.push({
      label: 'Cumplimiento y funcionalidades',
      icon: 'pi pi-shield',
      command: () => this.router.navigate(['/admin/company', company.id, 'compliance'])
    });
    if (canModify) {
      items.push({
        label: 'Editar',
        icon: 'pi pi-pencil',
        command: () => this.editCompany(company)
      });
      items.push({
        separator: true
      });
      items.push({
        label: company.activo ? 'Desactivar' : 'Activar',
        icon: company.activo ? 'pi pi-lock' : 'pi pi-lock-open',
        styleClass: company.activo ? 'text-red-500' : 'text-green-600',
        command: () => this.confirmToggleActivo(company)
      });
    }
    this.companyActionItemsCache.set(company, items);
    return items;
  }

  openEditOwnCompany() {
    if (!this.ownCompany()?.id) return;
    this.editCompany({ id: this.ownCompany()!.id } as CompanyListResponse);
  }


  private aplicarPermisoDelSlug(): void {
    const slug = this.companyForm.get('slug');
    if (this.isSuperAdmin()) {
      slug?.enable({ emitEvent: false });
    } else {
      slug?.disable({ emitEvent: false });
    }
  }

  openNew() {
    this.companyForm.get('slug')?.enable({ emitEvent: false });
    this.companyForm.reset({
      colorPrimario: SOFTVET_BRAND_COLOR,
      modoAccesoPropietario: 'PORTAL_POR_DEFECTO'
    });
    this.initOperatingHours();
    this.slugTouchedManually = false;
    this.originalSlug = null;
    this.originalOwnerPortalMode = undefined;
    this.isEdit = false;
    this.displayModal = true;
  }

  editCompany(company: CompanyListResponse) {
    this.isEdit = true;
    this.loading = true;
    this.slugTouchedManually = true;
    this.companyService.getById(company.id).subscribe({
      next: (res) => {
        const data = res.data;
        this.originalSlug = data.slug || null;
        this.originalOwnerPortalMode = data.modoAccesoPropietario ?? 'PORTAL_POR_DEFECTO';
        this.companyForm.patchValue({
          ...data,
          colorPrimario: data.colorPrimario || SOFTVET_BRAND_COLOR,
          modoAccesoPropietario: data.modoAccesoPropietario || 'PORTAL_POR_DEFECTO',
          hasWebsite: !!data.website
        });
        this.aplicarPermisoDelSlug();
        
        this.operatingHours.clear();
        if (data.operatingHours && data.operatingHours.length > 0) {
          const sorted = [...data.operatingHours].sort(
            (a, b) => this.daysOfWeek.indexOf(a.diaSemana) - this.daysOfWeek.indexOf(b.diaSemana)
          );
          sorted.forEach((h: CompanyOperatingHourDTO) => {
            this.operatingHours.push(this.fb.group({
              diaSemana: [h.diaSemana],
              openingTime: [h.openingTime],
              closingTime: [h.closingTime],
              isOpen: [h.isOpen]
            }, { validators: this.rangoHorarioValidator }));
          });
        } else {
          this.initOperatingHours();
        }

        this.displayModal = true;
        this.loading = false;
      },
      error: () => {
        this.messageService.add({ severity: 'error', summary: 'Error', detail: 'No se pudo cargar la información de la empresa' });
        this.loading = false;
      }
    });
  }

  saveCompany() {
    if (this.companyForm.invalid) {
      this.companyForm.markAllAsTouched();
      this.messageService.add({ severity: 'warn', summary: 'Formulario inválido', detail: 'Revisa los campos resaltados en rojo.' });
      return;
    }

    // getRawValue incluye la URL aunque esté bloqueada: el servidor la exige y, si no cambia, la acepta tal cual.
    const formValue = this.companyForm.getRawValue();

    // La subida del logo (si aplica) se hace recien al confirmar, no antes -
    // el dialogo de confirmacion debe aparecer de inmediato al enviar el
    // formulario, sin un preloader intermedio.
    const desactivaPortal = this.isEdit
      && this.originalOwnerPortalMode !== 'SOLO_GESTION_INTERNA'
      && formValue.modoAccesoPropietario === 'SOLO_GESTION_INTERNA';
    const reactivaAccesoParaTodos = this.isEdit
      && this.originalOwnerPortalMode === 'SOLO_GESTION_INTERNA'
      && formValue.modoAccesoPropietario === 'PORTAL_POR_DEFECTO';
    const reactivaPortalOpcional = this.isEdit
      && this.originalOwnerPortalMode === 'SOLO_GESTION_INTERNA'
      && formValue.modoAccesoPropietario === 'PORTAL_OPCIONAL';
    const portalMessage = desactivaPortal
      ? ' Se cerrarán las sesiones de todos los propietarios y se cancelarán sus accesos pendientes. Sus datos e historiales no se eliminarán.'
      : reactivaAccesoParaTodos
        ? ' El portal volverá a estar disponible y se reactivarán automáticamente los propietarios que ya tengan credenciales válidas. No se enviarán correos de invitación.'
        : reactivaPortalOpcional
          ? ' El portal volverá a estar disponible, pero el acceso de cada propietario se habilitará de forma individual.'
          : '';
    const abrirConfirmacion = (afectados?: EmpleadoAfectado[]) => this.confirmDialog.set({
      title: this.isEdit ? '¿Actualizar empresa?' : '¿Registrar empresa?',
      message: `Se ${this.isEdit ? 'actualizarán los datos de' : 'registrará una nueva'} la empresa "${normalizeText(formValue.name)}".${portalMessage} ¿Deseas continuar?`,
      afectados: afectados?.length ? afectados : undefined,
      onConfirm: () => this.confirmSaveCompany(formValue)
    });

    if (!this.isEdit || !formValue.id) {
      abrirConfirmacion();
      return;
    }
    this.companyService.horariosAfectados(formValue.id, formValue.operatingHours ?? []).subscribe({
      next: (res) => abrirConfirmacion(res.data?.empleados),
      error: () => abrirConfirmacion()
    });
  }

  private async confirmSaveCompany(formValue: any) {
    this.loading = true;
    let logoUrl = formValue.logoUrl;

    const logo = this.logoFile();
    if (logo) {
      try {
        logoUrl = await new Promise<string>((resolve, reject) => {
          this.mediaService.uploadLogo(logo.file).subscribe({ next: resolve, error: reject });
        });
      } catch (err: any) {
        this.loading = false;
        this.confirmDialog.set(null);
        this.messageService.add({ severity: 'error', summary: 'Error', detail: err?.error?.message || 'No se pudo subir el logo' });
        return;
      }
    }

    const companyData: CompanyDTO = {
      ...formValue,
      name:          normalizeText(formValue.name),
      address:       normalizeText(formValue.address),
      email:         formValue.email?.trim(),
      description:   normalizeText(formValue.description),
      businessHours: normalizeText(formValue.businessHours),
      logoUrl: logoUrl || '',
      website: formValue.hasWebsite && formValue.website
        ? (formValue.website.trim().startsWith('http') ? formValue.website.trim() : `https://${formValue.website.trim()}`)
        : ''
    };

    const request = this.isEdit
      ? this.companyService.updateCompany(companyData)
      : this.companyService.saveCompany(companyData);

    request.subscribe({
      next: (response) => {
        this.confirmDialog.set(null);
        this.logoFile.set(null);
        const current = this.authStore.selectedEnterprise();
        const savedCompanyId = response.data?.id ?? companyData.id ?? current?.establishmentId;
        const shouldRefreshBrand = !this.isSuperAdmin()
          || (!!current && current.establishmentId === savedCompanyId);
        if (shouldRefreshBrand && savedCompanyId) {
          this.authStore.setSelectedEnterprise({
            establishmentId: savedCompanyId,
            name: response.data?.name ?? current?.name ?? formValue.name ?? '',
            logoUrl: response.data?.logoUrl || logoUrl || current?.logoUrl,
            colorPrimario: response.data?.colorPrimario || formValue.colorPrimario || SOFTVET_BRAND_COLOR,
          });
        }
        this.messageService.add({
          severity: 'success',
          summary: 'Éxito',
          detail: this.isEdit ? 'Empresa actualizada' : 'Empresa creada'
        });
        this.displayModal = false;
        this.loading = false;
        if (!this.isEdit && this.isSuperAdmin() && savedCompanyId) {
          this.authStore.setSelectedEnterprise({
            establishmentId: savedCompanyId,
            name: response.data?.name ?? formValue.name ?? '',
            logoUrl: response.data?.logoUrl || logoUrl || undefined,
            colorPrimario: response.data?.colorPrimario || formValue.colorPrimario || SOFTVET_BRAND_COLOR,
          });
          this.router.navigate(['/admin/empleados'], {
            queryParams: { alta: 'administrador-inicial' }
          });
          return;
        }
        if (this.isSuperAdmin()) {
          this.loadCompanies();
        } else {
          this.loadOwnCompany();
        }
      },
      error: (err) => {
        this.confirmDialog.set(null);
        this.loading = false;
        const detail = typeof err?.error?.message === 'string'
          ? err.error.message
          : 'Ocurrió un error al guardar';
        this.messageService.add({ severity: 'error', summary: 'Error', detail });
      }
    });
  }

  cancelConfirm() {
    this.confirmDialog.set(null);
  }

  rangoHorarioValidator(control: AbstractControl): ValidationErrors | null {
    const isOpen = control.get('isOpen')?.value;
    const openingTime = control.get('openingTime')?.value;
    const closingTime = control.get('closingTime')?.value;
    if (!isOpen) return null;
    if (!openingTime || !closingTime) return { horarioIncompleto: true };
    return closingTime > openingTime ? null : { horarioInvalido: true };
  }

  readonly logoFile = signal<{ file: File; preview: string } | null>(null);
  isDragOver = signal(false);

  private processLogoFile(file: File) {
    const validTypes = ['image/png', 'image/jpeg', 'image/webp'];
    const maxSize = 5 * 1024 * 1024;
    if (!validTypes.includes(file.type)) {
      this.messageService.add({ severity: 'error', summary: 'Formato no válido', detail: 'Solo PNG, JPG o WEBP' });
      return;
    }
    if (file.size > maxSize) {
      this.messageService.add({ severity: 'error', summary: 'Archivo muy grande', detail: 'Máximo 5 MB' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      this.logoFile.set({ file, preview: reader.result as string });
    };
    reader.readAsDataURL(file);
  }

  onLogoSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    if (!input.files?.length) return;
    this.processLogoFile(input.files[0]);
    input.value = '';
  }

  onDragOver(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver.set(true);
  }

  onDragLeave(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver.set(false);
  }

  onDrop(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver.set(false);
    if (event.dataTransfer?.files?.length) {
      this.processLogoFile(event.dataTransfer.files[0]);
    }
  }

  removeLogo() {
    this.logoFile.set(null);
    this.companyForm.patchValue({ logoUrl: '' });
  }

  resolveLogoUrl(path: string | null | undefined): string | null {
    return this.mediaService.resolveUrl(path);
  }

  confirmToggleActivo(company: CompanyListResponse) {
    this.companyPendingStatus = company;
  }

  cancelToggleActivo() {
    this.companyPendingStatus = null;
  }

  toggleActivo() {
    const company = this.companyPendingStatus;
    if (!company) return;

    this.companyService.toggleActivo(company.id).subscribe({
      next: (res) => {
        company.activo = res.data.activo;
        this.companyPendingStatus = null;
        this.messageService.add({
          severity: company.activo ? 'success' : 'warn',
          summary: company.activo ? 'Empresa activada' : 'Empresa desactivada',
          detail: `${company.name} fue ${company.activo ? 'activada' : 'desactivada'}. Los usuarios de esta empresa ${company.activo ? 'ya pueden' : 'no pueden'} iniciar sesión.`
        });
      },
      error: (err) => {
        this.companyPendingStatus = null;
        this.messageService.add({ severity: 'error', summary: 'Error', detail: err.error?.message || 'No se pudo cambiar el estado de la empresa' });
      }
    });
  }
}
