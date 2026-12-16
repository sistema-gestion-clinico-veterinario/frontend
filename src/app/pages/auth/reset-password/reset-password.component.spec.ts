import { claveDePrueba } from '../../../testing/clave-de-prueba';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { CompanyService } from '../../../core/services/company.service';
import { CompanySlugContext } from '../../../core/services/company-slug-context.service';
import { ResetPasswordComponent } from './reset-password.component';

const CLAVE_NUEVA = claveDePrueba();

function crear(slug: string | null) {
  const authService = jasmine.createSpyObj<AuthService>('AuthService', ['validateResetToken', 'resetPassword']);
  authService.validateResetToken.and.returnValue(of({ success: true, message: '', data: true as any }));
  const empresa = jasmine.createSpyObj<CompanyService>('CompanyService', ['getBrandingBySlug']);
  empresa.getBrandingBySlug.and.returnValue(of({ data: { name: 'Clínica', logoUrl: null, colorPrimario: null } } as any));
  TestBed.configureTestingModule({
    imports: [ResetPasswordComponent],
    providers: [
      provideRouter([]),
      { provide: AuthService, useValue: authService },
      { provide: CompanyService, useValue: empresa },
      { provide: CompanySlugContext, useValue: { slug: () => slug } },
      { provide: ActivatedRoute, useValue: { snapshot: { fragment: 'token=abc' }, queryParams: of({}) } }
    ]
  });
  spyOn(history, 'replaceState');
  const fixture: ComponentFixture<ResetPasswordComponent> = TestBed.createComponent(ResetPasswordComponent);
  fixture.detectChanges();
  return { fixture, component: fixture.componentInstance, authService };
}

function llenar(component: ResetPasswordComponent, codigo = '') {
  component.resetForm.setValue({ password: CLAVE_NUEVA, confirmPassword: CLAVE_NUEVA, codigo });
}

describe('ResetPasswordComponent - código de verificación', () => {
  it('en el enlace de plataforma (sin clínica) exige el código y lo envía', () => {
    const { component, authService } = crear(null);
    authService.resetPassword.and.returnValue(of({ success: true, message: 'ok', data: undefined as any }));

    expect(component.requiereCodigo).toBeTrue();
    llenar(component);
    component.submit();
    expect(authService.resetPassword).not.toHaveBeenCalled();

    llenar(component, ' 123456 ');
    component.submit();
    expect(authService.resetPassword).toHaveBeenCalledWith('abc', CLAVE_NUEVA, '123456');
  });

  it('en el enlace de una clínica no pide ni envía código', () => {
    const { component, authService } = crear('vargas-vet');
    authService.resetPassword.and.returnValue(of({ success: true, message: 'ok', data: undefined as any }));

    expect(component.requiereCodigo).toBeFalse();
    llenar(component);
    component.submit();

    expect(authService.resetPassword).toHaveBeenCalledWith('abc', CLAVE_NUEVA, undefined);
  });

  it('si el servidor reclama el código a una cuenta con clínica, lo pide y no queda atascado', () => {
    const { component, authService } = crear('vargas-vet');
    authService.resetPassword.and.returnValue(throwError(() => ({
      status: 400, error: { message: 'Ingresa el código de verificación de tu aplicación autenticadora' }
    })));
    llenar(component);

    component.submit();

    expect(component.requiereCodigo).toBeTrue();
    expect(component.codigo?.hasError('required')).toBeTrue();
  });

  it('tras un rechazo vacía el código porque ya no sirve', () => {
    const { component, authService } = crear(null);
    authService.resetPassword.and.returnValue(throwError(() => ({
      status: 400, error: { message: 'El código de verificación no es correcto' }
    })));
    llenar(component, '000000');

    component.submit();

    expect(component.errorMessage).toBe('El código de verificación no es correcto');
    expect(component.codigo?.value).toBe('');
    expect(component.isTokenValid).toBeTrue();
  });
});
