import { EmpleadoHabilitable, personalDelServicio } from './personal-del-servicio.util';

describe('personalDelServicio', () => {
  const veterinaria: EmpleadoHabilitable = { id: 1, nombre: 'Ana', apellido: 'Paz', tipoEmpleadoIds: [10], especialidadIds: [100] };
  const veterinarioGeneral: EmpleadoHabilitable = { id: 2, nombre: 'Luis', apellido: 'Rojas', tipoEmpleadoIds: [10], especialidadIds: [] };
  const groomer: EmpleadoHabilitable = { id: 3, nombre: 'Eva', apellido: 'Soto', tipoEmpleadoIds: [20], especialidadIds: [] };
  const todos = [veterinaria, veterinarioGeneral, groomer];

  it('lista a todo el personal si el servicio no exige un tipo', () => {
    expect(personalDelServicio(todos, {}).map(o => o.value)).toEqual([1, 2, 3]);
    expect(personalDelServicio(todos, undefined).map(o => o.value)).toEqual([1, 2, 3]);
  });

  it('lista solo al personal del tipo que exige el servicio, sea o no veterinario', () => {
    expect(personalDelServicio(todos, { tipoEmpleadoId: 20 }).map(o => o.value)).toEqual([3]);
    expect(personalDelServicio(todos, { tipoEmpleadoId: 10 }).map(o => o.value)).toEqual([1, 2]);
  });

  it('exige además la especialidad cuando el servicio la pide', () => {
    expect(personalDelServicio(todos, { tipoEmpleadoId: 10, especialidadId: 100 }).map(o => o.value)).toEqual([1]);
  });

  it('devuelve el nombre completo como etiqueta', () => {
    expect(personalDelServicio(todos, { tipoEmpleadoId: 20 })).toEqual([{ label: 'Eva Soto', value: 3 }]);
  });

  it('devuelve vacío si nadie cumple', () => {
    expect(personalDelServicio(todos, { tipoEmpleadoId: 99 })).toEqual([]);
  });

  it('un empleado con varios tipos aparece en cada servicio que le corresponde', () => {
    const mixto: EmpleadoHabilitable = { id: 4, nombre: 'Ivo', apellido: 'Gil', tipoEmpleadoIds: [10, 20], especialidadIds: [] };
    expect(personalDelServicio([mixto], { tipoEmpleadoId: 10 }).length).toBe(1);
    expect(personalDelServicio([mixto], { tipoEmpleadoId: 20 }).length).toBe(1);
  });
});
