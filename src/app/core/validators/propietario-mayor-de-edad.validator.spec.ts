import { FormControl } from '@angular/forms';
import {
  fechaMaximaPropietario, fechaMinimaPropietario, mensajeFechaNacimientoPropietario, propietarioMayorDeEdadValidator
} from './propietario-mayor-de-edad.validator';

describe('propietarioMayorDeEdadValidator', () => {
  const hoy = new Date(2026, 11, 6);
  const validar = (valor: string | null) => propietarioMayorDeEdadValidator(() => hoy)(new FormControl(valor));

  it('acepta a quien cumple 18 años hoy y a un adulto', () => {
    expect(validar('2008-12-06')).toBeNull();
    expect(validar('1990-05-01')).toBeNull();
  });

  it('rechaza a quien cumple 18 mañana', () => {
    expect(validar('2008-12-07')).toEqual({ menorDeEdad: true });
  });

  it('rechaza fechas futuras y de hace más de 120 años', () => {
    expect(validar('2026-12-07')).toEqual({ fechaInvalida: true });
    expect(validar('1906-12-05')).toEqual({ fechaInvalida: true });
  });

  it('un valor vacío lo resuelve el campo obligatorio, no este validador', () => {
    expect(validar(null)).toBeNull();
    expect(validar('')).toBeNull();
  });

  it('un formato de fecha incorrecto no es válido', () => {
    expect(validar('06/12/1990')).toEqual({ fechaInvalida: true });
  });

  it('los límites del calendario coinciden con el validador', () => {
    expect(fechaMaximaPropietario(hoy)).toBe('2008-12-06');
    expect(fechaMinimaPropietario(hoy)).toBe('1906-12-06');
  });

  it('el 29 de febrero se resuelve al 28 en años no bisiestos', () => {
    expect(fechaMaximaPropietario(new Date(2028, 1, 29))).toBe('2010-02-28');
  });

  it('muestra el mensaje según el error', () => {
    expect(mensajeFechaNacimientoPropietario({ menorDeEdad: true })).toContain('mayor de edad');
    expect(mensajeFechaNacimientoPropietario({ fechaInvalida: true })).toContain('no es válida');
    expect(mensajeFechaNacimientoPropietario({ required: true })).toContain('obligatoria');
  });
});
