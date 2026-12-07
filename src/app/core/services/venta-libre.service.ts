import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../models/response/api-response';
import { VentaLibreResponse, VentaLibreResumenResponse } from '../../models/response/venta-libre-response';
import { Page } from '../../models/response/page';
import { VentaLibreRequest } from '../../models/request/venta-libre-request';

@Injectable({
  providedIn: 'root'
})
export class VentaLibreService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/ventas-libres`;

  registrar(request: VentaLibreRequest) {
    return this.http.post<ApiResponse<VentaLibreResponse>>(this.url, request);
  }

  obtener(id: number) {
    return this.http.get<ApiResponse<VentaLibreResponse>>(`${this.url}/${id}`);
  }

  listar(companyId?: number, page = 0, size = 10, desde?: string, hasta?: string) {
    let params = new HttpParams().set('page', page).set('size', size);
    if (companyId != null) params = params.set('companyId', companyId);
    if (desde) params = params.set('desde', desde);
    if (hasta) params = params.set('hasta', hasta);
    return this.http.get<ApiResponse<Page<VentaLibreResumenResponse>>>(this.url, { params });
  }
}
