
import { Component, inject, OnInit } from '@angular/core';
import { FormBuilder, FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { noLeadingTrailingSpaceValidator } from '../../../core/validators/no-leading-trailing-space.validator';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { Observable, catchError, debounceTime, distinctUntilChanged, finalize, from, map, of, shareReplay, switchMap, tap, timeout } from 'rxjs';
import { AuthLoginResponse } from '../../../models/response/auth-login-response.model';
import { AuthService, GOOGLE_PENDING_SLUG_KEY } from '../../../core/services/auth.service';
import { CompanyService } from '../../../core/services/company.service';
import { CompanySearchResult } from '../../../models/response/company-public-response';
import { CompanySlugContext } from '../../../core/services/company-slug-context.service';
import { HttpErrorResponse } from '@angular/common/http';
import { servidorNoDisponible } from '../../../core/http/fallo-transitorio';
import { AuthStore } from '../../../store/auth.store';
import { resolveInitialRoute, resolveDashboardRoute } from '../../../core/routing/initial-route';
import { SessionService } from '../../../core/services/session.service';
import { LoadingStore } from '../../../store/loading.store';
import { SOFTVET_BRAND_COLOR, SOFTVET_LOGO_URL, SOFTVET_NAME } from '../../../core/constants/branding.constants';
import { BrandThemeService } from '../../../core/services/brand-theme.service';

const DEFAULT_BRAND_COLOR = SOFTVET_BRAND_COLOR;
const DEFAULT_LOGO_URL = SOFTVET_LOGO_URL;
const DEFAULT_COMPANY_NAME = SOFTVET_NAME;

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule, RouterModule],
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.scss']
})
export class LoginComponent implements OnInit {
  private authStore = inject(AuthStore);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private authService = inject(AuthService);
  private companyService = inject(CompanyService);
  private slugContext = inject(CompanySlugContext);
  private sessionService = inject(SessionService);
  private loadingStore = inject(LoadingStore);
  private brandTheme = inject(BrandThemeService);

  authError: string | null = null;
  isSubmitting = false;
  showPassword = false;


  slug: string | null = null;
  isAdminRoute = false;
  brandLoaded = false;
  brandNotFound = false;
  brandUnavailable = false;
  companyName = DEFAULT_COMPANY_NAME;
  logoUrl: string | null = null;
  colorPrimario = DEFAULT_BRAND_COLOR;

  startingGoogle = false;
  private googleIntent: string | null = null;
  private googleIntentExpiresAt = 0;
  private googleIntentRequest$: Observable<string> | null = null;
  authNotice = '';
  noticeTitle = '';
  showNotice = false;

  showReactivar = false;
  reactivando = false;
  reactivableHasta: string | null = null;
  private ticketDeReactivacion: string | null = null;
  private credencialesPendientes: { username: string; password: string } | null = null;

  private static readonly NOTICE_TITLES: Record<string, string> = {
    sesion_actualizada: 'Inicia sesión nuevamente',
  };

  private static readonly NOTICES: Record<string, string> = {
    sesion_actualizada: 'La información de tu sesión cambió. Por seguridad, inicia sesión nuevamente para continuar.',
  };

  private static readonly GOOGLE_ERROR_MESSAGES: Record<string, string> = {
    google_cancelado: 'Inicio de sesión con Google cancelado.',
    google_cuenta_cerrada: 'Tu cuenta está cerrada y ya no se puede reactivar desde aquí. Contacta al administrador de la clínica.',
    google_email_no_verificado: 'Tu cuenta de Google no tiene el correo verificado.',
    google_acceso_no_disponible: 'No pudimos iniciar sesión con Google. Verifica que estés usando el correo correcto o ingresa con tu usuario y contraseña.',
    google_sin_acceso_clinica: 'No pudimos iniciar sesión con Google. Verifica que estés usando el correo correcto o ingresa con tu usuario y contraseña.',
    google_cuenta_dada_de_baja: 'No pudimos iniciar sesión con Google. Verifica que estés usando el correo correcto o ingresa con tu usuario y contraseña.',
    google_cuenta_suspendida: 'No pudimos iniciar sesión con Google. Verifica que estés usando el correo correcto o ingresa con tu usuario y contraseña.',
    google_cuenta_no_habilitada: 'No pudimos iniciar sesión con Google. Verifica que estés usando el correo correcto o ingresa con tu usuario y contraseña.',
    google_fallo: 'No se pudo iniciar sesión con Google. Intenta nuevamente.',
  };

