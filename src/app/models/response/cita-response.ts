import { EstadoCita } from "../../core/enums/estado-cita.enum";

export interface CitaResponse {
  id: number;
  version: number;
  mascotaId: number;
  mascotaNombre: string;
  apoderadoId: number;
  apoderadoNombre: string;
  apoderadoEmail?: string;
  requiereAvisoManual?: boolean;
  telefonoAviso?: string | null;
  veterinarioId: number;
  veterinarioNombre: string;
  servicioId?: number;
  servicioNombre?: string;
  requiereConsultaClinica?: boolean;
  tipoControlPreventivo?: 'VACUNACION' | 'DESPARASITACION' | null;
  motivoCita: string;
  fechaHoraInicio: string;
  fechaHoraFin: string;
  duracionMinutos: number;
  estado: EstadoCita;
  notas?: string;
  consultaId?: number;
  esEmergencia: boolean;
  fueraDeHorario?: boolean;
  datosPendientes?: boolean;
  reservaNombreContacto?: string | null;
  reservaTelefono?: string | null;
  totalServicio?: number;
  montoPagado?: number;
  controlPreventivoIds?: number[];
}
