import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { TimeoutError, of, throwError } from 'rxjs';
import { LoginComponent } from './login.component';
import { AuthService } from '../../../core/services/auth.service';
import { CompanyService } from '../../../core/services/company.service';
import { CompanySlugContext } from '../../../core/services/company-slug-context.service';

describe('LoginComponent - consulta de la clínica con el servidor caído', () => {
  let componente: LoginComponent;
  let empresas: jasmine.SpyObj<CompanyService>;

  beforeEach(() => {
    localStorage.clear();
    empresas = jasmine.createSpyObj<CompanyService>('CompanyService', ['getBrandingBySlug', 'searchByName']);
    const auth = jasmine.createSpyObj<AuthService>('AuthService', ['login', 'adminLogin', 'refreshToken', 'createGoogleIntent']);
    auth.createGoogleIntent.and.returnValue(of('intent') as any);
    TestBed.configureTestingModule({
      imports: [LoginComponent, HttpClientTestingModule],
      providers: [
        { provide: Router, useValue: jasmine.createSpyObj('Router', ['navigateByUrl', 'navigate'], { url: '/clinica-a/login' }) },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({}), queryParamMap: convertToParamMap({}) } } },
        { provide: AuthService, useValue: auth },
        { provide: CompanyService, useValue: empresas },
      ],
    }).overrideComponent(LoginComponent, { set: { template: '' } });
    TestBed.inject(CompanySlugContext).setSlug('clinica-a');
    componente = TestBed.createComponent(LoginComponent).componentInstance;
    componente.slug = 'clinica-a';
  });

  const consultar = (error: unknown) => {
    empresas.getBrandingBySlug.and.returnValue(throwError(() => error));
    componente['loadBranding']('clinica-a');
  };

  it('una clínica que no existe (404) sigue diciendo que no se pudo identificar', () => {
    consultar(new HttpErrorResponse({ status: 404 }));

    expect(componente.brandNotFound).toBeTrue();
    expect(componente.brandUnavailable).toBeFalse();
  });

  it('con el servidor caído (503, sin respuesta, 500 o tiempo agotado) no afirma que la clínica no exista', () => {
    for (const error of [new HttpErrorResponse({ status: 503 }), new HttpErrorResponse({ status: 0 }),
      new HttpErrorResponse({ status: 500 }), new TimeoutError()]) {
      consultar(error);

      expect(componente.brandNotFound).toBeFalse();
      expect(componente.brandUnavailable).toBeTrue();
    }
  });

  it('Reintentar vuelve a consultar y, si responde, quita el aviso', () => {
    consultar(new HttpErrorResponse({ status: 503 }));
    empresas.getBrandingBySlug.and.returnValue(of({ success: true, message: 'ok', data: { name: 'Clínica A', logoUrl: null, colorPrimario: null } } as any));

    componente.reintentarMarca();

    expect(empresas.getBrandingBySlug).toHaveBeenCalledTimes(2);
    expect(componente.brandUnavailable).toBeFalse();
    expect(componente.brandNotFound).toBeFalse();
    expect(componente.companyName).toBe('Clínica A');
  });
});
