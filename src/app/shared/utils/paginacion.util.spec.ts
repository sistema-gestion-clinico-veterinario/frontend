import { normalizarCambioPagina } from './paginacion.util';

describe('normalizarCambioPagina', () => {
  it('vuelve a la primera página cuando cambia el tamaño', () => {
    expect(normalizarCambioPagina({ first: 20, rows: 100, page: 0 }, 10)).toEqual({ first: 0, rows: 100, page: 0 });
  });

  it('conserva la página cuando el tamaño no cambia', () => {
    expect(normalizarCambioPagina({ first: 20, rows: 10, page: 2 }, 10)).toEqual({ first: 20, rows: 10, page: 2 });
  });

  it('usa 10 filas si el evento no trae tamaño', () => {
    expect(normalizarCambioPagina({}, 10)).toEqual({ first: 0, rows: 10, page: 0 });
  });
});
