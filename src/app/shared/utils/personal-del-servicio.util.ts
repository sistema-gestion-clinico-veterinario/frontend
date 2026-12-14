export interface EmpleadoHabilitable {
  id: number;
  nombre: string;
  apellido: string;
  tipoEmpleadoIds: number[];
  especialidadIds: number[];
}

export interface RequisitoDeServicio {
  tipoEmpleadoId?: number | null;
  especialidadId?: number | null;
}

export interface OpcionDePersonal {
  label: string;
  value: number;
}

export function personalDelServicio(
  empleados: EmpleadoHabilitable[],
  servicio: RequisitoDeServicio | null | undefined
): OpcionDePersonal[] {
  const tipoRequerido = servicio?.tipoEmpleadoId;
  const especialidadRequerida = servicio?.especialidadId;
  return empleados
    .filter(e => !tipoRequerido
      || (e.tipoEmpleadoIds.includes(tipoRequerido)
        && (!especialidadRequerida || e.especialidadIds.includes(especialidadRequerida))))
    .map(e => ({ label: `${e.nombre} ${e.apellido}`, value: e.id }));
}
