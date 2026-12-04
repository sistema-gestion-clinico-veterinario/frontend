import { Injectable, OnDestroy, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, finalize, map, of, retry, shareReplay, tap, throwError, timeout, timer } from 'rxjs';
import { AuthLoginData } from '../../models/response/auth-login-response.model';
import { resolveInitialRoute } from '../routing/initial-route';
import { esperaDeReintento, MAXIMO_DE_REINTENTOS, servidorNoDisponible } from '../http/fallo-transitorio';
import { AuthStore, preferencesStorageKey } from '../../store/auth.store';
import { LoadingStore } from '../../store/loading.store';
import { AuthService } from './auth.service';
import { CompanySlugContext } from './company-slug-context.service';
import { ConnectionStatusService } from './connection-status.service';
import { NavigationService } from './navigation.service';

@Injectable({ providedIn: 'root' })
export class SessionService implements OnDestroy {
  private readonly authService = inject(AuthService);
  private readonly authStore = inject(AuthStore);
  private readonly navigationService = inject(NavigationService);
  private readonly slugContext = inject(CompanySlugContext);
  private readonly router = inject(Router);
  private readonly conexion = inject(ConnectionStatusService);
  private readonly loadingStore = inject(LoadingStore);
  private initializationInFlight$: Observable<boolean> | null = null;
  private restauracionAbandonadaPorServidor = false;

  private readonly authChannel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('softvet-auth') : null;
  private closingSession = false;

  readonly logoutError = signal<string | null>(null);
  readonly sessionConflict = signal(false);

  ngOnDestroy(): void {
    if (!this.authChannel) return;
    this.authChannel.onmessage = null;
    this.authChannel.close();
  }

  logout(): void {
    if (this.closingSession) return;
    this.closingSession = true;
    this.logoutError.set(null);
    this.authService.logout().pipe(
      timeout(8000),
      retry({ count: 1, delay: 500 }),
      finalize(() => { this.closingSession = false; })
    ).subscribe({
      next: () => {
        const slug = this.authStore.companySlug();
        this.authStore.logout();
        this.authChannel?.postMessage({ type: 'logout', slug });
        this.router.navigateByUrl('/login', { replaceUrl: true });
      },
      error: () => this.logoutError.set(
        'No se pudo cerrar la sesión. Revisa tu conexión e inténtalo de nuevo; si estás en un equipo compartido, no lo dejes sin cerrar la sesión.')
    });
  }

  closeLocalSession(notice?: string, destino = '/login'): void {
    const slug = this.authStore.companySlug();
    this.authStore.logout();
    this.authChannel?.postMessage({ type: 'logout', slug });
    this.router.navigateByUrl(notice ? `${destino}?authNotice=${notice}` : destino, { replaceUrl: true });
  }

  changeRole(roleId: number): Observable<AuthLoginData> {
    return this.authService.switchRole(roleId).pipe(
      map(({ data }) => data),
      tap(data => {
        this.applyRoleChange(data);
        this.authChannel?.postMessage({ type: 'role-changed' });
      })
    );
  }

  listenForCrossTabEvents(): void {
    if (!this.authChannel) return;
    this.authChannel.onmessage = (event: MessageEvent) => {
      if (this.authStore.sessionStatus() === 'anonymous') return;
      if (event.data?.type === 'logout') {
        const cerrada = (event.data.slug ?? null) as string | null;
        if (cerrada !== (this.authStore.companySlug() ?? null)) return;
        this.authStore.logout();
        this.router.navigateByUrl('/login', { replaceUrl: true });
      } else if (event.data?.type === 'role-changed') {
        this.syncRoleFromServer();
      }
    };
  }
  endForOtherCompanySession(): void {
    this.authStore.logout();
    this.router.navigateByUrl('/login?authNotice=sesion_actualizada', { replaceUrl: true });
  }

  /**
   * Indicio local no sensible de que este navegador tuvo una sesión para la
   * empresa. La autenticación siempre se valida en el servidor; esto solo
   * evita solicitar un refresh inútil en cada visita anónima al login.
   */
  hasLocalSessionHint(expectedSlug?: string | null): boolean {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem(preferencesStorageKey(expectedSlug)) !== null;
  }

  private syncRoleFromServer(): void {
    this.authService.currentSession().subscribe({
      next: ({ data }) => {
        if (data.activeRoleId !== this.authStore.activeRoleId()) this.applyRoleChange(data);
      },
      error: () => {}
    });
  }

