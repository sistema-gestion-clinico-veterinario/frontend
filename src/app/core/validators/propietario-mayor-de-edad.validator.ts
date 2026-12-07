import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

export const EDAD_MINIMA_PROPIETARIO = 18;
export const EDAD_MAXIMA_PROPIETARIO = 120;
export const MENSAJE_PROPIETARIO_MENOR = 'El propietario debe ser mayor de edad (18 años cumplidos).';
export const MENSAJE_FECHA_NACIMIENTO_INVALIDA = 'La fecha de nacimiento no es válida.';

function claveLocal(fecha: Date): string {
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');
  return `${fecha.getFullYear()}-${mes}-${dia}`;
}

function haceAnios(anios: number, hoy: Date): string {
  const limite = new Date(hoy.getFullYear() - anios, hoy.getMonth(), hoy.getDate());
  if (limite.getMonth() !== hoy.getMonth()) limite.setDate(0);
  return claveLocal(limite);
}

export function fechaMaximaPropietario(hoy: Date = new Date()): string {
  return haceAnios(EDAD_MINIMA_PROPIETARIO, hoy);
}

export function fechaMinimaPropietario(hoy: Date = new Date()): string {
  return haceAnios(EDAD_MAXIMA_PROPIETARIO, hoy);
}

export function propietarioMayorDeEdadValidator(hoy: () => Date = () => new Date()): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const valor = control.value as string | null;
    if (!valor) return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return { fechaInvalida: true };
    const ahora = hoy();
    if (valor > claveLocal(ahora) || valor < fechaMinimaPropietario(ahora)) return { fechaInvalida: true };
    if (valor > fechaMaximaPropietario(ahora)) return { menorDeEdad: true };
    return null;
  };
}

export function mensajeFechaNacimientoPropietario(errores: ValidationErrors | null | undefined): string {
  if (errores?.['menorDeEdad']) return MENSAJE_PROPIETARIO_MENOR;
  if (errores?.['fechaInvalida']) return MENSAJE_FECHA_NACIMIENTO_INVALIDA;
  return 'La fecha de nacimiento es obligatoria.';
}
