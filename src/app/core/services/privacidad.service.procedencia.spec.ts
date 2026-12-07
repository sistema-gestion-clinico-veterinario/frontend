import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ETIQUETAS_DATO_PERSONAL } from '../constants/privacidad.constants';
import { AuthStore } from '../../store/auth.store';
import { PrivacidadService } from './privacidad.service';

describe('PrivacidadService (procedencia de los datos)', () => {
  let http: HttpTestingController;
  let servicio: PrivacidadService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthStore, useValue: { companyId: () => 8, activeRoleId: () => 3 } }
      ]
    });
    http = TestBed.inject(HttpTestingController);
    servicio = TestBed.inject(PrivacidadService);
  });

  afterEach(() => http.verify());

  it('consulta la procedencia del cliente indicado', () => {
    let recibido: unknown;
    servicio.procedenciaDelCliente(41).subscribe(res => recibido = res.data);

    const peticion = http.expectOne(r => r.url.endsWith('/clients/guardians/41/procedencia'));
    expect(peticion.request.method).toBe('GET');
    peticion.flush({ success: true, message: 'ok', data: [{ id: 1, evento: 'ALTA' }] });

    expect(recibido).toEqual([{ id: 1, evento: 'ALTA' }] as never);
  });

  it('todos los datos que registra el servidor tienen una etiqueta legible', () => {
    const codigos = ['nombre', 'apellido', 'correo', 'tipo_documento', 'numero_documento', 'genero',
      'fecha_nacimiento', 'telefono', 'direccion', 'referencias', 'observaciones'];

    expect(codigos.filter(c => !ETIQUETAS_DATO_PERSONAL[c])).toEqual([]);
  });
});
