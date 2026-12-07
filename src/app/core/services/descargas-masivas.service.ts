import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../../environments/environment';
import { AlertaDescargaMasiva, ResumenAlertasDescarga } from '../../models/privacy/descargas-masivas.model';
import { ApiResponse } from '../../models/response/api-response';

@Injectable({ providedIn: 'root' })
export class DescargasMasivasService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/admin/seguridad/descargas-masivas`;

  listar(soloPendientes: boolean) {
    const params = new HttpParams().set('soloPendientes', soloPendientes);
    return this.http.get<ApiResponse<ResumenAlertasDescarga>>(this.base, { params });
  }

  marcarRevisada(id: number) {
    return this.http.post<ApiResponse<AlertaDescargaMasiva>>(`${this.base}/${id}/revisada`, {});
  }
}
