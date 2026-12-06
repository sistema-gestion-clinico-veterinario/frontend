import { TestBed } from '@angular/core/testing';
import { RouteMapperService } from './route-mapper.service';

describe('RouteMapperService', () => {
  let service: RouteMapperService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(RouteMapperService);
  });

  it('maps known backend view codes to frontend routes', () => {
    expect(service.getRoute('VISTA_CITAS_AGENDA_ADMIN')).toBe('/admin/citas/agenda');
    expect(service.getRoute('VISTA_HISTORIAS_CONSULTA_EMP')).toBe('/empleado/historias-clinicas/consulta/:consultaId');
  });

  it('returns null for unknown view codes', () => {
    expect(service.getRoute('VISTA_INEXISTENTE')).toBeNull();
  });

  it('maps view codes to veterinary icons and returns null when there is none', () => {
    expect(service.getVetIcon('VISTA_MASCOTAS')).toBe('huella');
    expect(service.getVetIcon('VISTA_CITAS_AGENDA')).toBe('calendario');
    expect(service.getVetIcon('VISTA_INEXISTENTE')).toBeNull();
  });

});
