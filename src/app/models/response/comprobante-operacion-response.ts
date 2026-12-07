import { CuentaCitaResponse } from './cuenta-cita-response';
import { PagoResponse } from './pago-response';
import { VentaLibreResponse } from './venta-libre-response';

export interface ComprobanteOperacionResponse {
  tipo: 'CITA' | 'VENTA';
  pago?: PagoResponse | null;
  cuenta?: CuentaCitaResponse | null;
  venta?: VentaLibreResponse | null;
}
