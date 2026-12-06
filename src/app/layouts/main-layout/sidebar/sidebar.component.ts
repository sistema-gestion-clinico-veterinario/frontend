
import { ChangeDetectionStrategy, Component, DestroyRef, HostListener, OnInit, inject, input, computed, signal, output } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthStore } from '../../../store/auth.store';
import { MenuItemDTO, MenuStructureDTO } from '../../../models/response/auth-login-response.model';
import { RouteMapperService } from '../../../core/services/route-mapper.service';
import { MediaService } from '../../../core/services/media.service';
import { AuthService } from '../../../core/services/auth.service';
import { SessionService } from '../../../core/services/session.service';
import { CompanyComplianceService } from '../../../core/services/company-compliance.service';
import { GuidedTourService } from '../../../core/services/guided-tour.service';
import { SkeletonModule } from 'primeng/skeleton';
import { VetIconComponent } from '../../../shared/components/vet-icon/vet-icon.component';
import { VetIconNombre } from '../../../shared/components/vet-icon/vet-icon.registry';
import { EMPTY, catchError, switchMap } from 'rxjs';
import { sondeoVisible } from '../../../core/utils/sondeo-visible';
import {
  SOFTVET_LOGO_URL,
  SOFTVET_SIDEBAR_NAME,
  SOFTVET_SIDEBAR_SUBTITLE
} from '../../../core/constants/branding.constants';

interface MenuItemWithRuta extends MenuItemDTO {
  ruta: string;
}

interface MenuSection extends MenuStructureDTO {
  vistas: MenuItemWithRuta[];
}

@Component({
  selector: 'app-sidebar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [RouterLink, RouterLinkActive, SkeletonModule, VetIconComponent],
  templateUrl: './sidebar.component.html'
})
export class SidebarComponent implements OnInit {
  collapsed = input(false);
  toggleSidebar = output<void>();
  navigate = output<void>();

  private authStore = inject(AuthStore);
  private router = inject(Router);
  private routeMapper = inject(RouteMapperService);
  private mediaService = inject(MediaService);
  private authService = inject(AuthService);
  private sessionService = inject(SessionService);
  private complianceService = inject(CompanyComplianceService);
  private destroyRef = inject(DestroyRef);
  readonly guidedTour = inject(GuidedTourService);
  private iaHabilitada = signal(true);
  readonly solicitudesCumplimientoActivas = signal(0);

  esVistaSolicitudesCumplimiento(vista: MenuItemDTO): boolean {
    return vista.codigo === 'VISTA_SOLICITUDES_CUMPLIMIENTO';
  }

  ngOnInit(): void {
    this.guidedTour.initialize();
    if (this.authStore.isSuperAdmin()) {
      sondeoVisible(5 * 60 * 1000, { inmediato: true }).pipe(
        switchMap(() => this.complianceService.contarSolicitudesActivas().pipe(catchError(() => EMPTY))),
        takeUntilDestroyed(this.destroyRef)
      ).subscribe(respuesta => this.solicitudesCumplimientoActivas.set(respuesta.data ?? 0));
      return;
    }
    this.complianceService.actualesDeMiClinica().subscribe({
      next: respuesta => this.iaHabilitada.set(
        !!respuesta.data.find(control => control.control === 'USO_IA')?.habilitado
      )
    });
  }

  startGuide(): void {
    if (this.collapsed()) {
      this.toggleSidebar.emit();
      window.setTimeout(() => this.guidedTour.start(), 240);
      return;
    }
    this.guidedTour.start();
  }

  @HostListener('window:softvet-tour-reveal-menu', ['$event'])
  revealTourMenu(event: Event): void {
    const code = (event as CustomEvent<{ code?: string }>).detail?.code;
    if (!code) return;
    const section = this.menuStructure().find(item => item.vistas.some(view => view.codigo === code));
    if (!section || !this.isGrouped(section)) return;
    this.expandedSections.update(state => ({ ...state, [this.sectionKey(section)]: true }));
  }

  expandedSections = signal<Record<string, boolean>>({});
  companyLogoUrl = computed(() => this.authStore.selectedEnterprise()?.logoUrl
    ? this.mediaService.resolveUrl(this.authStore.selectedEnterprise()?.logoUrl)
    : SOFTVET_LOGO_URL);

  userName = computed(() => this.authStore.nombreCompleto() ?? 'Usuario');
  hasCompany = computed(() => Boolean(
    this.authStore.selectedEnterprise()?.name?.trim()
      || this.authStore.companyName()?.trim()
  ));
  companyName = computed(() => {
    const selectedEnterprise = this.authStore.selectedEnterprise();
    if (selectedEnterprise?.name) return selectedEnterprise.name;

    const companyName = this.authStore.companyName();
    if (companyName) return companyName;

    return SOFTVET_SIDEBAR_NAME;
  });
  companySubtitle = computed(() => this.hasCompany() ? null : SOFTVET_SIDEBAR_SUBTITLE);
  loadingEnterprise = computed(() => this.authStore.loadingEnterprise());

