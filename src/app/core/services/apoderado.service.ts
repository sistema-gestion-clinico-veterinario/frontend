import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpContext } from '@angular/common/http';
import { ApiResponse } from '../../models/response/api-response';
import { Page } from '../../models/response/page';
import { ApoderadoListResponse } from '../../models/response/apoderado-list-response';
import { ReenvioMasivoInvitaciones } from '../../models/response/reenvio-masivo-invitaciones';
import { ApoderadoEstadoResponse, TipoInactividad } from '../../models/response/apoderado-estado-response';
import { cuerpoDeEstado } from '../../shared/utils/person-status';
import { environment } from '../../../environments/environment';
import { ApoderadoRequest } from '../../models/request/apoderado-request';
import { UserProfileDTO } from '../../models/response/user-profile-dto';
import { CitaResponse } from '../../models/response/cita-response';
import { SKIP_GLOBAL_LOADING } from '../interceptors/api.interceptor';
import { MascotaRequest } from '../../models/request/mascota-request';
import { MascotaResponse } from '../../models/response/mascota-response';

@Injectable({
  providedIn: 'root'
})
export class ApoderadoService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/clients/guardians`;

  listar(companyId?: number, nombre?: string, numeroDocumento?: string, page: number = 0, size: number = 10, skipLoading: boolean = false) {
    let params = `?page=${page}&size=${size}`;
    if (companyId !== undefined && companyId !== null) {
      params += `&companyId=${companyId}`;
    }
    if (nombre) params += `&nombre=${encodeURIComponent(nombre)}`;
    if (numeroDocumento) params += `&numeroDocumento=${encodeURIComponent(numeroDocumento)}`;

    const context = skipLoading ? new HttpContext().set(SKIP_GLOBAL_LOADING, true) : undefined;
    return this.http.get<ApiResponse<Page<ApoderadoListResponse>>>(`${this.apiUrl}${params}`, { context });
  }

  getById(id: number) {
    return this.http.get<ApiResponse<ApoderadoRequest>>(`${this.apiUrl}/${id}`);
  }

  registrar(data: ApoderadoRequest) {
    return this.http.post<ApiResponse<UserProfileDTO>>(this.apiUrl, data);
  }

  registrarConPrimeraMascota(cliente: ApoderadoRequest, mascota: Omit<MascotaRequest, 'apoderadoId'>) {
    return this.http.post<ApiResponse<{ cliente: UserProfileDTO; mascota: MascotaResponse }>>(
      `${this.apiUrl}/onboarding`, { cliente, mascota });
  }

  actualizar(id: number, data: ApoderadoRequest) {
    return this.http.put<ApiResponse<UserProfileDTO>>(`${this.apiUrl}/${id}`, data);
  }

  cambiarEstado(id: number, active: boolean, opciones: { tipo?: TipoInactividad; reason?: string } = {}) {
    return this.http.patch<ApiResponse<ApoderadoEstadoResponse>>(
      `${this.apiUrl}/${id}/status?active=${active}`, cuerpoDeEstado(opciones));
  }

  reenviarInvitacion(id: number) {
    return this.http.post<ApiResponse<void>>(`${this.apiUrl}/${id}/resend-invitation`, {});
  }

  reenviarInvitaciones(ids: number[], companyId?: number) {
    const params = companyId !== undefined && companyId !== null ? `?companyId=${companyId}` : '';
    return this.http.post<ApiResponse<ReenvioMasivoInvitaciones>>(`${this.apiUrl}/resend-invitations${params}`, { ids });
  }

  avanceReenvioInvitaciones(loteId: number) {
    return this.http.get<ApiResponse<ReenvioMasivoInvitaciones>>(`${this.apiUrl}/resend-invitations/${loteId}`);
  }

  habilitarAccesoPortal(id: number) {
    return this.http.post<ApiResponse<void>>(`${this.apiUrl}/${id}/portal-access`, {});
  }

  revocarAccesoPortal(id: number, reason?: string) {
    return this.http.delete<ApiResponse<void>>(`${this.apiUrl}/${id}/portal-access`, {
      body: { reason: reason?.trim() || null }
    });
  }

  requestPasswordReset(userId: number, email: string, companyId?: number | null) {
    return this.http.post<ApiResponse<void>>(`${environment.apiUrl}/admin/users/reset-password`, {
      userId,
      email,
      companyId: companyId ?? null
    });
  }

  citasConflictivas(id: number) {
    return this.http.get<ApiResponse<CitaResponse[]>>(`${this.apiUrl}/${id}/conflicting-appointments`);
  }

  eliminar(id: number) {
    return this.http.delete<ApiResponse<ApoderadoEstadoResponse>>(`${this.apiUrl}/${id}`);
  }

  getPortalPerfil() {
    return this.http.get<ApiResponse<ApoderadoRequest>>(`${environment.apiUrl}/clients/portal/profile`);
  }

  getPortalMascotas() {
    const context = new HttpContext().set(SKIP_GLOBAL_LOADING, true);
    return this.http.get<ApiResponse<any[]>>(`${environment.apiUrl}/clients/portal/pets`, { context });
  }

  getPortalMascotasPaginated(page: number = 0, size: number = 6, nombre?: string, especie?: string, activo?: boolean) {
    let params = `?page=${page}&size=${size}`;
    if (nombre) params += `&nombre=${nombre}`;
    if (especie) params += `&especie=${especie}`;
    if (activo !== undefined && activo !== null) params += `&activo=${activo}`;
    const context = new HttpContext().set(SKIP_GLOBAL_LOADING, true);
    return this.http.get<ApiResponse<Page<any>>>(`${environment.apiUrl}/clients/portal/pets/paginated${params}`, { context });
  }

  updatePortalMascota(mascotaId: number, request: { peso?: number | null; fotoUrl?: string | null }) {
    return this.http.put<ApiResponse<any>>(`${environment.apiUrl}/clients/portal/pets/${mascotaId}`, request);
  }

  getPortalMascotaHistoria(mascotaId: number) {
    const context = new HttpContext().set(SKIP_GLOBAL_LOADING, true);
    return this.http.get<ApiResponse<any>>(`${environment.apiUrl}/clients/portal/pets/${mascotaId}/medical-record`, { context });
  }

  getPortalCitas() {
    return this.http.get<ApiResponse<Page<any>>>(`${environment.apiUrl}/clients/portal/appointments`);
  }

  getPortalCitasFiltradas(mascotaId?: number, page: number = 0, size: number = 10) {
    let params = `?page=${page}&size=${size}`;
    if (mascotaId) params += `&mascotaId=${mascotaId}`;
    return this.http.get<ApiResponse<Page<any>>>(`${environment.apiUrl}/clients/portal/appointments${params}`);
  }

  getPortalRecetas() {
    return this.http.get<ApiResponse<any[]>>(`${environment.apiUrl}/clients/portal/prescriptions`);
  }

  getPortalServicios() {
    return this.http.get<ApiResponse<any[]>>(`${environment.apiUrl}/clients/portal/services`);
  }

  getPortalEmpleados(servicioId?: number) {
    const params = servicioId ? `?servicioId=${servicioId}` : '';
    return this.http.get<ApiResponse<any[]>>(`${environment.apiUrl}/clients/portal/employees${params}`);
  }

  getPortalEmpleadoHorario(empleadoId: number) {
    return this.http.get<ApiResponse<any[]>>(`${environment.apiUrl}/clients/portal/employees/${empleadoId}/schedule`);
  }

  getPortalDisponibilidad(empleadoId: number, fecha: string, servicioId: number) {
    return this.http.get<ApiResponse<string[]>>(`${environment.apiUrl}/clients/portal/availability?empleadoId=${empleadoId}&fecha=${fecha}&servicioId=${servicioId}`);
  }

  crearPortalCita(request: any) {
    return this.http.post<ApiResponse<any>>(`${environment.apiUrl}/clients/portal/appointments`, request);
  }

  updatePortalCita(id: number, request: any) {
    return this.http.put<ApiResponse<any>>(`${environment.apiUrl}/clients/portal/appointments/${id}`, request);
  }

  reschedulePortalCita(id: number, request: any) {
    return this.http.put<ApiResponse<any>>(`${environment.apiUrl}/clients/portal/appointments/${id}/reschedule`, request);
  }

  cancelarPortalCita(id: number, motivo: string) {
    return this.http.patch<ApiResponse<void>>(`${environment.apiUrl}/clients/portal/appointments/${id}/cancel?motivo=${encodeURIComponent(motivo)}`, {});
  }
}
