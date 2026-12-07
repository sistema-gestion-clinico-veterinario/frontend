export interface AlertaDescargaMasiva {
  id: number;
  usuarioId: number;
  usuarioCorreo: string | null;
  descargas: number;
  umbral: number;
  ventanaMinutos: number;
  detectadaAt: string;
  actualizadaAt: string;
  revisada: boolean;
  revisadaAt: string | null;
}

export interface ResumenAlertasDescarga {
  pendientes: number;
  umbral: number;
  ventanaMinutos: number;
  alertas: AlertaDescargaMasiva[];
}
