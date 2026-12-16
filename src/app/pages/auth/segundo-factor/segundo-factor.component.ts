import { Component, OnInit, inject, signal } from '@angular/core';
import qrcode from 'qrcode-generator';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { SOFTVET_BRAND_COLOR, SOFTVET_LOGO_URL, SOFTVET_NAME } from '../../../core/constants/branding.constants';

export interface DibujoQr {
  lado: number;
  trazo: string;
}

export type PasoSegundoFactor = 'solicitar' | 'enviado' | 'clave' | 'escanear' | 'codigos' | 'invalido';

@Component({
  selector: 'app-segundo-factor',
  standalone: true,
  imports: [ReactiveFormsModule, RouterModule],
  templateUrl: './segundo-factor.component.html'
})
export class SegundoFactorComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly sanitizer = inject(DomSanitizer);

  readonly colorPrimario = SOFTVET_BRAND_COLOR;
  readonly logoUrl = SOFTVET_LOGO_URL;
  readonly nombre = SOFTVET_NAME;

  readonly paso = signal<PasoSegundoFactor>('solicitar');
  readonly enviando = signal(false);
  readonly error = signal('');
  readonly aviso = signal('');
  readonly copiado = signal(false);
  readonly codigosGuardados = signal(false);
  readonly secreto = signal('');
  readonly codigosDeRecuperacion = signal<string[]>([]);
  readonly enlaceDeLaApp = signal<SafeUrl | null>(null);
  readonly dibujoQr = signal<DibujoQr | null>(null);

  private token = '';
  private password = '';

  readonly solicitudForm = this.fb.nonNullable.group({
    username: ['', [Validators.required, Validators.maxLength(255)]]
  });
  readonly claveForm = this.fb.nonNullable.group({
    password: ['', [Validators.required, Validators.maxLength(72)]]
  });
  readonly codigoForm = this.fb.nonNullable.group({
    codigo: ['', [Validators.required, Validators.maxLength(20)]]
  });

  get gruposDelSecreto(): string[] {
    return this.secreto().match(/.{1,4}/g) ?? [];
  }

  ngOnInit(): void {
    const token = new URLSearchParams(this.route.snapshot.fragment ?? '').get('token') ?? '';
    if (token) {
      this.token = token;
      history.replaceState(null, '', location.pathname + location.search);
      this.paso.set('clave');
    }
  }

  solicitar(): void {
    if (this.solicitudForm.invalid) {
      this.solicitudForm.markAllAsTouched();
      return;
    }
    this.iniciarEnvio();
    this.authService.solicitarSegundoFactor(this.solicitudForm.getRawValue().username.trim()).subscribe({
      next: (respuesta) => {
        this.enviando.set(false);
        this.aviso.set(respuesta.message || 'Si la cuenta corresponde, te enviamos un enlace al correo registrado.');
        this.paso.set('enviado');
      },
      error: (error) => this.fallar(error, 'No pudimos procesar la solicitud. Inténtalo de nuevo.')
    });
  }

  continuar(): void {
    if (this.claveForm.invalid) {
      this.claveForm.markAllAsTouched();
      return;
    }
    this.password = this.claveForm.getRawValue().password;
    this.iniciarEnvio();
    this.authService.iniciarSegundoFactor(this.token, this.password).subscribe({
      next: ({ data }) => {
        this.enviando.set(false);
        this.secreto.set(data.secreto);
        const uriValida = data.uri.startsWith('otpauth://totp/');
        this.enlaceDeLaApp.set(uriValida ? this.sanitizer.bypassSecurityTrustUrl(data.uri) : null);
        this.dibujoQr.set(uriValida ? this.dibujarQr(data.uri) : null);
        this.paso.set('escanear');
      },
      error: (error) => this.fallar(error, 'No pudimos continuar. Inténtalo de nuevo.')
    });
  }

  activar(): void {
    if (this.codigoForm.invalid) {
      this.codigoForm.markAllAsTouched();
      return;
    }
    this.iniciarEnvio();
    const codigo = this.codigoForm.getRawValue().codigo.trim();
    this.authService.confirmarSegundoFactor(this.token, this.password, codigo).subscribe({
      next: ({ data }) => {
        this.enviando.set(false);
        this.codigosDeRecuperacion.set(data.codigosRecuperacion);
        this.token = '';
        this.password = '';
        this.secreto.set('');
        this.enlaceDeLaApp.set(null);
        this.dibujoQr.set(null);
        this.claveForm.reset();
        this.codigoForm.reset();
        this.paso.set('codigos');
      },
      error: (error) => {
        this.codigoForm.reset();
        this.fallar(error, 'No pudimos activar el segundo factor. Inténtalo de nuevo.');
      }
    });
  }

  pedirOtroEnlace(): void {
    this.token = '';
    this.password = '';
    this.error.set('');
    this.paso.set('solicitar');
  }

  async copiar(texto: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(texto);
      this.copiado.set(true);
      setTimeout(() => this.copiado.set(false), 2000);
    } catch {
      this.copiado.set(false);
    }
  }

  copiarCodigos(): Promise<void> {
    return this.copiar(this.codigosDeRecuperacion().join('\n'));
  }

  descargarCodigos(): void {
    const contenido = `Códigos de recuperación de SoftVet\n\n${this.codigosDeRecuperacion().join('\n')}\n\nCada código sirve una sola vez.\n`;
    const url = URL.createObjectURL(new Blob([contenido], { type: 'text/plain' }));
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = 'codigos-de-recuperacion-softvet.txt';
    enlace.click();
    URL.revokeObjectURL(url);
  }

  irAlLogin(): void {
    this.codigosDeRecuperacion.set([]);
    this.router.navigate(['/admin/login']);
  }

  private dibujarQr(contenido: string): DibujoQr | null {
    try {
      const margen = 4;
      const qr = qrcode(0, 'M');
      qr.addData(contenido);
      qr.make();
      const modulos = qr.getModuleCount();
      let trazo = '';
      for (let fila = 0; fila < modulos; fila++) {
        for (let columna = 0; columna < modulos; columna++) {
          if (qr.isDark(fila, columna)) {
            trazo += `M${columna + margen} ${fila + margen}h1v1h-1z`;
          }
        }
      }
      return { lado: modulos + margen * 2, trazo };
    } catch {
      return null;
    }
  }

  private iniciarEnvio(): void {
    this.enviando.set(true);
    this.error.set('');
  }

  private fallar(error: any, mensajePorDefecto: string): void {
    this.enviando.set(false);
    if (error?.status === 404) {
      this.token = '';
      this.password = '';
      this.error.set(error?.error?.message || 'El enlace es inválido o venció.');
      this.paso.set('invalido');
      return;
    }
    if (error?.status === 401) {
      this.claveForm.reset();
      this.error.set('Contraseña incorrecta. Si fallas varias veces, la cuenta se bloquea unos minutos.');
      return;
    }
    if (error?.status === 429) {
      this.error.set('Demasiadas solicitudes. Espera unos minutos e inténtalo de nuevo.');
      return;
    }
    this.error.set(error?.error?.message || mensajePorDefecto);
  }
}
