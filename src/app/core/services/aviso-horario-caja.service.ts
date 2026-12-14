import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of } from 'rxjs';
import { AuthStore } from '../../store/auth.store';
import { CajaService } from './caja.service';

@Injectable({ providedIn: 'root' })
export class AvisoHorarioCajaService {
  private readonly cajaService = inject(CajaService);
  private readonly authStore = inject(AuthStore);

  consultar(empleadoId: number | null | undefined): Observable<string | null> {
    const companyId = this.authStore.selectedEnterprise()?.establishmentId ?? this.authStore.companyId() ?? 0;
    const esAdmin = this.authStore.isSuperAdmin() || this.authStore.activeRolePurpose() === 'COMPANY_ADMIN';
    if (!esAdmin || !companyId || !empleadoId) return of(null);
    return this.cajaService.avisoHorarioCajero(companyId, empleadoId).pipe(
      map(res => this.mensaje(res.data)),
      catchError(() => of(null))
    );
  }

  private mensaje(aviso: { nombre: string; puntos: string[]; horario: string | null; sinHorario: boolean } | null | undefined): string | null {
    if (!aviso || aviso.puntos.length === 0) return null;
    const puntos = aviso.puntos.length === 1 ? `la caja «${aviso.puntos[0]}»` : `las cajas ${aviso.puntos.map(p => `«${p}»`).join(', ')}`;
    return aviso.sinHorario
      ? `${aviso.nombre} es cajero de ${puntos} pero ya no tiene horario registrado: no podrá abrirlas.`
      : `${aviso.nombre} es cajero de ${puntos}. Solo podrá abrirlas dentro de su horario: ${aviso.horario ?? 'turnos por fecha'}.`;
  }
}
