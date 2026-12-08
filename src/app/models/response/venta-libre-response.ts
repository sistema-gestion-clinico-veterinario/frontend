export interface VentaLibreDetalleResponse {
  productoId: number;
  productoNombre: string;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
}

export type VentaLibreResumenResponse = Omit<VentaLibreResponse, 'items'> & { items?: VentaLibreDetalleResponse[] | null };

export interface VentaLibreResponse {
  id: number;
  numeroVenta: string;
  clienteNombre?: string;
  items: VentaLibreDetalleResponse[];
  total: number;
  metodoPago: string;
  referenciaOperacion?: string | null;
  ultimosDigitos?: string | null;
  montoRecibido?: number;
  cambio?: number;
  fecha: string;
}
