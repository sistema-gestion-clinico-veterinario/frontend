import { TestBed } from '@angular/core/testing';
import { BrandThemeService } from './brand-theme.service';

describe('BrandThemeService', () => {
  let service: BrandThemeService;
  const root = document.documentElement;

  const contrasteConBlanco = (valor: string): number => {
    const [r, g, b] = valor.trim().split(/\s+/).map(Number).map(canal => {
      const c = canal / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
  };

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(BrandThemeService);
  });

  it('el color de marca por defecto permite texto blanco legible', () => {
    service.applyCompanyColor(null);

    expect(contrasteConBlanco(root.style.getPropertyValue('--brand-500'))).toBeGreaterThanOrEqual(4.5);
  });

  it('oscurece lo necesario un color claro elegido por la clínica', () => {
    service.applyCompanyColor('#F2C94C');

    expect(contrasteConBlanco(root.style.getPropertyValue('--brand-500'))).toBeGreaterThanOrEqual(4.5);
  });

  it('no toca un color que ya tiene contraste suficiente', () => {
    service.applyCompanyColor('#014D55');

    expect(root.style.getPropertyValue('--brand-500')).toBe('1 77 85');
  });

  it('ignora un valor que no es un color hexadecimal', () => {
    service.applyCompanyColor('azul');

    expect(contrasteConBlanco(root.style.getPropertyValue('--brand-500'))).toBeGreaterThanOrEqual(4.5);
  });
});
