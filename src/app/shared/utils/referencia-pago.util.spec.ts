import {
  errorDeOperacion, errorDeReferencia, errorDeUltimosDigitos, exigeReferencia, referenciaParaEnviar, resumenDeReferencia
} from './referencia-pago.util';

describe('referencia-pago.util', () => {
  it('solo Yape, Plin y tarjeta exigen referencia', () => {
    expect(exigeReferencia('EFECTIVO')).toBe(false);
    expect(exigeReferencia('YAPE')).toBe(true);
    expect(exigeReferencia('PLIN')).toBe(true);
    expect(exigeReferencia('TARJETA')).toBe(true);
  });

  it('el efectivo nunca devuelve error ni envía referencia', () => {
    expect(errorDeReferencia('EFECTIVO', '', '')).toBeNull();
    expect(referenciaParaEnviar('EFECTIVO', '12345678', '4242')).toEqual({});
  });

  it('pide el número de operación y valida su formato', () => {
    expect(errorDeOperacion('YAPE', '')).toContain('N.º de operación'.toLowerCase());
    expect(errorDeOperacion('PLIN', '12')).toContain('4 a 30');
    expect(errorDeOperacion('PLIN', '12 34 56')).toContain('4 a 30');
    expect(errorDeOperacion('YAPE', ' 12345678 ')).toBeNull();
    expect(errorDeOperacion('YAPE', 'AB-1234')).toBeNull();
  });

  it('la tarjeta pide autorización y los últimos 4 dígitos', () => {
    expect(errorDeOperacion('TARJETA', '')).toContain('autorización');
    expect(errorDeUltimosDigitos('TARJETA', '12')).toContain('4 dígitos');
    expect(errorDeUltimosDigitos('TARJETA', '12ab')).toContain('4 dígitos');
    expect(errorDeReferencia('TARJETA', 'A1B2C3', '4242')).toBeNull();
    expect(errorDeUltimosDigitos('YAPE', '')).toBeNull();
  });

  it('envía la referencia limpia y los dígitos solo en tarjeta', () => {
    expect(referenciaParaEnviar('YAPE', ' 12345678 ', '4242')).toEqual({ referenciaOperacion: '12345678' });
    expect(referenciaParaEnviar('TARJETA', 'A1B2C3', ' 4242 '))
      .toEqual({ referenciaOperacion: 'A1B2C3', ultimosDigitos: '4242' });
  });

  it('resume la referencia para mostrarla', () => {
    expect(resumenDeReferencia('YAPE', '12345678')).toBe('Op. 12345678');
    expect(resumenDeReferencia('TARJETA', 'A1B2C3', '4242')).toBe('Aut. A1B2C3 · ****4242');
    expect(resumenDeReferencia('EFECTIVO', null)).toBeNull();
  });
});
