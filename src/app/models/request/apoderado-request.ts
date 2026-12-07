export interface ApoderadoRequest {
  id?: number;
  nombre: string;
  apellido: string;
  email: string;
  username?: string;
  telefono: string;
  tipoDocumento: string;
  numeroDocumento: string;
  direccion?: string;
  genero: string;
  fechaNacimiento?: string;
  referencias?: string;
  observaciones?: string;
  companyId?: number;
  roleIds?: number[];
  avisoInformado?: boolean;
  consentimientoRecordatorios?: boolean | null;
  habilitarAccesoPortal?: boolean;
}
