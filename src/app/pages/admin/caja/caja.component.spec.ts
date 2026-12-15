import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CajaComponent } from './caja.component';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { NEVER, of, throwError } from 'rxjs';
import { PuntoCobro } from '../../../models/response/punto-cobro';

describe('CajaComponent', () => {
  let component: CajaComponent;
  let fixture: ComponentFixture<CajaComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CajaComponent, HttpClientTestingModule],
    })
    .compileComponents();

    fixture = TestBed.createComponent(CajaComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('responsables de la caja', () => {
    it('muestra el nombre de la persona, no su correo', () => {
      expect(component.responsable('Ana Pérez', 'ana@example.test')).toBe('Ana Pérez');
    });

    it('si no se pudo resolver el nombre muestra el correo guardado', () => {
      expect(component.responsable(null, 'ana@example.test')).toBe('ana@example.test');
      expect(component.responsable('', 'ana@example.test')).toBe('ana@example.test');
    });

    it('sin nombre ni correo muestra una raya', () => {
      expect(component.responsable(undefined, undefined)).toBe('—');
    });
  });

  describe('puntos de cobro', () => {
    const punto = (parcial: Partial<PuntoCobro> = {}): PuntoCobro => ({
      id: 1, nombre: 'Mostrador 1', activa: true, vinculada: false, dispositivoNombre: null, dispositivoInfo: null, vinculadaAt: null,
      ultimoUsoAt: null, esEsteEquipo: false, sesionAbierta: false, abiertaPorNombre: null, ...parcial
    });
    let cajaService: any;
    let aviso: jasmine.Spy;
    const texto = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

    beforeEach(() => {
      (component as any).authStore.setAuth({ roles: ['ROLE_ADMIN'], companyId: 7, activeRolePurpose: 'COMPANY_ADMIN', menu: [] } as any);
      cajaService = (component as any).cajaService;
      aviso = spyOn((component as any).messageService, 'add');
    });

    it('un administrador puede gestionar los puntos de cobro; el personal no', () => {
      expect(component.puedeGestionarPuntos()).toBeTrue();
      (component as any).authStore.setAuth({ roles: ['ROLE_X'], companyId: 7, activeRolePurpose: 'CUSTOM', menu: [] } as any);
      expect(component.puedeGestionarPuntos()).toBeFalse();
    });

    it('oculta Puntos de cobro para el personal y bloquea su apertura programática', () => {
      const listar = spyOn(cajaService, 'puntosCobro');
      (component as any).authStore.setAuth({ roles: ['ROLE_VETERINARIO'], companyId: 7, activeRolePurpose: 'CUSTOM', menu: [] } as any);

      fixture.detectChanges();
      component.abrirPuntos();

      const botonPuntos = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
        .find(boton => boton.textContent?.includes('Puntos de cobro'));
      expect(botonPuntos).toBeUndefined();
      expect(component.showPuntos()).toBeFalse();
      expect(listar).not.toHaveBeenCalled();
    });

    it('la lista de puntos muestra solo Ver reporte y Configurar por punto', () => {
      component.puntos.set([punto({ id: 4, nombre: 'Mostrador 4' })]);
      component.showPuntos.set(true);
      fixture.detectChanges();
      const botones = () => Array.from(fixture.nativeElement.querySelectorAll('[role="dialog"] .rounded-xl button') as NodeListOf<HTMLButtonElement>)
        .map(b => b.textContent?.trim()).filter(texto => texto !== 'Agregar');

      expect(botones()).toEqual(['Ver reporte', 'Configurar']);
      expect(fixture.nativeElement.querySelector('app-cajeros-punto-cobro')).toBeNull();
    });

    it('Configurar abre una vista solo de ese punto con cajeros, equipo y datos generales en ese orden', () => {
      spyOn(cajaService, 'cajerosDelPunto').and.returnValue(of({ success: true, message: 'ok', data: { asignados: [], disponibles: [] } }));
      component.puntos.set([punto({ id: 4, nombre: 'Mostrador 4' }), punto({ id: 5, nombre: 'Mostrador 5' })]);
      component.showPuntos.set(true);
      fixture.detectChanges();

      component.configurarPunto(component.puntos()[0]);
      fixture.detectChanges();

      const titulos = Array.from(fixture.nativeElement.querySelectorAll('[role="dialog"] h3') as NodeListOf<HTMLElement>).map(h => h.textContent?.trim());
      expect(titulos).toEqual(['Cajeros y turnos', 'Equipo', 'General']);
      expect(texto()).toContain('Mostrador 4');
      expect(texto()).not.toContain('Mostrador 5');
      expect(texto()).toContain('Disponible para cobrar');
      expect(texto()).toContain('Abren la caja dentro de su horario');
      expect(fixture.nativeElement.querySelector('[role="switch"]')).not.toBeNull();
      expect(fixture.nativeElement.querySelectorAll('app-cajeros-punto-cobro').length).toBe(1);
    });

    it('Volver regresa a la lista de puntos', () => {
      spyOn(cajaService, 'cajerosDelPunto').and.returnValue(of({ success: true, message: 'ok', data: { asignados: [], disponibles: [] } }));
      component.puntos.set([punto({ id: 4, nombre: 'Mostrador 4' }), punto({ id: 5, nombre: 'Mostrador 5' })]);
      component.showPuntos.set(true);
      component.configurarPunto(component.puntos()[0]);
      fixture.detectChanges();

      component.volverAPuntos();
      fixture.detectChanges();

      expect(component.puntoConfigurandoId()).toBeNull();
      expect(component.puntoEnConfiguracion()).toBeNull();
      expect(texto()).toContain('Mostrador 5');
      expect(fixture.nativeElement.querySelector('app-cajeros-punto-cobro')).toBeNull();
    });

    it('Ver reporte cierra el modal y muestra el reporte como página de caja', () => {
      spyOn(cajaService, 'misPuntosCobro').and.returnValue(of({ success: true, message: 'ok', data: [{ id: 4, nombre: 'Mostrador 4', activa: true }] }));
      spyOn(cajaService, 'reportePuntoCobro').and.returnValue(NEVER);
      component.puntos.set([punto({ id: 4, nombre: 'Mostrador 4' })]);
      component.showPuntos.set(true);
      fixture.detectChanges();

      component.verReporteDe(component.puntos()[0]);
      fixture.detectChanges();

      expect(component.showPuntos()).toBeFalse();
      expect(component.reportePuntoInicial()).toBe(4);
      expect(fixture.nativeElement.querySelector('app-reporte-punto-cobro')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeNull();
      expect(texto()).toContain('Volver a caja');
      expect(texto()).not.toContain('Registra pagos de citas');

      component.cerrarReporte();
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('app-reporte-punto-cobro')).toBeNull();
      expect(texto()).toContain('Registra pagos de citas');
    });

    it('un cajero con puntos asignados ve el reporte de sus cajas; sin asignación no', () => {
      (component as any).authStore.setAuth({ roles: ['ROLE_CAJERO'], companyId: 7, activeRolePurpose: 'CUSTOM', menu: [] } as any);
      spyOn(cajaService, 'misPuntosCobro').and.returnValues(
        of({ success: true, message: 'ok', data: [{ id: 4, nombre: 'Mostrador 4', activa: true }] }),
        of({ success: true, message: 'ok', data: [] }));
      const botonReporte = () => Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
        .find(b => b.textContent?.includes('Reporte de mis cajas'));

      (component as any).cargarPuntosAsignados();
      fixture.detectChanges();
      expect(botonReporte()).toBeDefined();

      (component as any).cargarPuntosAsignados();
      fixture.detectChanges();
      expect(botonReporte()).toBeUndefined();
    });

    it('el administrador no consulta sus puntos asignados', () => {
      const mios = spyOn(cajaService, 'misPuntosCobro');
      (component as any).cargarPuntosAsignados();
      expect(mios).not.toHaveBeenCalled();
    });

    it('muestra Puntos de cobro a un administrador de empresa', () => {
      fixture.detectChanges();

      const botonPuntos = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
        .find(boton => boton.textContent?.includes('Puntos de cobro'));
      expect(botonPuntos).toBeDefined();
    });

    it('muestra qué punto de cobro es este equipo', () => {
      component.estadoEquipo.set({ modo: 'DISPOSITIVO', cajaNombre: 'Mostrador 2', equipoNombre: 'PC Recepción 02', mensaje: 'Equipo registrado.' });
      fixture.detectChanges();

      expect(texto()).toContain('PC Recepción 02');
      expect(texto()).toContain('Mostrador 2');
      expect(component.equipoSinRegistrar()).toBeFalse();
    });

    it('un administrador con equipo sin registrar recibe la acción correcta y no puede abrir caja', () => {
      component.estadoEquipo.set({ modo: 'NO_REGISTRADO', cajaNombre: null, equipoNombre: null, mensaje: 'Este equipo no está registrado como punto de cobro.' });
      component.estadoEquipoLoading.set(false);
      component.estadoEquipoError.set(false);
      component.sesionCaja.set(null);
      fixture.detectChanges();

      const abrir = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
        .find(boton => boton.textContent?.includes('Abrir caja'));
      const registrar = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
        .find(boton => boton.textContent?.includes('Registrar este equipo'));
      expect(abrir).toBeUndefined();
      expect(registrar).toBeDefined();
      expect(texto()).toContain('Equipo sin registrar');

      component.abrirModalSesion('ABRIR');
      expect(component.showSesionModal()).toBeNull();
      expect(aviso).toHaveBeenCalled();
    });

    it('el personal con equipo sin registrar ve que debe solicitarlo a un administrador', () => {
      (component as any).authStore.setAuth({ roles: ['ROLE_VETERINARIO'], companyId: 7, activeRolePurpose: 'CUSTOM', menu: [] } as any);
      component.estadoEquipo.set({ modo: 'NO_REGISTRADO', cajaNombre: null, equipoNombre: null, mensaje: 'Este equipo no está registrado como punto de cobro.' });
      component.estadoEquipoLoading.set(false);
      component.estadoEquipoError.set(false);
      component.sesionCaja.set(null);
      fixture.detectChanges();

      expect(texto()).toContain('Solicita el registro a un administrador');
      expect(texto()).not.toContain('Registrar este equipo');
    });

    it('no permite abrir caja mientras verifica el equipo', () => {
      component.estadoEquipo.set(null);
      component.estadoEquipoLoading.set(true);
      component.estadoEquipoError.set(false);
      component.sesionCaja.set(null);
      fixture.detectChanges();

      expect(texto()).toContain('Verificando equipo...');
      expect(texto()).not.toContain('Abrir caja');
    });

    it('carga el estado de este equipo al pedirlo', () => {
      spyOn(cajaService, 'esteEquipo').and.returnValue(of({ success: true, message: 'ok', data: { modo: 'SENCILLO', cajaNombre: 'Caja principal', equipoNombre: null, mensaje: 'x' } }));

      component.cargarEstadoEquipo();

      expect(cajaService.esteEquipo).toHaveBeenCalledWith(7);
      expect(component.estadoEquipo()?.modo).toBe('SENCILLO');
    });

    it('lista los puntos de cobro con su equipo y quién tiene la caja abierta', () => {
      spyOn(cajaService, 'puntosCobro').and.returnValue(of({ success: true, message: 'ok', data: [
        punto({ vinculada: true, dispositivoNombre: 'PC Recepción 01', dispositivoInfo: 'Chrome en Windows', esEsteEquipo: true }),
        punto({ id: 2, nombre: 'Mostrador 2', sesionAbierta: true, abiertaPorNombre: 'Luis Gómez' })
      ] }));

      component.abrirPuntos();
      fixture.detectChanges();

      expect(texto()).toContain('PC Recepción 01');
      expect(texto()).toContain('Abierta por Luis Gómez');
      expect(texto()).toContain('Mostrador 2');
      expect(texto()).not.toContain('Chrome en Windows');

      spyOn(cajaService, 'cajerosDelPunto').and.returnValue(of({ success: true, message: 'ok', data: { asignados: [], disponibles: [] } }));
      component.configurarPunto(component.puntos()[0]);
      fixture.detectChanges();
      expect(texto()).toContain('Chrome en Windows');
    });

    it('crea un punto con el nombre limpio y recarga la lista', () => {
      const crear = spyOn(cajaService, 'crearPuntoCobro').and.returnValue(of({ success: true, message: 'ok', data: punto({ id: 3 }) }));
      const listar = spyOn(component, 'cargarPuntos');
      component.nuevoPuntoNombre = '  Mostrador   3 ';

      component.crearPunto();

      expect(crear).toHaveBeenCalledWith(7, 'Mostrador 3');
      expect(listar).toHaveBeenCalled();
      expect(component.nuevoPuntoNombre).toBe('');
    });

    it('no crea un punto con un nombre demasiado corto', () => {
      const crear = spyOn(cajaService, 'crearPuntoCobro');
      component.nuevoPuntoNombre = 'a';

      component.crearPunto();

      expect(crear).not.toHaveBeenCalled();
      expect(aviso.calls.mostRecent().args[0].summary).toBe('Nombre inválido');
    });

    it('registra este equipo en el punto elegido y refresca el estado', () => {
      const vincular = spyOn(cajaService, 'vincularPuntoCobro').and.returnValue(of({ success: true, message: 'ok', data: punto() }));
      spyOn(component, 'cargarPuntos');
      const estado = spyOn(component, 'cargarEstadoEquipo');

      component.prepararVinculacion(punto());
      component.nombreEquipo = '  PC   Recepción 01 ';
      component.vincularPunto();

      expect(vincular).toHaveBeenCalledWith(1, 7, 'PC Recepción 01');
      expect(estado).toHaveBeenCalled();
    });

    it('si el servidor rechaza la operación muestra su motivo', () => {
      spyOn(cajaService, 'vincularPuntoCobro').and.returnValue(throwError(() => ({ error: { message: 'Cierra la caja de este punto de cobro antes de cambiar su equipo' } })));

      component.prepararVinculacion(punto());
      component.nombreEquipo = 'PC Recepción 01';
      component.vincularPunto();

      expect(aviso.calls.mostRecent().args[0].detail).toContain('Cierra la caja');
      expect(component.trabajandoPuntos()).toBeFalse();
    });

    it('un administrador cierra la caja de otra persona sin afectar la suya', () => {
      const propia = { id: 10, estado: 'ABIERTA' } as any;
      component.sesionCaja.set(propia);
      const cerrar = spyOn(cajaService, 'cerrarCaja').and.returnValue(of({ success: true, message: 'ok', data: { id: 11, estado: 'CERRADA' } }));
      spyOn(component, 'cargar');

      component.cerrarSesionAjena({ id: 11, efectivoEsperado: 150 } as any);
      component.guardarSesion();

      expect(cerrar).toHaveBeenCalledWith(7, 150, '', 11, {});
      expect(component.sesionCaja()).toBe(propia);
      expect(component.sesionAjenaId()).toBeNull();
    });

    it('al cerrar la propia caja no se manda ninguna sesión ajena', () => {
      component.sesionCaja.set({ id: 10, estado: 'ABIERTA', efectivoEsperado: 70 } as any);
      const cerrar = spyOn(cajaService, 'cerrarCaja').and.returnValue(of({ success: true, message: 'ok', data: { id: 10, estado: 'CERRADA' } }));
      spyOn(component, 'cargar');

      component.abrirModalSesion('CERRAR');
      component.guardarSesion();

      expect(cerrar).toHaveBeenCalledWith(7, 70, '', undefined, {});
      expect(component.sesionCaja()).toBeNull();
    });

    it('un monto vacío no abre ni cierra la caja', () => {
      component.estadoEquipo.set({ modo: 'DISPOSITIVO', cajaNombre: 'Mostrador 2', equipoNombre: 'PC Recepción 02', mensaje: 'Equipo registrado.' });
      component.estadoEquipoLoading.set(false);
      component.estadoEquipoError.set(false);
      const abrir = spyOn(cajaService, 'abrirCaja');
      component.abrirModalSesion('ABRIR');
      component.sesionForm.monto = null;
      component.guardarSesion();

      expect(abrir).not.toHaveBeenCalled();
      expect(aviso.calls.mostRecent().args[0].summary).toBe('Monto inválido');
      expect(component.showSesionModal()).toBe('ABRIR');
    });

    it('rechaza montos con más de 2 decimales', () => {
      component.estadoEquipo.set({ modo: 'DISPOSITIVO', cajaNombre: 'Mostrador 2', equipoNombre: 'PC Recepción 02', mensaje: 'Equipo registrado.' });
      component.estadoEquipoLoading.set(false);
      component.estadoEquipoError.set(false);
      const abrir = spyOn(cajaService, 'abrirCaja');
      component.abrirModalSesion('ABRIR');
      component.sesionForm.monto = 10.005;
      component.guardarSesion();

      expect(abrir).not.toHaveBeenCalled();
    });

    it('permite abrir la caja con 0 escrito explícitamente', () => {
      component.estadoEquipo.set({ modo: 'DISPOSITIVO', cajaNombre: 'Mostrador 2', equipoNombre: 'PC Recepción 02', mensaje: 'Equipo registrado.' });
      component.estadoEquipoLoading.set(false);
      component.estadoEquipoError.set(false);
      const abrir = spyOn(cajaService, 'abrirCaja').and.returnValue(of({ success: true, message: 'ok', data: { id: 1, estado: 'ABIERTA' } as any }));
      spyOn(component, 'cargar');
      component.abrirModalSesion('ABRIR');
      component.sesionForm.monto = 0;
      component.guardarSesion();

      expect(abrir).toHaveBeenCalledWith(7, 0);
    });

    it('cerrar con diferencia exige explicarla en las observaciones', () => {
      component.sesionCaja.set({ id: 10, estado: 'ABIERTA', efectivoEsperado: 70 } as any);
      const cerrar = spyOn(cajaService, 'cerrarCaja').and.returnValue(of({ success: true, message: 'ok', data: { id: 10, estado: 'CERRADA' } }));
      spyOn(component, 'cargar');

      component.abrirModalSesion('CERRAR');
      component.sesionForm.monto = 65;
      expect(component.diferenciaModal()).toBe(-5);
      expect(component.cierreExigeObservaciones()).toBeTrue();
      component.guardarSesion();
      expect(cerrar).not.toHaveBeenCalled();
      expect(aviso.calls.mostRecent().args[0].summary).toBe('Falta explicar la diferencia');

      component.sesionForm.observaciones = 'Vuelto de menos';
      component.guardarSesion();
      expect(cerrar).toHaveBeenCalledWith(7, 65, 'Vuelto de menos', undefined, {});
    });

    it('al cerrar la caja de otra persona el esperado mostrado es el de esa sesión', () => {
      component.sesionCaja.set({ id: 10, estado: 'ABIERTA', efectivoEsperado: 70 } as any);

      component.cerrarSesionAjena({ id: 11, efectivoEsperado: 150 } as any);

      expect(component.esperadoModal).toBe(150);
      expect(component.diferenciaModal()).toBe(0);
    });

    it('el modal de cierre queda por encima del historial de sesiones', () => {
      component.sesionCaja.set({ id: 10, estado: 'ABIERTA', efectivoEsperado: 70 } as any);
      component.showHistorialSesiones.set(true);
      component.cerrarSesionAjena({ id: 11, efectivoEsperado: 150 } as any);
      fixture.detectChanges();

      const capas = Array.from(fixture.nativeElement.querySelectorAll('div.fixed.inset-0') as NodeListOf<HTMLElement>);
      const nivel = (el: HTMLElement) => Number(/z-(?:\[(\d+)\]|(\d+))/.exec(el.className)?.slice(1).find(Boolean) ?? 0);
      const historial = capas.find(c => c.textContent?.includes('Historial de caja'));
      const cierre = capas.find(c => c.textContent?.includes('Cerrar caja') && c.textContent?.includes('Efectivo contado'));
      expect(historial).toBeDefined();
      expect(cierre).toBeDefined();
      expect(nivel(cierre!)).toBeGreaterThan(nivel(historial!));
    });
  });

  describe('detalle de los movimientos', () => {
    const movimiento = (parcial: any) => ({ id: 5, tipo: 'INGRESO', concepto: 'PAGO_CITA', monto: 50, ...parcial });

    it('solo los ingresos por cita o por venta de productos tienen detalle', () => {
      expect(component.tieneDetalle(movimiento({}) as any)).toBeTrue();
      expect(component.tieneDetalle(movimiento({ concepto: 'VENTA_PRODUCTO' }) as any)).toBeTrue();
      expect(component.tieneDetalle(movimiento({ tipo: 'EGRESO', concepto: 'GASTO_OPERATIVO' }) as any)).toBeFalse();
      expect(component.tieneDetalle(movimiento({ tipo: 'DEVOLUCION', concepto: 'CANCELACION_DEVOLUCION' }) as any)).toBeFalse();
    });

    it('el botón Ver de un movimiento abre el detalle con su identificador', () => {
      component.movimientos.set([movimiento({ id: 77, fecha: '2026-12-06T10:00:00', descripcion: 'Pago', metodoPago: 'EFECTIVO' }) as any]);
      fixture.detectChanges();

      const boton = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
        .find(b => b.textContent?.trim() === 'Ver');
      expect(boton).toBeDefined();
      boton!.click();

      expect(component.movimientoDetalleId()).toBe(77);
    });
  });

  describe('productos repetidos en la cuenta de una cita', () => {
    const producto = (parcial: any = {}) => ({
      id: 9, nombre: 'Allercalm Shampoo', precio: 105, stock: 10, activo: true, categoriaNombre: 'Medicamento',
      aplicacionEspecie: 'ESPECIES_ESPECIFICAS', especies: ['PERRO'], ...parcial
    }) as any;
    const cuenta = (detalles: any[]) => ({ citaId: 30, especie: 'GATO', mascotaNombre: 'Luna', detalles }) as any;
    let agregar: jasmine.Spy;

    beforeEach(() => {
      agregar = spyOn(component as any, 'agregarProductoACuenta');
    });

    it('un producto ya cargado en la cuenta se envía directo, sin volver a pedir la justificación por especie', () => {
      component.cuentaSeleccionada.set(cuenta([{ id: 1, productoId: 9, esServicioBase: false }]));

      component.agregarProductoOperacion(producto());

      expect(agregar).toHaveBeenCalledTimes(1);
      expect(component.productoUsoExcepcional()).toBeNull();
    });

    it('un producto nuevo de otra especie sigue pidiendo la justificación', () => {
      (component as any).authStore.setAuth({ roles: ['ROLE_ADMIN'], companyId: 7, activeRolePurpose: 'COMPANY_ADMIN', menu: [] } as any);
      spyOn(component, 'puedeAutorizarUsoExcepcional').and.returnValue(true);
      component.cuentaSeleccionada.set(cuenta([{ id: 1, productoId: 3, esServicioBase: false }]));

      component.agregarProductoOperacion(producto());

      expect(agregar).not.toHaveBeenCalled();
      expect(component.productoUsoExcepcional()?.id).toBe(9);
    });

    it('el servicio base no cuenta como producto ya cargado', () => {
      spyOn(component, 'puedeAutorizarUsoExcepcional').and.returnValue(true);
      component.cuentaSeleccionada.set(cuenta([{ id: 1, productoId: 9, esServicioBase: true }]));

      component.agregarProductoOperacion(producto());

      expect(component.productoUsoExcepcional()?.id).toBe(9);
    });
  });
  describe('pagos digitales con referencia y arqueo por método', () => {
    let aviso: jasmine.Spy;

    beforeEach(() => {
      (component as any).authStore.setAuth({ roles: ['ROLE_ADMIN'], companyId: 7, activeRolePurpose: 'COMPANY_ADMIN', menu: [] } as any);
      aviso = spyOn((component as any).messageService, 'add');
      component.sesionCaja.set({ id: 10, estado: 'ABIERTA', efectivoEsperado: 70 } as any);
    });

    const cuenta = () => component.cuentaSeleccionada.set({ citaId: 5, saldoPendiente: 50 } as any);

    it('un pago por Yape sin número de operación no se envía', () => {
      cuenta();
      const registrar = spyOn((component as any).pagoService, 'registrar');
      component.pagoForm = { metodoPago: 'YAPE', monto: 50, montoRecibido: null, referenciaOperacion: '', ultimosDigitos: '' };

      component.registrarPago();

      expect(registrar).not.toHaveBeenCalled();
      expect(aviso.calls.mostRecent().args[0].summary).toBe('Falta la referencia del pago');
    });

    it('un pago por Yape con número de operación lo envía limpio', () => {
      cuenta();
      const registrar = spyOn((component as any).pagoService, 'registrar').and.returnValue(NEVER);
      component.pagoForm = { metodoPago: 'YAPE', monto: 50, montoRecibido: null, referenciaOperacion: ' 12345678 ', ultimosDigitos: '4242' };

      component.registrarPago();

      expect(registrar).toHaveBeenCalledWith(
        { citaId: 5, metodoPago: 'YAPE', monto: 50, referenciaOperacion: '12345678' }, jasmine.any(String));
    });

    it('un pago con tarjeta exige los últimos 4 dígitos además de la autorización', () => {
      cuenta();
      const registrar = spyOn((component as any).pagoService, 'registrar').and.returnValue(NEVER);
      component.pagoForm = { metodoPago: 'TARJETA', monto: 50, montoRecibido: null, referenciaOperacion: 'A1B2C3', ultimosDigitos: '12' };

      component.registrarPago();
      expect(registrar).not.toHaveBeenCalled();

      component.pagoForm.ultimosDigitos = '4242';
      component.registrarPago();
      expect(registrar).toHaveBeenCalledWith(
        { citaId: 5, metodoPago: 'TARJETA', monto: 50, referenciaOperacion: 'A1B2C3', ultimosDigitos: '4242' }, jasmine.any(String));
    });

    it('el efectivo no pide ni envía referencia', () => {
      cuenta();
      const registrar = spyOn((component as any).pagoService, 'registrar').and.returnValue(NEVER);
      component.pagoForm = { metodoPago: 'EFECTIVO', monto: 50, montoRecibido: 50, referenciaOperacion: '999999', ultimosDigitos: '' };

      component.registrarPago();

      expect(registrar).toHaveBeenCalledWith({ citaId: 5, metodoPago: 'EFECTIVO', monto: 50, montoRecibido: 50 }, jasmine.any(String));
    });

    it('la venta directa por Plin también exige y envía el número de operación', () => {
      component.carritoVentaRapida.set([{ producto: { id: 3, precio: 20, nombre: 'Collar' } as any, cantidad: 1 }]);
      const registrar = spyOn((component as any).ventaLibreService, 'registrar').and.returnValue(NEVER);
      component.pagoForm = { metodoPago: 'PLIN', monto: 20, montoRecibido: null, referenciaOperacion: '', ultimosDigitos: '' };

      component.cobrarVentaRapida();
      expect(registrar).not.toHaveBeenCalled();

      component.pagoForm.referenciaOperacion = '98765432';
      component.cobrarVentaRapida();
      expect(registrar.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({
        metodoPago: 'PLIN', referenciaOperacion: '98765432' }));
    });

    it('cambiar de método descarta la referencia escrita', () => {
      component.pagoForm = { metodoPago: 'YAPE', monto: 50, montoRecibido: null, referenciaOperacion: '12345678', ultimosDigitos: '' };

      component.seleccionarMetodoPago('PLIN');

      expect(component.pagoForm.referenciaOperacion).toBe('');
    });

    it('el movimiento digital muestra su referencia', () => {
      expect(component.referenciaDelMovimiento({ metodoPago: 'YAPE', referenciaOperacion: '12345678' } as any)).toBe('Op. 12345678');
      expect(component.referenciaDelMovimiento({ metodoPago: 'TARJETA', referenciaOperacion: 'A1B2C3', ultimosDigitos: '4242' } as any))
        .toBe('Aut. A1B2C3 · ****4242');
      expect(component.referenciaDelMovimiento({ metodoPago: 'EFECTIVO' } as any)).toBeNull();
    });

    describe('cierre con pagos digitales', () => {
      let cerrar: jasmine.Spy;

      beforeEach(() => {
        component.sesionCaja.set({
          id: 10, estado: 'ABIERTA', efectivoEsperado: 70,
          metodos: [{ metodoPago: 'YAPE', esperado: 80, declarado: null, diferencia: null }]
        } as any);
        cerrar = spyOn((component as any).cajaService, 'cerrarCaja')
          .and.returnValue(of({ success: true, message: 'ok', data: { id: 10, estado: 'CERRADA' } }));
        spyOn(component, 'cargar');
      });

      it('no cierra mientras falte lo que muestra la app de un método con movimientos', () => {
        component.abrirModalSesion('CERRAR');
        component.sesionForm.monto = 70;

        component.guardarSesion();

        expect(cerrar).not.toHaveBeenCalled();
        expect(aviso.calls.mostRecent().args[0].summary).toBe('Falta contrastar un pago digital');
      });

      it('cierra enviando lo declarado cuando coincide con lo registrado', () => {
        component.abrirModalSesion('CERRAR');
        component.sesionForm.monto = 70;
        component.declarados['YAPE'] = 80;

        component.guardarSesion();

        expect(cerrar).toHaveBeenCalledWith(7, 70, '', undefined, { YAPE: 80 });
      });

      it('una diferencia digital exige explicarla antes de cerrar', () => {
        component.abrirModalSesion('CERRAR');
        component.sesionForm.monto = 70;
        component.declarados['YAPE'] = 75;

        expect(component.cierreExigeObservaciones()).toBeTrue();
        expect(component.textoDiferenciaDigital(component.metodosModal[0])).toBe('S/ -5.00');
        component.guardarSesion();
        expect(cerrar).not.toHaveBeenCalled();
        expect(aviso.calls.mostRecent().args[0].summary).toBe('Falta explicar la diferencia');

        component.sesionForm.observaciones = 'Yape reportó una anulación';
        component.guardarSesion();
        expect(cerrar).toHaveBeenCalledWith(7, 70, 'Yape reportó una anulación', undefined, { YAPE: 75 });
      });

      it('al cerrar la caja de otra persona se contrastan los métodos de esa sesión', () => {
        component.cerrarSesionAjena({
          id: 11, efectivoEsperado: 150,
          metodos: [{ metodoPago: 'PLIN', esperado: 30, declarado: null, diferencia: null }]
        } as any);

        expect(component.metodosModal.map(fila => fila.metodoPago)).toEqual(['PLIN']);
      });

      it('sin movimientos digitales no se pide nada más', () => {
        component.sesionCaja.set({ id: 10, estado: 'ABIERTA', efectivoEsperado: 70, metodos: [] } as any);
        component.abrirModalSesion('CERRAR');
        component.sesionForm.monto = 70;

        component.guardarSesion();

        expect(cerrar).toHaveBeenCalledWith(7, 70, '', undefined, {});
      });
    });
  });
});
