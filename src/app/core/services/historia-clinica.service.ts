import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { HistoriaClinicaDetalle } from '../../models/response/historia-clinica-response';
import { ConsultaResponse } from '../../models/response/consulta-response';
import { CerrarConsultaRequest, ConsultaCierreRevisionResponse } from '../../models/request/consulta-request';
import { PrescripcionRequest } from '../../models/request/prescripcion-request';
import { PrescripcionResponse } from '../../models/response/prescripcion-response';
import { DiagnosticoRequest, EstadoDiagnostico } from '../../models/request/diagnostico-request';
import { DiagnosticoResponse } from '../../models/response/diagnostico-response';
import { TratamientoRequest, EstadoTratamiento } from '../../models/request/tratamiento-request';
import { TratamientoResponse } from '../../models/response/tratamiento-response';
import { SugerenciaControlResponse } from '../../models/response/sugerencia-control-response';
import { ArchivoClinicoResponse } from '../../models/response/archivo-clinico-response';
import { Page } from '../../models/response/page';
import { ApiResponse } from '../../models/response/api-response';
import { Observable, from, switchMap } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class HistoriaClinicaService {
  private readonly http            = inject(HttpClient);
  private readonly hcUrl           = `${environment.apiUrl}/medical-records`;
  private readonly citasUrl        = `${environment.apiUrl}/consultations`;
  private readonly recetasUrl      = `${environment.apiUrl}/prescriptions`;
  private readonly diagnosticosUrl = `${environment.apiUrl}/diagnoses`;
  private readonly tratamientosUrl = `${environment.apiUrl}/treatments`;
  private readonly seguimientoUrl  = `${environment.apiUrl}/clinical-follow-up`;
  private readonly baseUrl         = environment.apiUrl;

  buscar(query: { numeroHc?: string; nombrePaciente?: string; nombrePropietario?: string; fechaDesde?: string; fechaHasta?: string; companyId?: number; page?: number; size?: number }) {
    let params = `?page=${query.page || 0}&size=${query.size || 10}`;
    if (query.numeroHc)          params += `&numeroHc=${encodeURIComponent(query.numeroHc)}`;
    if (query.nombrePaciente)    params += `&nombrePaciente=${encodeURIComponent(query.nombrePaciente)}`;
    if (query.nombrePropietario) params += `&nombrePropietario=${encodeURIComponent(query.nombrePropietario)}`;
    if (query.fechaDesde)        params += `&fechaDesde=${encodeURIComponent(query.fechaDesde)}`;
    if (query.fechaHasta)        params += `&fechaHasta=${encodeURIComponent(query.fechaHasta)}`;
    if (query.companyId != null) params += `&companyId=${query.companyId}`;

    return this.http.get<ApiResponse<Page<any>>>(`${this.hcUrl}${params}`);
  }

  getPorMascota(mascotaId: number) {
    return this.http.get<ApiResponse<HistoriaClinicaDetalle>>(`${this.hcUrl}/pet/${mascotaId}`);
  }

  getPorNumeroHc(numeroHc: string) {
    return this.http.get<ApiResponse<HistoriaClinicaDetalle>>(`${this.hcUrl}/numero/${encodeURIComponent(numeroHc)}`);
  }

  actualizarAntecedentes(id: number, request: {
    enfermedades?: string;
    procedimientos?: string;
    antecedentesPersonales?: string;
    antecedentesFamiliares?: string;
    grupoSanguineo?: string;
  }) {
    return this.http.put<ApiResponse<HistoriaClinicaDetalle>>(`${this.hcUrl}/${id}/antecedentes`, request);
  }

  getConsulta(consultaId: number) {
    return this.http.get<ApiResponse<ConsultaResponse>>(`${this.citasUrl}/${consultaId}`);
  }

  cerrarConsulta(consultaId: number, request: CerrarConsultaRequest) {
    return this.http.patch<ApiResponse<ConsultaResponse>>(`${this.citasUrl}/${consultaId}/close`, request);
  }

  revisarCierreConsulta(consultaId: number) {
    return this.http.get<ApiResponse<ConsultaCierreRevisionResponse>>(`${this.citasUrl}/${consultaId}/closure-review`);
  }

  cerrarConsultaAdministrativamente(consultaId: number, version: number) {
    return this.http.patch<ApiResponse<ConsultaResponse>>(`${this.citasUrl}/${consultaId}/administrative-close`, { version });
  }

  reabrirConsulta(consultaId: number) {
    return this.http.patch<ApiResponse<ConsultaResponse>>(`${this.citasUrl}/${consultaId}/reopen`, {});
  }

  crearReceta(consultaId: number, request: PrescripcionRequest) {
    return this.http.post<ApiResponse<PrescripcionResponse>>(`${this.recetasUrl}/consultation/${consultaId}`, request);
  }

  listarRecetas(consultaId: number) {
    return this.http.get<ApiResponse<PrescripcionResponse[]>>(`${this.recetasUrl}/consultation/${consultaId}`);
  }

  actualizarReceta(id: number, request: PrescripcionRequest) {
    return this.http.put<ApiResponse<PrescripcionResponse>>(`${this.recetasUrl}/${id}`, request);
  }

  eliminarReceta(id: number) {
    return this.http.delete<ApiResponse<void>>(`${this.recetasUrl}/${id}`);
  }

  // ===== Diagnósticos =====
  crearDiagnostico(consultaId: number, request: DiagnosticoRequest) {
    return this.http.post<ApiResponse<DiagnosticoResponse>>(`${this.diagnosticosUrl}/consultation/${consultaId}`, request);
  }

  listarDiagnosticos(consultaId: number) {
    return this.http.get<ApiResponse<DiagnosticoResponse[]>>(`${this.diagnosticosUrl}/consultation/${consultaId}`);
  }

  listarDiagnosticosPorMascota(mascotaId: number) {
    return this.http.get<ApiResponse<DiagnosticoResponse[]>>(`${this.diagnosticosUrl}/pets/${mascotaId}`);
  }

  actualizarDiagnostico(id: number, request: DiagnosticoRequest) {
    return this.http.put<ApiResponse<DiagnosticoResponse>>(`${this.diagnosticosUrl}/${id}`, request);
  }

  cambiarEstadoDiagnostico(id: number, estado: EstadoDiagnostico) {
    return this.http.patch<ApiResponse<DiagnosticoResponse>>(`${this.diagnosticosUrl}/${id}/status?estado=${estado}`, {});
  }

  eliminarDiagnostico(id: number) {
    return this.http.delete<ApiResponse<void>>(`${this.diagnosticosUrl}/${id}`);
  }

  // ===== Tratamientos =====
  crearTratamiento(consultaId: number, request: TratamientoRequest) {
    return this.http.post<ApiResponse<TratamientoResponse>>(`${this.tratamientosUrl}/consultation/${consultaId}`, request);
  }

  listarTratamientos(consultaId: number) {
    return this.http.get<ApiResponse<TratamientoResponse[]>>(`${this.tratamientosUrl}/consultation/${consultaId}`);
  }

  listarTratamientosPorMascota(mascotaId: number) {
    return this.http.get<ApiResponse<TratamientoResponse[]>>(`${this.tratamientosUrl}/pets/${mascotaId}`);
  }

  actualizarTratamiento(id: number, request: TratamientoRequest) {
    return this.http.put<ApiResponse<TratamientoResponse>>(`${this.tratamientosUrl}/${id}`, request);
  }

  cambiarEstadoTratamiento(id: number, estado: EstadoTratamiento) {
    return this.http.patch<ApiResponse<TratamientoResponse>>(`${this.tratamientosUrl}/${id}/status?estado=${estado}`, {});
  }

  eliminarTratamiento(id: number) {
    return this.http.delete<ApiResponse<void>>(`${this.tratamientosUrl}/${id}`);
  }

  // ===== Sugerencias de control =====
  listarSugerenciasControl(dias: number = 7) {
    return this.http.get<ApiResponse<SugerenciaControlResponse[]>>(`${this.seguimientoUrl}/suggestions?dias=${dias}`);
  }

  buscarRecetas(filters: {
    query?: string;
    companyId?: number;
    nombreMascota?: string;
    numeroMicrochip?: string;
    numeroDocumentoApoderado?: string;
    numeroDocumentoEmpleado?: string;
    numeroHc?: string;
    fechaDesde?: string;
    fechaHasta?: string;
  }, page: number = 0, size: number = 10) {
    let params = `?query=${encodeURIComponent(filters.query || '')}&page=${page}&size=${size}`;
    if (filters.companyId != null) params += `&companyId=${filters.companyId}`;
    if (filters.nombreMascota) params += `&nombreMascota=${encodeURIComponent(filters.nombreMascota)}`;
    if (filters.numeroMicrochip) params += `&numeroMicrochip=${encodeURIComponent(filters.numeroMicrochip)}`;
    if (filters.numeroDocumentoApoderado) params += `&numeroDocumentoApoderado=${encodeURIComponent(filters.numeroDocumentoApoderado)}`;
    if (filters.numeroDocumentoEmpleado) params += `&numeroDocumentoEmpleado=${encodeURIComponent(filters.numeroDocumentoEmpleado)}`;
    if (filters.numeroHc) params += `&numeroHc=${encodeURIComponent(filters.numeroHc)}`;
    if (filters.fechaDesde) params += `&fechaDesde=${filters.fechaDesde}`;
    if (filters.fechaHasta) params += `&fechaHasta=${filters.fechaHasta}`;
    return this.http.get<ApiResponse<Page<PrescripcionResponse>>>(`${this.recetasUrl}${params}`);
  }

  listarArchivos(consultaId: number) {
    return this.http.get<ApiResponse<ArchivoClinicoResponse[]>>(`${this.citasUrl}/${consultaId}/files`);
  }

  subirArchivo(consultaId: number, file: File, tipo: string, descripcion: string, fechaDocumento: string) {
    const form = new FormData();
    form.append('file', file);
    form.append('tipo', tipo);
    form.append('descripcion', descripcion);
    form.append('fechaDocumento', fechaDocumento);
    return this.http.post<ApiResponse<ArchivoClinicoResponse>>(`${this.citasUrl}/${consultaId}/files`, form);
  }

  obtenerContenidoArchivo(consultaId: number, id: number, descargar = false): Observable<Blob> {
    const base = `${this.citasUrl}/${consultaId}/files/${id}`;
    return this.http.get<ApiResponse<{ url?: string }>>(`${base}/content-url?descargar=${descargar}`).pipe(
      switchMap(({ data }) => data?.url
        ? from(fetch(data.url, { referrerPolicy: 'no-referrer' }).then(respuesta => {
            if (!respuesta.ok) throw new Error('No se pudo descargar el archivo');
            return respuesta.blob();
          }))
        : this.http.get(`${base}/content?descargar=${descargar}`, { responseType: 'blob' }))
    );
  }

  eliminarArchivo(consultaId: number, id: number) {
    return this.http.delete<ApiResponse<void>>(`${this.citasUrl}/${consultaId}/files/${id}`);
  }
}
