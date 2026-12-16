import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { SegundoFactorComponent } from './segundo-factor.component';

function crear(fragment: string | null) {
  const authService = jasmine.createSpyObj<AuthService>('AuthService', [
    'solicitarSegundoFactor', 'iniciarSegundoFactor', 'confirmarSegundoFactor'
  ]);
  TestBed.configureTestingModule({
    imports: [SegundoFactorComponent],
    providers: [
      provideRouter([]),
      { provide: AuthService, useValue: authService },
      { provide: ActivatedRoute, useValue: { snapshot: { fragment } } }
    ]
  });
  const fixture: ComponentFixture<SegundoFactorComponent> = TestBed.createComponent(SegundoFactorComponent);
  fixture.detectChanges();
  return { fixture, component: fixture.componentInstance, authService };
}

describe('SegundoFactorComponent', () => {
  it('sin enlace pide el usuario y no envía nada hasta que se completa', () => {
    const { component, authService } = crear(null);

    expect(component.paso()).toBe('solicitar');
    component.solicitar();

    expect(authService.solicitarSegundoFactor).not.toHaveBeenCalled();
    expect(component.solicitudForm.controls.username.touched).toBeTrue();
  });

  it('solicitar el enlace muestra siempre el aviso del servidor', () => {
    const { component, authService } = crear(null);
    authService.solicitarSegundoFactor.and.returnValue(of({ success: true, message: 'Si la cuenta corresponde, te enviamos un enlace.', data: undefined as any }));
    component.solicitudForm.setValue({ username: ' plataforma ' });

    component.solicitar();

    expect(authService.solicitarSegundoFactor).toHaveBeenCalledWith('plataforma');
    expect(component.paso()).toBe('enviado');
    expect(component.aviso()).toBe('Si la cuenta corresponde, te enviamos un enlace.');
  });

  it('con enlace pasa a pedir la contraseña y quita el token de la dirección', () => {
    const reemplazo = spyOn(history, 'replaceState');

    const { component } = crear('token=abc123');

    expect(component.paso()).toBe('clave');
    expect(reemplazo).toHaveBeenCalled();
  });

  it('recorre el enrolamiento completo y al terminar no conserva clave ni secreto', () => {
    spyOn(history, 'replaceState');
    const { component, authService } = crear('token=abc123');
    authService.iniciarSegundoFactor.and.returnValue(of({
      success: true, message: '',
      data: { secreto: 'ABCDEFGHIJKLMNOP', uri: 'otpauth://totp/SoftVet:plataforma?secret=ABCDEFGHIJKLMNOP' }
    }));
    authService.confirmarSegundoFactor.and.returnValue(of({
      success: true, message: '',
      data: { codigosRecuperacion: ['AAAAA-BBBBB', 'CCCCC-DDDDD'] }
    }));

    component.claveForm.setValue({ password: 'Clave-de-prueba-2026' });
    component.continuar();
    expect(authService.iniciarSegundoFactor).toHaveBeenCalledWith('abc123', 'Clave-de-prueba-2026');
    expect(component.paso()).toBe('escanear');
    expect(component.gruposDelSecreto).toEqual(['ABCD', 'EFGH', 'IJKL', 'MNOP']);
    expect(component.enlaceDeLaApp()).not.toBeNull();
    expect(component.dibujoQr()?.trazo).toContain('h1v1h-1z');
    expect(component.dibujoQr()?.lado).toBeGreaterThan(8);

    component.codigoForm.setValue({ codigo: ' 123456 ' });
    component.activar();
    expect(authService.confirmarSegundoFactor).toHaveBeenCalledWith('abc123', 'Clave-de-prueba-2026', '123456');
    expect(component.paso()).toBe('codigos');
    expect(component.codigosDeRecuperacion()).toEqual(['AAAAA-BBBBB', 'CCCCC-DDDDD']);
    expect(component.secreto()).toBe('');
    expect(component.enlaceDeLaApp()).toBeNull();
    expect(component.dibujoQr()).toBeNull();
  });

  it('no acepta una dirección distinta de otpauth para abrir la aplicación', () => {
    spyOn(history, 'replaceState');
    const { component, authService } = crear('token=abc123');
    authService.iniciarSegundoFactor.and.returnValue(of({
      success: true, message: '', data: { secreto: 'ABCDEFGH', uri: 'javascript:alert(1)' }
    }));
    component.claveForm.setValue({ password: 'Clave-de-prueba-2026' });

    component.continuar();

    expect(component.enlaceDeLaApp()).toBeNull();
    expect(component.dibujoQr()).toBeNull();
  });

  it('una contraseña incorrecta muestra el error y permite volver a intentar', () => {
    spyOn(history, 'replaceState');
    const { component, authService } = crear('token=abc123');
    authService.iniciarSegundoFactor.and.returnValue(throwError(() => ({ status: 401, error: { message: 'Credenciales inválidas' } })));
    component.claveForm.setValue({ password: 'incorrecta' });

    component.continuar();

    expect(component.paso()).toBe('clave');
    expect(component.error()).toContain('Contraseña incorrecta');
    expect(component.enviando()).toBeFalse();
  });

  it('un código incorrecto muestra el mensaje del servidor y se queda en el paso del código', () => {
    spyOn(history, 'replaceState');
    const { component, authService } = crear('token=abc123');
    authService.iniciarSegundoFactor.and.returnValue(of({ success: true, message: '', data: { secreto: 'ABCDEFGH', uri: 'otpauth://totp/x' } }));
    authService.confirmarSegundoFactor.and.returnValue(throwError(() => ({ status: 400, error: { message: 'El código no es correcto.' } })));
    component.claveForm.setValue({ password: 'Clave-de-prueba-2026' });
    component.continuar();
    component.codigoForm.setValue({ codigo: '000000' });

    component.activar();

    expect(component.paso()).toBe('escanear');
    expect(component.error()).toBe('El código no es correcto.');
    expect(component.codigoForm.controls.codigo.value).toBe('');
  });

  it('un enlace vencido muestra el aviso y deja pedir otro', () => {
    spyOn(history, 'replaceState');
    const { component, authService } = crear('token=abc123');
    authService.iniciarSegundoFactor.and.returnValue(throwError(() => ({ status: 404, error: { message: 'El enlace es inválido o venció.' } })));
    component.claveForm.setValue({ password: 'Clave-de-prueba-2026' });

    component.continuar();

    expect(component.paso()).toBe('invalido');
    component.pedirOtroEnlace();
    expect(component.paso()).toBe('solicitar');
    expect(component.error()).toBe('');
  });

  it('no deja salir hasta confirmar que se guardaron los códigos', () => {
    spyOn(history, 'replaceState');
    const { component } = crear('token=abc123');
    const router = TestBed.inject(Router);
    const navegar = spyOn(router, 'navigate').and.resolveTo(true);
    component.paso.set('codigos');
    component.codigosDeRecuperacion.set(['AAAAA-BBBBB']);

    expect(component.codigosGuardados()).toBeFalse();
    component.codigosGuardados.set(true);
    component.irAlLogin();

    expect(navegar).toHaveBeenCalledWith(['/admin/login']);
    expect(component.codigosDeRecuperacion()).toEqual([]);
  });
});
