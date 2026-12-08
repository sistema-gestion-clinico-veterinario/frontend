export interface MovimientoCajaResponse {
  id: number;
  tipo: 'INGRESO' | 'EGRESO' | 'DEVOLUCION';
  concepto: 'PAGO_CITA' | 'VENTA_PRODUCTO' | 'CANCELACION_DEVOLUCION' | 'GASTO_OPERATIVO' | 'OTRO';
  monto: number;
  citaId: number | null;
  metodoPago: 'EFECTIVO' | 'YAPE' | 'PLIN' | 'TARJETA' | 'TRANSFERENCIA' | null;
  referenciaOperacion?: string | null;
  ultimosDigitos?: string | null;
  descripcion: string | null;
  fecha: string;
  registradoPor: string | null;
  registradoPorNombre?: string | null;
  puntoCobro?: string | null;
  companyId: number;
}

export type MetodoDigital = 'YAPE' | 'PLIN' | 'TARJETA';

export interface ArqueoMetodo {
  metodoPago: MetodoDigital;
  esperado: number;
  declarado: number | null;
  diferencia: number | null;
}

export interface DevolucionPendienteResponse {
  citaId: number;
  total: number;
  porMetodo: { metodoPago: 'EFECTIVO' | 'YAPE' | 'PLIN' | 'TARJETA'; monto: number; exigeReferencia: boolean }[];
}

export interface SesionCajaResponse {
  id: number;
  companyId: number;
  estado: 'ABIERTA' | 'CERRADA';
  montoApertura: number;
  efectivoEsperado: number;
  efectivoContado: number | null;
  diferencia: number | null;
  abiertaAt: string;
  cerradaAt: string | null;
  abiertaPor: string;
  abiertaPorNombre?: string | null;
  cerradaPor: string | null;
  cerradaPorNombre?: string | null;
  cajaNombre?: string | null;
  metodos?: ArqueoMetodo[];
  observaciones: string | null;
}

export interface ResumenCajaResponse {
  totalIngresos: number;
  totalEgresos: number;
  totalDevoluciones: number;
  ingresosCitas: number;
  ingresosProductos: number;
  saldo: number;
}