  private applyRoleChange(data: AuthLoginData): void {
    this.establish(data, true);
    this.router.navigateByUrl(resolveInitialRoute(data.menu ?? [], data.activeRolePurpose), { replaceUrl: true });
  }

  initialize(expectedSlug?: string | null, platformOnly = false): Observable<boolean> {
    const status = this.authStore.sessionStatus();
    if (status === 'authenticated') {
      if (expectedSlug && this.authStore.companySlug() !== expectedSlug) {
        this.sessionConflict.set(true);
        return of(false);
      }
      if (platformOnly && this.authStore.companySlug()) {
        return of(false);
      }
      return of(true);
    }
    if (status === 'anonymous' || this.restauracionAbandonadaPorServidor) return of(false);
    if (this.initializationInFlight$) return this.initializationInFlight$;

    this.authStore.beginSessionInitialization();
    let reintentando = false;
    let recuperada = false;
    this.initializationInFlight$ = this.authService.refreshToken().pipe(
      retry({
        count: MAXIMO_DE_REINTENTOS,
        delay: (error, intento) => {
          if (!servidorNoDisponible(error)) {
            return throwError(() => error);
          }
          if (!reintentando) {
            reintentando = true;
            this.conexion.reintentoIniciado();
            this.loadingStore.show();
          }
          return timer(esperaDeReintento(error, intento));
        }
      }),
      tap(() => { recuperada = reintentando; }),
      map(({ data }) => {
        if (expectedSlug && (data.companySlug ?? null) !== expectedSlug) {
          this.authStore.logout();
          this.sessionConflict.set(true);
          return false;
        }
        if (platformOnly && data.companySlug) {
          this.authStore.logout();
          return false;
        }
        this.establish(data, true);
        return true;
      }),
      catchError((error) => {
        if (servidorNoDisponible(error)) {
          this.restauracionAbandonadaPorServidor = true;
          return of(false);
        }
        this.authStore.logout();
        return of(false);
      }),
      finalize(() => {
        if (reintentando) {
          this.conexion.reintentoTerminado(recuperada);
          this.loadingStore.hide();
        }
        this.initializationInFlight$ = null;
      }),
      shareReplay({ bufferSize: 1, refCount: false })
    );

    return this.initializationInFlight$;
  }

  establish(data: AuthLoginData, preserveEnterprise = false): void {
    this.restauracionAbandonadaPorServidor = false;
    const isPlatformAdmin = data.activeRolePurpose === 'PLATFORM_ADMIN';

    this.slugContext.setSlug(data.companySlug ?? null);

    this.authStore.setAuth({
      token: null,
      refreshToken: null,
      roles: data.roles ?? [],
      assignedRoles: data.assignedRoles ?? data.roles ?? [],
      availableRoles: data.availableRoles ?? [],
      originalRoles: data.assignedRoles ?? data.roles ?? [],
      activeRoleId: data.activeRoleId ?? null,
      activeRoleName: data.activeRoleName ?? data.roles?.[0] ?? null,
      activeRoleScope: data.activeRoleScope ?? null,
      activeRolePurpose: data.activeRolePurpose ?? null,
      permissionVersion: data.permissionVersion ?? 0,
      companyId: data.companyId,
      companyName: data.companyName,
      companySlug: data.companySlug ?? null,
      nombreCompleto: data.nombreCompleto,
      userType: data.userType,
      empleadoId: data.empleadoId ?? null,
      passwordChanged: data.passwordChanged,
      needsCompanySelection: data.needsCompanySelection,
      needsLegalAcceptance: data.needsLegalAcceptance,
      legalAcceptanceOverdue: data.legalAcceptanceOverdue,
      selectedEnterprise: preserveEnterprise && isPlatformAdmin
        ? this.authStore.selectedEnterprise()
        : data.companyId
          ? {
              establishmentId: data.companyId,
              name: data.companyName,
              logoUrl: data.companyLogoUrl,
              colorPrimario: data.companyColorPrimario ?? null,
            }
          : null,
      menu: data.menu ?? [],
      originalMenu: data.menu ?? [],
      simulatedRoleId: null,
    });
    this.navigationService.getEffectiveNavigation().subscribe({
      next: ({ data: navigation }) => this.authStore.setMenu(navigation ?? []),
      error: () => {}
    });
  }
}