  userInitials = computed(() => {
    const name = this.authStore.nombreCompleto() ?? '';
    return name.split(' ').slice(0, 2).map(n => n[0] ?? '').join('').toUpperCase() || 'U';
  });

  userRole = computed(() => {
    return (this.authStore.activeRoleName() ?? '')
      .replace(/^ROLE_/, '')
      .replaceAll('_', ' ');
  });

  private sectionKey(structure: MenuSection): string {
    return structure.ventanaNombre || structure.grupo || 'default';
  }

  toggleSection(structure: MenuSection) {
    const key = this.sectionKey(structure);
    this.expandedSections.update(state => ({ ...state, [key]: !state[key] }));
  }

  isSectionExpanded(structure: MenuSection): boolean {
    const key = this.sectionKey(structure);
    const toggled = this.expandedSections()[key];
    if (toggled !== undefined) return toggled;

    const currentUrl = this.router.url.split('?')[0];
    return structure.vistas.some(vista => {
      const vRuta = vista.ruta.startsWith('/') ? vista.ruta : '/' + vista.ruta;
      const cUrl = currentUrl.startsWith('/') ? currentUrl : '/' + currentUrl;
      return cUrl === vRuta;
    });
  }

  menuStructure = computed(() => {
    const menu = this.authStore.menu() || [];
    const structures: MenuSection[] = [];

    for (const item of menu) {
      const isMenuStructure = (obj: any): obj is MenuStructureDTO =>
        obj && typeof obj === 'object' && 'vistas' in obj && Array.isArray(obj.vistas);

      if (isMenuStructure(item)) {
        const vistasConRuta: MenuItemWithRuta[] = item.vistas
          .filter(v => v.leer !== false && (this.iaHabilitada() || v.codigo !== 'VISTA_LABORATORIO'))
          .flatMap(v => {
            const ruta = this.routeMapper.getRoute(v.codigo);
            return ruta ? [{ ...v, ruta }] : [];
          });

        if (vistasConRuta.length === 0) continue;
        structures.push({ ...item, vistas: vistasConRuta });
      } else {
        const vistaItem = item as MenuItemDTO;
        if (vistaItem.leer === false || (!this.iaHabilitada() && vistaItem.codigo === 'VISTA_LABORATORIO')) continue;
        const ruta = this.routeMapper.getRoute(vistaItem.codigo);
        if (!ruta) continue;
        structures.push({
          ventanaId: undefined,
          ventanaNombre: vistaItem.nombre,
          grupo: vistaItem.grupo,
          orden: vistaItem.orden || 0,
          vistas: [{ ...vistaItem, ruta }]
        });
      }
    }
    return structures.sort((a, b) => (a.orden || 0) - (b.orden || 0));
  });

  sesionCargada = computed(() => this.authStore.activeRoleId() != null);
  cargandoMenu = computed(() => !this.sesionCargada() && this.menuStructure().length === 0);
  sinOpciones = computed(() => this.sesionCargada() && this.menuStructure().length === 0);

  navItemClass(isActive: boolean): string {
    if (this.collapsed()) {
      return isActive
        ? 'mx-auto flex h-10 w-10 items-center justify-center rounded-md bg-blue-100 text-blue-700 transition-colors duration-150'
        : 'mx-auto flex h-10 w-10 items-center justify-center rounded-md text-slate-500 hover:bg-blue-100/70 hover:text-blue-600 transition-colors duration-150';
    }
    return isActive
      ? 'flex min-h-10 items-center rounded-md bg-blue-100 px-3 text-blue-700 transition-colors duration-150'
      : 'flex min-h-10 items-center rounded-md px-3 text-slate-600 hover:bg-blue-100/70 hover:text-blue-600 transition-colors duration-150';
  }

  isGrouped(structure: MenuSection): boolean {
    return structure.presentacion === 'GROUPED'
      || (structure.presentacion == null && structure.vistas.length > 1);
  }

  getIcon(vista: MenuItemWithRuta): string {
    return this.routeMapper.getIcon(vista.codigo);
  }

  getVetIcon(vista: MenuItemWithRuta): VetIconNombre | null {
    return this.routeMapper.getVetIcon(vista.codigo);
  }

  sectionVetIcon(structure: MenuSection): VetIconNombre | null {
    if (structure.ventanaIcono) return null;
    const first = structure.vistas[0];
    return first ? this.getVetIcon(first) : null;
  }

  sectionIcon(structure: MenuSection): string {
    if (structure.ventanaIcono) return `pi ${structure.ventanaIcono}`;
    const first = structure.vistas[0];
    return first ? this.getIcon(first) : 'pi pi-folder';
  }

  logout() {
    // El SlugUrlSerializer conoce el slug actual y lo antepone solo en la
    // barra de direcciones - al cerrar sesion se vuelve a la pantalla de
    // login marcada de la propia empresa, no al fallback generico.
    this.sessionService.logout();
  }
}
