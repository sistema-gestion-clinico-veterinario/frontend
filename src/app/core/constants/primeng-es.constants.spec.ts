import { TestBed } from '@angular/core/testing';
import { PrimeNG } from 'primeng/config';
import { AUTHENTICATED_PRIMENG_CONFIG } from '../../authenticated.routes';
import { PRIMENG_ES } from './primeng-es.constants';

describe('PRIMENG_ES', () => {
  const IGUALES_EN_AMBOS_IDIOMAS = ['slideNumber', 'pageLabel'];

  it('traduce todas las etiquetas accesibles que PrimeNG trae en inglés', () => {
    const ingles = TestBed.inject(PrimeNG).translation.aria as Record<string, string>;
    const espanol = PRIMENG_ES.aria as Record<string, string>;

    const sinTraducir = Object.keys(ingles).filter(clave =>
      !IGUALES_EN_AMBOS_IDIOMAS.includes(clave) && (!espanol[clave] || espanol[clave] === ingles[clave]));

    expect(sinTraducir).toEqual([]);
  });

  it('conserva los marcadores de sustitución que PrimeNG reemplaza', () => {
    expect(PRIMENG_ES.aria?.pageLabel).toContain('{page}');
    expect(PRIMENG_ES.aria?.stars).toContain('{star}');
  });

  it('se aplica al configurar PrimeNG en las rutas autenticadas', () => {
    const primeng = TestBed.inject(PrimeNG);

    primeng.setConfig(AUTHENTICATED_PRIMENG_CONFIG);

    expect(primeng.translation.aria?.firstPageLabel).toBe('Primera página');
    expect(primeng.translation.aria?.rowsPerPageLabel).toBe('Filas por página');
    expect(primeng.translation.firstDayOfWeek).toBe(0);
    expect(primeng.translation.dateFormat).toBe('mm/dd/yy');
  });
});
