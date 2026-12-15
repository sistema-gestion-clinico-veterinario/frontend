export interface ResultadoReenvioInvitacion {
  id: number;
  estado: 'ENVIADA' | 'OMITIDA' | 'FALLIDA';
  motivo: string | null;
}

export interface ReenvioMasivoInvitaciones {
  loteId: number;
  estado: 'EN_CURSO' | 'TERMINADO' | 'INTERRUMPIDO';
  total: number;
  procesadas: number;
  enviadas: number;
  omitidas: number;
  fallidas: number;
  resultados: ResultadoReenvioInvitacion[];
}

export interface ProblemaDeEnvio {
  id: number;
  nombre: string;
  estado: 'OMITIDA' | 'FALLIDA';
  motivo: string;
}

export interface InformeDeEnvio {
  resumen: string;
  problemas: ProblemaDeEnvio[];
}
