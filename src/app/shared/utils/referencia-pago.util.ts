import { MetodoPago } from '../../models/request/pago-request';

const OPERACION = /^[A-Za-z0-9-]{4,30}$/;
const ULTIMOS_DIGITOS = /^\d{4}$/;

export function exigeReferencia(metodo: MetodoPago): boolean {
  return metodo === 'YAPE' || metodo === 'PLIN' || metodo === 'TARJETA';
}

export function etiquetaReferencia(metodo: MetodoPago): string {
  return metodo === 'TARJETA' ? 'N.º de autorización del POS' : 'N.º de operación';
}

export function errorDeOperacion(metodo: MetodoPago, operacion: string | null | undefined): string | null {
  if (!exigeReferencia(metodo)) return null;
  const limpia = (operacion ?? '').trim();
  if (!limpia) return `Indica el ${etiquetaReferencia(metodo).toLowerCase()}.`;
  if (!OPERACION.test(limpia)) return 'Usa solo letras, números y guiones, de 4 a 30 caracteres.';
  return null;
}

export function errorDeUltimosDigitos(metodo: MetodoPago, digitos: string | null | undefined): string | null {
  if (metodo !== 'TARJETA') return null;
  return ULTIMOS_DIGITOS.test((digitos ?? '').trim()) ? null : 'Indica los últimos 4 dígitos de la tarjeta, solo números.';
}

export function errorDeReferencia(metodo: MetodoPago, operacion: string | null | undefined,
                                  digitos: string | null | undefined): string | null {
  return errorDeOperacion(metodo, operacion) ?? errorDeUltimosDigitos(metodo, digitos);
}

export function referenciaParaEnviar(metodo: MetodoPago, operacion: string, digitos: string):
  { referenciaOperacion?: string; ultimosDigitos?: string } {
  if (!exigeReferencia(metodo)) return {};
  return {
    referenciaOperacion: operacion.trim(),
    ...(metodo === 'TARJETA' ? { ultimosDigitos: digitos.trim() } : {})
  };
}

export function resumenDeReferencia(metodo: string | null | undefined, operacion?: string | null,
                                    digitos?: string | null): string | null {
  if (!operacion) return null;
  const base = metodo === 'TARJETA' ? `Aut. ${operacion}` : `Op. ${operacion}`;
  return digitos ? `${base} · ****${digitos}` : base;
}
