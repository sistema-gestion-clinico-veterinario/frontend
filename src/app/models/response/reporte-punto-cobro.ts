export interface PuntoCobroAsignado {
  id: number;
  nombre: string;
  activa: boolean;
}

export interface CajeroDePunto {
  usuarioId: number;
  nombre: string;
  email: string | null;
  horario?: string | null;
  sinHorario?: boolean;
}

export interface AvisoHorarioCajero {
  nombre: string;
  puntos: string[];
  horario: string | null;
  sinHorario: boolean;
}

export interface CajerosDePunto {
  asignados: CajeroDePunto[];
  disponibles: CajeroDePunto[];
}

export interface ReporteTotales {
  ingresos: number;
  egresos: number;
  devoluciones: number;
  saldo: number;
  cobros: number;
  ventasDeProductos: number;
  cobrosDeCitas: number;
  ticketPromedio: number;
  unidadesVendidas: number;
}

export interface ReporteVueltos {
  operacionesConVuelto: number;
  totalVuelto: number;
}

export interface ReporteProductoVendido {
  productoId: number;
  nombre: string;
  cantidad: number;
  monto: number;
}

export interface ReporteVendedor {
  email: string | null;
  nombre: string;
  cobros: number;
  ingresos: number;
}

export interface ReporteTurno {
  sesionId: number;
  abiertaPor: string | null;
  cerradaPor: string | null;
  abiertaAt: string;
  cerradaAt: string | null;
  abierta: boolean;
  montoApertura: number | null;
  ingresos: number;
  egresos: number;
  devoluciones: number;
  efectivoEsperado: number | null;
  efectivoContado: number | null;
  diferencia: number | null;
  cobros: number;
}

export interface ReporteDia {
  fecha: string;
  ingresos: number;
  egresos: number;
  cobros: number;
}

export interface ReporteHora {
  hora: number;
  cobros: number;
  ingresos: number;
}

export interface ReportePuntoCobro {
  cajaId: number;
  nombre: string;
  desde: string;
  hasta: string;
  totales: ReporteTotales;
  ingresosPorMetodo: Record<string, number>;
  vueltos: ReporteVueltos;
  masVendidos: ReporteProductoVendido[];
  menosVendidos: ReporteProductoVendido[];
  vendedores: ReporteVendedor[];
  turnos: ReporteTurno[];
  asignados: CajeroDePunto[];
  porDia: ReporteDia[];
  porHora: ReporteHora[];
}
