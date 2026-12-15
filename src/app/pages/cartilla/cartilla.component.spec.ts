import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { CartillaComponent } from './cartilla.component';
import { CartillaService } from '../../core/services/cartilla.service';
import { ControlPreventivoService } from '../../core/services/control-preventivo.service';
import { MascotaService } from '../../core/services/mascota.service';
import { ServicioService } from '../../core/services/servicio.service';
import { AuthStore } from '../../store/auth.store';

describe('CartillaComponent', () => {
  let registrar: Subject<any>;
  let cartilla: jasmine.SpyObj<CartillaService>;

  beforeEach(() => {
    registrar = new Subject<any>();
    cartilla = jasmine.createSpyObj('CartillaService', ['registrarVacunacion', 'registrarDesparasitacion', 'editarVacunacion', 'editarDesparasitacion']);
    cartilla.registrarVacunacion.and.returnValue(registrar.asObservable() as any);

    TestBed.configureTestingModule({
      imports: [CartillaComponent],
      providers: [
        { provide: CartillaService, useValue: cartilla },
        { provide: ControlPreventivoService, useValue: {} },
        { provide: MascotaService, useValue: {} },
        { provide: ServicioService, useValue: {} },
        { provide: AuthStore, useValue: {} },
        { provide: Router, useValue: { navigate: () => Promise.resolve(true) } },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: { get: () => null } } } }
      ]
    });
  });

  function prepararAplicacion() {
    const fixture = TestBed.createComponent(CartillaComponent);
    const component = fixture.componentInstance;
    component.mascotaSel.set({ id: 20 } as any);
    component.tipoVacunaId = 50;
    component.fechaAplicacion = '2026-10-19';
    component.servicioId = 40;
    return component;
  }

  it('envía una sola solicitud aunque se confirme dos veces seguidas', () => {
    const component = prepararAplicacion();

    component.guardar();
    component.guardar();

    expect(cartilla.registrarVacunacion).toHaveBeenCalledTimes(1);
    expect(component.guardando()).toBeTrue();
  });

  it('libera el botón cuando el registro falla para poder reintentar', () => {
    const component = prepararAplicacion();

    component.guardar();
    registrar.error({ error: { message: 'Ya existe un registro' } });

    expect(component.guardando()).toBeFalse();
  });

  it('avisa cuando la especie no tiene vacunas ni desparasitantes en el catálogo', () => {
    const component = prepararAplicacion();
    component.mascotaSel.set({ id: 20, especie: 'GATO' } as any);

    component.tiposVacuna.set([]);
    expect(component.sinCatalogo()).toBeTrue();
    expect(component.mensajeSinCatalogo()).toContain('No hay vacunas registradas para gato');

    component.cambiarModo('DESPARASITACION');
    component.tiposDesparasitante.set([]);
    expect(component.sinCatalogo()).toBeTrue();
    expect(component.mensajeSinCatalogo()).toContain('No hay desparasitantes registrados para gato');

    component.tiposDesparasitante.set([{ id: 1, nombre: 'Drontal' } as any]);
    expect(component.sinCatalogo()).toBeFalse();
  });

  it('envía lote, vencimiento, dosis y vía junto con la aplicación', () => {
    const component = prepararAplicacion();
    component.lote = 'L-123';
    component.fechaVencimientoProducto = '2027-05-01';
    component.dosis = 1;
    component.unidadDosis = 'ml';
    component.viaAdministracion = 'Subcutánea';

    component.guardar();

    expect(cartilla.registrarVacunacion).toHaveBeenCalledWith(jasmine.objectContaining({
      lote: 'L-123', fechaVencimientoProducto: '2027-05-01', dosis: 1, unidadDosis: 'ml', viaAdministracion: 'Subcutánea'
    }));
  });

  it('abre la edición con los datos de la aplicación y guarda los cambios', () => {
    const component = prepararAplicacion();
    cartilla.editarVacunacion.and.returnValue(of({ data: undefined } as any));
    spyOn<any>(component, 'recargarMascota');
    const aplicacion = {
      id: 90, tipo: 'VACUNACION', nombreControl: 'Antirrábica', fechaAplicacion: '2026-10-01',
      lote: 'L-1', dosis: 1, unidadDosis: 'ml', intervaloCantidad: 12, intervaloUnidad: 'MESES'
    } as any;

    component.editarAplicacion(aplicacion);
    expect(component.aplicacionEditando()).toBe(aplicacion);
    expect(component.edicion().lote).toBe('L-1');

    component.campoEdicion('lote', ' L-2 ');
    component.guardarEdicion();

    expect(cartilla.editarVacunacion).toHaveBeenCalledWith(90, jasmine.objectContaining({
      fechaAplicacion: '2026-10-01', lote: 'L-2', dosis: 1, unidadDosis: 'ml', intervaloCantidad: 12, intervaloUnidad: 'MESES'
    }));
    expect(component.aplicacionEditando()).toBeNull();
  });

  it('no guarda la edición con fecha futura ni con dosis sin unidad', () => {
    const component = prepararAplicacion();
    component.editarAplicacion({ id: 91, tipo: 'DESPARASITACION', nombreControl: 'Drontal', fechaAplicacion: '2026-10-01' } as any);

    component.campoEdicion('fechaAplicacion', '2999-01-01');
    component.guardarEdicion();
    component.campoEdicion('fechaAplicacion', '2026-10-01');
    component.campoEdicion('dosis', 2);
    component.guardarEdicion();

    expect(cartilla.editarDesparasitacion).not.toHaveBeenCalled();
    expect(component.aplicacionEditando()).not.toBeNull();
  });

  it('mantiene abierta la edición y libera el botón cuando el servidor la rechaza', () => {
    const component = prepararAplicacion();
    cartilla.editarVacunacion.and.returnValue(throwError(() => ({ error: { message: 'Active la aplicacion para poder editarla' } })));
    component.editarAplicacion({ id: 92, tipo: 'VACUNACION', nombreControl: 'Parvo', fechaAplicacion: '2026-10-01' } as any);

    component.guardarEdicion();

    expect(component.guardandoEdicion()).toBeFalse();
    expect(component.aplicacionEditando()).not.toBeNull();
  });
});
