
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
const LONGITUD_DEL_CODIGO = 6;

export type PasoDeAcceso = 'credenciales' | 'codigo';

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

  paso: PasoDeAcceso = 'credenciales';
  digitos: string[] = Array(LONGITUD_DEL_CODIGO).fill('');
  usarRecuperacion = false;
  codigoDeRecuperacion = '';
  private credencialesDePlataforma: { username: string; password: string } | null = null;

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
    password: ['', [Validators.required, Validators.maxLength(72)]]
  });

  get username() { return this.loginForm.get('username'); }
  get password() { return this.loginForm.get('password'); }

  get enPasoDelCodigo(): boolean {
    return this.isAdminRoute && this.paso === 'codigo';
  }

  get codigoCompleto(): boolean {
    return this.usarRecuperacion
      ? this.codigoDeRecuperacion.trim().length > 0
      : this.digitos.every((digito) => digito !== '');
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
    if (this.isAdminRoute) {
      this.credencialesDePlataforma = { username: rawUsername, password: rawPassword };
      this.loginForm.get('password')?.setValue('', { emitEvent: false });
      this.paso = 'codigo';
      this.enfocarCasilla(0);
      return;
    }
    this.credencialesPendientes = { username: rawUsername, password: rawPassword };
    this.completarInicioDeSesion(this.authService.login({ slug: this.slug!, username: rawUsername, password: rawPassword }));
  }

  verificarCodigo(): void {
    if (this.isSubmitting) return;
    const credenciales = this.credencialesDePlataforma;
    if (!credenciales) {
      this.volverALasCredenciales();
      return;
    }
    if (!this.codigoCompleto) {
      this.authError = this.usarRecuperacion
        ? 'Ingresa tu código de recuperación.'
        : 'Ingresa los 6 dígitos del código.';
      return;
    }
    this.authError = null;
    const codigo = this.usarRecuperacion ? this.codigoDeRecuperacion.trim() : this.digitos.join('');
    this.completarInicioDeSesion(this.authService.adminLogin({ ...credenciales, codigo }));
  }

  volverALasCredenciales(): void {
    if (this.isSubmitting) return;
    this.credencialesDePlataforma = null;
    this.reiniciarCodigo();
    this.usarRecuperacion = false;
    this.authError = null;
    this.paso = 'credenciales';
  }

  alternarRecuperacion(): void {
    this.usarRecuperacion = !this.usarRecuperacion;
    this.reiniciarCodigo();
    this.authError = null;
    if (!this.usarRecuperacion) this.enfocarCasilla(0);
  }

  escribirDigito(indice: number, evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    const numeros = campo.value.replace(/\D/g, '');
    this.repartir(indice, numeros);
    campo.value = this.digitos[indice];
  }

  pegarCodigo(indice: number, evento: ClipboardEvent): void {
    evento.preventDefault();
    this.repartir(indice, (evento.clipboardData?.getData('text') ?? '').replace(/\D/g, ''));
  }

  teclaEnCasilla(indice: number, evento: KeyboardEvent): void {
    if (evento.key === 'Backspace' && this.digitos[indice] === '' && indice > 0) {
      this.digitos[indice - 1] = '';
      this.enfocarCasilla(indice - 1);
      evento.preventDefault();
    } else if (evento.key === 'ArrowLeft' && indice > 0) {
      this.enfocarCasilla(indice - 1);
    } else if (evento.key === 'ArrowRight' && indice < LONGITUD_DEL_CODIGO - 1) {
      this.enfocarCasilla(indice + 1);
    }
  }

  private repartir(desde: number, numeros: string): void {
    if (numeros === '') {
      this.digitos[desde] = '';
      return;
    }
    let ultimo = desde;
    for (let i = 0; i < numeros.length && desde + i < LONGITUD_DEL_CODIGO; i++) {
      this.digitos[desde + i] = numeros[i];
      ultimo = desde + i;
    }
    this.enfocarCasilla(Math.min(ultimo + 1, LONGITUD_DEL_CODIGO - 1));
  }

  private reiniciarCodigo(): void {
    this.digitos = Array(LONGITUD_DEL_CODIGO).fill('');
    this.codigoDeRecuperacion = '';
  }

  private enfocarCasilla(indice: number, intentos = 10): void {
    const casilla = document.getElementById('otp-' + indice) as HTMLInputElement | null;
    if (casilla) {
      casilla.focus();
    } else if (intentos > 0) {
      setTimeout(() => this.enfocarCasilla(indice, intentos - 1), 25);
    }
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
        this.credencialesDePlataforma = null;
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

        if (this.enPasoDelCodigo) {
          this.reiniciarCodigo();
          this.enfocarCasilla(0);
        } else if (!(error?.name === 'TimeoutError' || error?.status === 0)) {
          this.limpiarClave();
        }
      },
    });
  }

  private limpiarClave(): void {
    this.loginForm.get('password')?.setValue('', { emitEvent: false });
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
