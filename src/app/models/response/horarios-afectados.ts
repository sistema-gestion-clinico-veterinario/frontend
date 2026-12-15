export interface TurnoAfectado {
  diaSemana: string;
  horaInicio: string;
  horaFin: string;
  motivo: 'FUERA_DE_HORARIO' | 'CLINICA_CERRADA';
  semanal: boolean;
  fechas: number;
  desde: string | null;
  hasta: string | null;
}

export interface EmpleadoAfectado {
  empleadoId: number;
  nombre: string;
  cargo: string;
  turnos: TurnoAfectado[];
}

export interface HorariosAfectados {
  totalEmpleados: number;
  totalTurnos: number;
  empleados: EmpleadoAfectado[];
}