  ngOnInit() {
    this.brandTheme.applyCompanyColor(DEFAULT_BRAND_COLOR);
    this.isAdminRoute = this.router.url.startsWith('/admin/login');
    this.exigirCodigoSoloEnRutaDePlataforma();
    this.slug = this.isAdminRoute ? null : this.slugContext.slug();

    // `/login` se conserva para enlaces antiguos, pero el acceso público para
    // localizar una clínica vive en `/`. Las rutas `/{slug}/login` mantienen
    // el formulario de credenciales porque el contexto ya contiene el slug.
    if (!this.isAdminRoute && !this.slug && this.router.url.split(/[?#]/, 1)[0] === '/login') {
      this.router.navigate(['/'], { queryParamsHandling: 'preserve', replaceUrl: true });
      return;
    }

    this.aplicarMensajesDeLaUrl(
      this.route.snapshot.queryParamMap.get('authNotice'),
      this.route.snapshot.queryParamMap.get('authError'),
      this.leerTicketDeReactivacion());

    if (this.slug) {
      this.loadBranding(this.slug);
    } else {
      this.logoUrl = DEFAULT_LOGO_URL;
      this.brandLoaded = true;
      if (this.missingSlug) {
        this.setupClinicSearch();
      }
    }
    // El refresh usa una cookie HttpOnly y solo aporta valor cuando este
    // navegador ya estableció una sesión. Evitamos una petición 401 en cada
    // visita anónima al login, pero conservamos la recuperación automática de
    // sesiones reales y caducadas.
    if (this.sessionService.hasLocalSessionHint(this.slug)) {
      this.sessionService.initialize(this.slug, this.isAdminRoute).subscribe((authenticated) => {
        if (!authenticated) return;
        this.navigateToInitialRoute();
      });
    }
  }

  private loadBranding(slug: string): void {
    this.companyService.getBrandingBySlug(slug).subscribe({
      next: ({ data }) => {
        this.companyName = data?.name || DEFAULT_COMPANY_NAME;
        this.logoUrl = data?.logoUrl || DEFAULT_LOGO_URL;
        this.colorPrimario = data?.colorPrimario || DEFAULT_BRAND_COLOR;
        this.brandTheme.applyCompanyColor(data?.colorPrimario);
        this.brandLoaded = true;
      },
      error: (error) => {
        this.brandTheme.applyCompanyColor(DEFAULT_BRAND_COLOR);
        this.companyName = DEFAULT_COMPANY_NAME;
        this.logoUrl = DEFAULT_LOGO_URL;
        const servidorCaido = servidorNoDisponible(error) || (error instanceof HttpErrorResponse && error.status >= 500);
        this.brandNotFound = !servidorCaido;
        this.brandUnavailable = servidorCaido;
        this.brandLoaded = true;
      }
    });
  }

  reintentarMarca(): void {
    if (!this.slug) return;
    this.brandUnavailable = false;
    this.brandLoaded = false;
    this.loadBranding(this.slug);
  }

  loginForm = inject(FormBuilder).group({
    username: ['', [Validators.required, noLeadingTrailingSpaceValidator(), Validators.maxLength(255)]],
    password: ['', [Validators.required, Validators.maxLength(72)]],
    codigo: ['', [Validators.maxLength(20)]]
  });

  get username() { return this.loginForm.get('username'); }
  get password() { return this.loginForm.get('password'); }
  get codigo() { return this.loginForm.get('codigo'); }

  private exigirCodigoSoloEnRutaDePlataforma(): void {
    this.codigo?.setValidators(this.isAdminRoute
      ? [Validators.required, Validators.maxLength(20)]
      : [Validators.maxLength(20)]);
    this.codigo?.updateValueAndValidity({ emitEvent: false });
  }

  get missingSlug(): boolean {
    return !this.isAdminRoute && !this.slug;
  }

  clinicSearchControl = new FormControl('');
  clinicResults: CompanySearchResult[] = [];
  searchingClinics = false;

  private setupClinicSearch(): void {
    this.clinicSearchControl.valueChanges.pipe(
      debounceTime(300),
      distinctUntilChanged(),
      switchMap((query) => {
        const trimmed = (query ?? '').trim();
        if (trimmed.length < 2) {
          this.clinicResults = [];
          this.searchingClinics = false;
          return of(null);
        }
        this.searchingClinics = true;
        return this.companyService.searchByName(trimmed).pipe(
          catchError(() => of(null))
        );
      })
    ).subscribe((response) => {
      this.searchingClinics = false;
      this.clinicResults = response?.data ?? [];
    });
  }

  goToClinic(result: CompanySearchResult): void {
    window.location.href = `/${result.slug}/login`;
  }

  submit() {
    if (this.missingSlug) return;
    this.exigirCodigoSoloEnRutaDePlataforma();
    const rawUsername = (document.getElementById('username') as HTMLInputElement)?.value ?? '';
    const rawPassword = (document.getElementById('password') as HTMLInputElement)?.value ?? '';
    this.loginForm.get('username')?.setValue(rawUsername, { emitEvent: false });
    this.loginForm.get('password')?.setValue(rawPassword, { emitEvent: false });

    const hasUntrimmedUsername = rawUsername !== rawUsername.trim();
    const hasUntrimmedPassword = rawPassword !== rawPassword.trim();

    if (hasUntrimmedUsername || hasUntrimmedPassword) {
      if (hasUntrimmedUsername) {
        this.authError = 'El usuario no debe contener espacios al inicio o al final.';
        this.loginForm.get('username')?.markAsTouched();
      } else {
        this.authError = 'La contraseña no debe iniciar ni terminar con espacios.';
        this.loginForm.get('password')?.markAsTouched();
      }
      return;
    }

    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }

    this.authError = null;
    this.credencialesPendientes = { username: rawUsername, password: rawPassword };
    const request$ = this.isAdminRoute
      ? this.authService.adminLogin({ username: rawUsername, password: rawPassword, codigo: (this.codigo?.value ?? '').trim() })
      : this.authService.login({ slug: this.slug!, username: rawUsername, password: rawPassword });

    this.completarInicioDeSesion(request$);
  }

  reactivar(): void {
    if (this.reactivando || (!this.ticketDeReactivacion && !this.credencialesPendientes)) return;
    this.reactivando = true;
    const request$ = this.ticketDeReactivacion
      ? this.authService.reactivateWithGoogle(this.ticketDeReactivacion)
      : this.authService.login({ slug: this.slug!, ...this.credencialesPendientes!, reactivarCuenta: true });
    this.completarInicioDeSesion(request$);
  }

  cerrarReactivar(): void {
    if (this.reactivando) return;
    this.showReactivar = false;
    this.ticketDeReactivacion = null;
    this.credencialesPendientes = null;
    this.limpiarClave();
  }

  get fechaLimiteDeReactivacion(): string {
    const dia = (this.reactivableHasta ?? '').slice(0, 10).split('-');
    return dia.length === 3 ? `${dia[2]}/${dia[1]}/${dia[0]}` : '';
  }

  private completarInicioDeSesion(request$: Observable<AuthLoginResponse>): void {
    this.isSubmitting = true;
    this.loadingStore.show();

    request$.pipe(
      timeout(15000),
      switchMap(({ data }) => {
        const roles = data.roles ?? [];
        if (roles.length === 0) {
          this.authStore.logout();
          throw new MissingRoleError();
        }

        this.sessionService.establish(data);
        this.showReactivar = false;
        this.reactivando = false;
        this.ticketDeReactivacion = null;
        this.credencialesPendientes = null;
        sessionStorage.removeItem('pw_modal_dismissed');
        const targetUrl = resolveInitialRoute(data.menu ?? [], data.activeRolePurpose);
        return from(this.navigateWithFallback(targetUrl, data.activeRolePurpose));
      }),
      finalize(() => {
        this.isSubmitting = false;
        this.loadingStore.hide();
      })
    ).subscribe({
      next: () => {},
      error: (error) => {
        if (!this.reactivando && error?.status === 409 && error?.error?.data?.code === 'CUENTA_CERRADA') {
          this.reactivableHasta = error.error.data.reactivableHasta ?? null;
          this.showReactivar = true;
          return;
        }
        this.showReactivar = false;
        this.reactivando = false;
        this.ticketDeReactivacion = null;
        this.credencialesPendientes = null;
        this.authError = this.resolveLoginError(error);
  
        if (!(error?.name === 'TimeoutError' || error?.status === 0)) {
          this.limpiarClave();
        }
      },
    });
  }

  private limpiarClave(): void {
    this.loginForm.get('password')?.setValue('', { emitEvent: false });
    this.loginForm.get('codigo')?.setValue('', { emitEvent: false });
    const passwordInput = document.getElementById('password') as HTMLInputElement | null;
    if (passwordInput) passwordInput.value = '';
  }

  private leerTicketDeReactivacion(): string | null {
    const ticket = new URLSearchParams(this.route.snapshot.fragment ?? '').get('reactivar');
    if (ticket && typeof history !== 'undefined') {
      history.replaceState(history.state, '', location.pathname + location.search);
    }
    return ticket;
  }

  continueWithGoogle(): void {
    if (this.startingGoogle || !this.slug) return;
    this.authError = null;
    this.startingGoogle = true;
    sessionStorage.setItem(GOOGLE_PENDING_SLUG_KEY, this.slug);
    this.googleIntentFor(this.slug).subscribe({
      next: (intent) => this.redirectTo(this.authService.googleStartUrl(intent)),
      error: () => {
        this.startingGoogle = false;
        sessionStorage.removeItem(GOOGLE_PENDING_SLUG_KEY);
        this.authError = LoginComponent.GOOGLE_ERROR_MESSAGES['google_fallo'];
      }
    });
  }

  private googleIntentFor(slug: string): Observable<string> {
    if (this.googleIntent && Date.now() < this.googleIntentExpiresAt) {
      return of(this.googleIntent);
    }
    if (this.googleIntentRequest$) return this.googleIntentRequest$;

    this.googleIntentRequest$ = this.authService.createGoogleIntent({ slug }).pipe(
      map(({ data }) => data.intent),
      tap((intent) => {
        this.googleIntent = intent;
        this.googleIntentExpiresAt = Date.now() + 4 * 60_000;
      }),
      finalize(() => { this.googleIntentRequest$ = null; }),
      shareReplay({ bufferSize: 1, refCount: false })
    );
    return this.googleIntentRequest$;
  }

  redirectTo(url: string): void {
    window.location.replace(url);
  }

  closeNotice(): void {
    this.showNotice = false;
  }

  aplicarMensajesDeLaUrl(codigoDeAviso: string | null, codigoDeError: string | null, ticketDeReactivacion: string | null = null): void {
    if (codigoDeError === 'google_cuenta_cerrada' && ticketDeReactivacion) {
      this.ticketDeReactivacion = ticketDeReactivacion;
      this.showReactivar = true;
      return;
    }
    const codigo = LoginComponent.NOTICES[codigoDeAviso ?? ''] ? codigoDeAviso
      : LoginComponent.NOTICES[codigoDeError ?? ''] ? codigoDeError : null;
    this.authNotice = codigo ? LoginComponent.NOTICES[codigo] : '';
    this.noticeTitle = codigo ? LoginComponent.NOTICE_TITLES[codigo] ?? '' : '';
    this.showNotice = !!this.authNotice;
    if (codigoDeError && !LoginComponent.NOTICES[codigoDeError]) {
      this.authError = LoginComponent.GOOGLE_ERROR_MESSAGES[codigoDeError]
        ?? 'No se pudo iniciar sesión con Google. Intenta nuevamente.';
    }
  }

  private resolveLoginError(error: any): string {
    if (error instanceof MissingRoleError) {
      return 'Tu usuario no tiene ningún rol asignado. Contacta al administrador.';
    }
    if (error?.name === 'TimeoutError' || error?.status === 0) {
      return 'No se pudo conectar con el servidor. Intenta nuevamente en unos segundos.';
    }
    if (error?.status === 401 || error?.status === 403) {
      return this.isAdminRoute
        ? 'Usuario, contraseña o código incorrectos.'
        : 'Usuario, correo o contraseña incorrectos.';
    }

    const payload = error?.error;
    const serverMessage = typeof payload === 'string'
      ? payload
      : payload?.message || payload?.error;

    return serverMessage || 'Usuario, correo o contraseña incorrectos.';
  }

  private navigateToInitialRoute(): void {
    const targetUrl = resolveInitialRoute(this.authStore.menu() ?? [], this.authStore.activeRolePurpose());
    this.navigateWithFallback(targetUrl, this.authStore.activeRolePurpose()).subscribe();
  }


  private navigateWithFallback(targetUrl: string, purpose?: string | null) {
    return from(this.router.navigateByUrl(targetUrl)).pipe(
      switchMap((navigated) => {
        if (navigated || this.router.url === targetUrl) return from(Promise.resolve(true));
        const fallbackUrl = resolveDashboardRoute(purpose as any);
        return from(this.router.navigateByUrl(fallbackUrl));
      })
    );
  }
}

class MissingRoleError extends Error {}
