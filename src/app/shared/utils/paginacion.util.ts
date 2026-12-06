export interface CambioPagina {
  first: number;
  rows: number;
  page: number;
}

export function normalizarCambioPagina(
  event: { first?: number; rows?: number; page?: number },
  tamanoActual: number
): CambioPagina {
  const rows = Number(event.rows) || 10;
  if (rows !== tamanoActual) {
    return { first: 0, rows, page: 0 };
  }
  const page = Number(event.page) || 0;
  return { first: page * rows, rows, page };
}
