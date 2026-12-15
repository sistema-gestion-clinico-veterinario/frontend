import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { firstValueFrom, of, throwError } from 'rxjs';
import { AvisoHorarioCajaService } from './aviso-horario-caja.service';
import { CajaService } from './caja.service';
import { AuthStore } from '../../store/auth.store';

describe('AvisoHorarioCajaService', () => {
  let service: AvisoHorarioCajaService;
  let cajaService: CajaService;
  let authStore: InstanceType<typeof AuthStore>;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule] });
    service = TestBed.inject(AvisoHorarioCajaService);
    cajaService = TestBed.inject(CajaService);
    authStore = TestBed.inject(AuthStore);
    iniciarSesion('COMPANY_ADMIN');
  });

  const iniciarSesion = (proposito: string) =>
    authStore.setAuth({ roles: ['ROLE_X'], companyId: 7, activeRolePurpose: proposito, menu: [] } as any);

  const respuesta = (data: any) => of({ success: true, message: 'ok', data });

  it('devuelve null sin consultar si quien edita no es administrador', async () => {
    iniciarSesion('CUSTOM');
    const consulta = spyOn(cajaService, 'avisoHorarioCajero');

    expect(await firstValueFrom(service.consultar(5))).toBeNull();
    expect(consulta).not.toHaveBeenCalled();
  });

  it('devuelve null si la persona no es cajera de ningún punto', async () => {
    spyOn(cajaService, 'avisoHorarioCajero').and.returnValue(respuesta({ nombre: 'Ana', puntos: [], horario: null, sinHorario: false }));

    expect(await firstValueFrom(service.consultar(5))).toBeNull();
  });

  it('avisa que solo podrá abrir la caja dentro de su horario', async () => {
    spyOn(cajaService, 'avisoHorarioCajero').and.returnValue(respuesta({ nombre: 'Ana Pérez', puntos: ['Caja 1'], horario: 'Lun–Vie 08:00–13:00', sinHorario: false }));

    const mensaje = await firstValueFrom(service.consultar(5));

    expect(mensaje).toContain('Ana Pérez es cajero de la caja «Caja 1»');
    expect(mensaje).toContain('Lun–Vie 08:00–13:00');
  });

  it('avisa que no podrá abrir las cajas si se quedó sin horario', async () => {
    spyOn(cajaService, 'avisoHorarioCajero').and.returnValue(respuesta({ nombre: 'Ana Pérez', puntos: ['Caja 1', 'Caja 2'], horario: null, sinHorario: true }));

    const mensaje = await firstValueFrom(service.consultar(5));

    expect(mensaje).toContain('las cajas «Caja 1», «Caja 2»');
    expect(mensaje).toContain('no podrá abrirlas');
  });

  it('un error de la consulta no interrumpe el guardado del horario', async () => {
    spyOn(cajaService, 'avisoHorarioCajero').and.returnValue(throwError(() => new Error('403')));

    expect(await firstValueFrom(service.consultar(5))).toBeNull();
  });

  it('sin empleado no consulta', async () => {
    const consulta = spyOn(cajaService, 'avisoHorarioCajero');

    expect(await firstValueFrom(service.consultar(null))).toBeNull();
    expect(consulta).not.toHaveBeenCalled();
  });
});
