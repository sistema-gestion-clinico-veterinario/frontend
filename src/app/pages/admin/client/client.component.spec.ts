import { ComponentFixture, TestBed, discardPeriodicTasks, fakeAsync, tick } from '@angular/core/testing';
import { ClientComponent } from './client.component';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { provideRouter, Router } from '@angular/router';

describe('ClientComponent', () => {
  let component: ClientComponent;
  let fixture: ComponentFixture<ClientComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ClientComponent, HttpClientTestingModule],
      providers: [MessageService, provideRouter([])]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ClientComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('abre el alta guiada en una página en lugar del modal', () => {
    const router = TestBed.inject(Router);
    const navigate = spyOn(router, 'navigate').and.resolveTo(true);

    component.openNew();

    expect(navigate).toHaveBeenCalledWith(['/clientes/nuevo']);
    expect(component.displayModal()).toBeFalse();
  });

  describe('suspender, dar de baja y reactivar', () => {
    let cambiarEstado: jasmine.Spy;
    let toast: jasmine.Spy;
    const resultado = (parcial: Partial<Record<string, string[]>> = {}) => ({
      success: true,
      data: { mascotasPausadas: [], mascotasRestauradas: [], mascotasQueSiguenActivas: [], mascotasConCitasVigentes: [], ...parcial }
    });
    const persona = (activo: boolean, tipoInactividad?: 'SUSPENSION' | 'BAJA') =>
      ({ id: 7, nombre: 'Luis', apellido: 'Rojas', activo, tipoInactividad }) as any;

    beforeEach(() => {
      cambiarEstado = spyOn((component as any).apoderadoService, 'cambiarEstado').and.returnValue(of(resultado()));
      toast = spyOn((component as any).messageService, 'add');
      spyOn(component, 'loadClients');
    });

    it('suspender pide un motivo opcional y envía el tipo SUSPENSION', () => {
      component.changeStatus(persona(true), 'SUSPENSION');

      expect(component.confirmDialog()?.askReason).toBeTrue();
      component.confirmReason.set('  Mora en pagos ');
      component.confirmAction();

      expect(cambiarEstado).toHaveBeenCalledWith(7, false, { tipo: 'SUSPENSION', reason: 'Mora en pagos' });
    });

    it('dar de baja envía el tipo BAJA', () => {
      component.changeStatus(persona(true), 'BAJA');
      component.confirmAction();

      expect(cambiarEstado).toHaveBeenCalledWith(7, false, { tipo: 'BAJA', reason: undefined });
    });

    it('reactivar no pide motivo', () => {
      component.changeStatus(persona(false, 'BAJA'), 'REACTIVAR');

      expect(component.confirmDialog()?.askReason).toBeFalse();
      component.confirmAction();

      expect(cambiarEstado).toHaveBeenCalledWith(7, true, { tipo: undefined, reason: undefined });
    });

    it('el diálogo avisa de lo que pasará con las mascotas', () => {
      component.changeStatus(persona(true), 'BAJA');
      expect(component.confirmDialog()?.message).toContain('mascotas');

      component.changeStatus(persona(false, 'BAJA'), 'REACTIVAR');
      expect(component.confirmDialog()?.message).toContain('se restaurarán');
    });

    it('al reactivar informa qué mascotas se restauraron', () => {
      cambiarEstado.and.returnValue(of(resultado({ mascotasRestauradas: ['Luna', 'Max'] })));
      component.changeStatus(persona(false, 'BAJA'), 'REACTIVAR');
      component.confirmAction();

      expect(toast).toHaveBeenCalledWith(jasmine.objectContaining({
        severity: 'info', summary: 'Mascotas del cliente',
        detail: jasmine.stringContaining('Luna, Max')
      }));
    });

    it('avisa de las mascotas que siguen activas por otro autorizador y de las que no se pausaron por citas', () => {
      cambiarEstado.and.returnValue(of(resultado({ mascotasQueSiguenActivas: ['Luna'], mascotasConCitasVigentes: ['Rex'] })));
      component.changeStatus(persona(true), 'SUSPENSION');
      component.confirmAction();

      expect(toast).toHaveBeenCalledWith(jasmine.objectContaining({
        severity: 'warn',
        detail: jasmine.stringMatching(/Luna.*transferirles la titularidad.*citas vigentes: Rex/)
      }));
    });

    it('si no hubo nada que contar de las mascotas, no muestra el aviso adicional', () => {
      component.changeStatus(persona(true), 'SUSPENSION');
      component.confirmAction();

      expect(toast).toHaveBeenCalledTimes(1);
    });

    it('un motivo escrito en un diálogo anterior no se arrastra al siguiente', () => {
      component.changeStatus(persona(true), 'SUSPENSION');
      component.confirmReason.set('Motivo viejo');
      component.cancelConfirm();

      component.changeStatus(persona(true), 'BAJA');

      expect(component.confirmReason()).toBe('');
    });

    it('al resolver las citas pendientes se reintenta la misma acción con el mismo motivo', () => {
      cambiarEstado.and.returnValues(
        throwError(() => ({ error: { message: 'No se puede desactivar un cliente con citas programadas vigentes' } })),
        of(resultado()));
      component.changeStatus(persona(true), 'BAJA');
      component.confirmReason.set('Se mudó');
      component.confirmAction();

      component.onConflictsResolved();

      expect(cambiarEstado.calls.mostRecent().args).toEqual([7, false, { tipo: 'BAJA', reason: 'Se mudó' }]);
    });

    describe('registrar a un cliente que ya existe dado de baja o suspendido', () => {
      let registrar: jasmine.Spy;
      const rechazo = (tipo: 'BAJA' | 'SUSPENSION') => throwError(() => ({
        status: 409,
        error: {
          success: false,
          message: 'Este cliente fue dado de baja. Para devolverle el acceso usa «Reactivar» en la lista de clientes',
          data: { code: 'CLIENTE_INACTIVO', apoderadoId: 41, tipoInactividad: tipo }
        }
      }));
      const datos = () => ({ nombre: 'Luis', apellido: 'Rojas' }) as any;

      beforeEach(() => {
        registrar = spyOn((component as any).apoderadoService, 'registrar').and.returnValue(rechazo('BAJA'));
      });

      it('ofrece reactivar al cliente existente en lugar de mostrar solo el error', () => {
        (component as any).submitClient(datos());

        const dialogo = component.confirmDialog();
        expect(dialogo?.title).toBe('Cliente ya registrado');
        expect(dialogo?.confirmLabel).toBe('Reactivar');
        expect(dialogo?.message).toContain('fue dado de baja');
        expect(dialogo?.message).toContain('se restaurarán las mascotas');
        expect(toast).not.toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'error' }));
      });

      it('si el cliente está suspendido lo dice así', () => {
        registrar.and.returnValue(rechazo('SUSPENSION'));
        (component as any).submitClient(datos());

        expect(component.confirmDialog()?.message).toContain('está suspendido');
      });

      it('confirmar reactiva al cliente existente y cierra el formulario', () => {
        component.displayModal.set(true);
        (component as any).submitClient(datos());
        component.confirmAction();

        expect(cambiarEstado).toHaveBeenCalledWith(41, true, {});
        expect(toast).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Reactivado correctamente' }));
        expect(component.displayModal()).toBeFalse();
      });

      it('si no se confirma no se reactiva nada y el formulario sigue abierto', () => {
        component.displayModal.set(true);
        (component as any).submitClient(datos());
        component.cancelConfirm();

        expect(cambiarEstado).not.toHaveBeenCalled();
        expect(component.displayModal()).toBeTrue();
      });

      it('si reactivar falla muestra el motivo del servidor', () => {
        cambiarEstado.and.returnValue(throwError(() => ({ error: { message: 'Solo un administrador puede gestionar la cuenta de otro administrador' } })));
        component.displayModal.set(true);
        (component as any).submitClient(datos());
        component.confirmAction();

        expect(toast).toHaveBeenCalledWith(jasmine.objectContaining({
          severity: 'error', detail: 'Solo un administrador puede gestionar la cuenta de otro administrador'
        }));
        expect(component.displayModal()).toBeTrue();
      });

      it('un error común al registrar sigue mostrándose como error', () => {
        registrar.and.returnValue(throwError(() => ({ status: 400, error: { message: 'El correo ya está registrado' } })));
        (component as any).submitClient(datos());

        expect(component.confirmDialog()).toBeNull();
        expect(toast).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'error', detail: 'El correo ya está registrado' }));
      });
    });

    describe('menú de acciones', () => {
      const etiquetas = (cliente: any) => component.clientActionItems(cliente).map(item => item.label);

      beforeEach(() => spyOn((component as any).authStore, 'hasAccess').and.returnValue(true));

      it('no ofrece eliminar porque la salida del cliente se gestiona mediante la baja', () => {
        expect(etiquetas(persona(true))).not.toContain('Eliminar');
        expect(etiquetas(persona(false, 'SUSPENSION'))).not.toContain('Eliminar');
        expect(etiquetas(persona(false, 'BAJA'))).not.toContain('Eliminar');
      });

      it('una persona activa se suspende o se da de baja', () => {
        expect(etiquetas(persona(true))).toEqual(jasmine.arrayContaining(['Suspender', 'Dar de baja']));
      });

      it('una suspendida pasa a baja o se reactiva', () => {
        const items = etiquetas(persona(false, 'SUSPENSION'));
        expect(items).toEqual(jasmine.arrayContaining(['Dar de baja', 'Reactivar']));
        expect(items).not.toContain('Suspender');
      });

      it('una dada de baja solo se reactiva', () => {
        const items = etiquetas(persona(false, 'BAJA'));
        expect(items).toContain('Reactivar');
        expect(items).not.toContain('Suspender');
        expect(items).not.toContain('Dar de baja');
      });

      it('ofrece restablecer la contraseña cuando el apoderado tiene una cuenta activa', () => {
        const client = {
          ...persona(true), userId: 15, email: 'cliente@example.test',
          estadoAccesoPortal: 'ACTIVO', cuentaPendiente: false
        };

        expect(etiquetas(client)).toContain('Restablecer contraseña');
      });

      it('no ofrece restablecer la contraseña mientras la cuenta espera activación', () => {
        const client = {
          ...persona(true), userId: 15, email: 'cliente@example.test',
          estadoAccesoPortal: 'INVITACION_PENDIENTE', cuentaPendiente: true
        };

        expect(etiquetas(client)).not.toContain('Restablecer contraseña');
      });

      it('actualiza las acciones si el rol activo obtiene Gestión de credenciales', () => {
        const hasAccess = (component as any).authStore.hasAccess as jasmine.Spy;
        let canManageCredentials = false;
        hasAccess.and.callFake((vista: string) =>
          vista === 'VISTA_GESTION_CREDENCIALES' ? canManageCredentials : true);
        const client = {
          ...persona(true), userId: 15, email: 'cliente@example.test',
          estadoAccesoPortal: 'ACTIVO', cuentaPendiente: false
        };

        expect(etiquetas(client)).not.toContain('Restablecer contraseña');

        canManageCredentials = true;

        expect(etiquetas(client)).toContain('Restablecer contraseña');
      });
    });
  });

  describe('reenviar invitaciones a los seleccionados', () => {
    let reenviar: jasmine.Spy;
    let aviso: jasmine.Spy;
    const cliente = (id: number, extra: Record<string, unknown> = {}) =>
      ({ id, nombre: 'N' + id, apellido: 'A', activo: true, puedeReenviarInvitacion: true, ...extra }) as any;
    let avance: jasmine.Spy;
    const lote = (estado: string, extra: Record<string, unknown> = {}) =>
      ({ loteId: 9, estado, total: 2, procesadas: 0, enviadas: 0, omitidas: 0, fallidas: 0, resultados: [], ...extra }) as any;
    const ok = (data: unknown) => of({ success: true, message: 'ok', data });
    const terminado = (resultados: { id: number; estado: string; motivo?: string | null }[], estado = 'TERMINADO') => lote(estado, {
      procesadas: resultados.length,
      enviadas: resultados.filter(r => r.estado === 'ENVIADA').length,
      omitidas: resultados.filter(r => r.estado === 'OMITIDA').length,
      fallidas: resultados.filter(r => r.estado === 'FALLIDA').length,
      resultados: resultados.map(r => ({ motivo: null, ...r }))
    });
    const enviarYEsperar = () => {
      component.reenviarSeleccionadas();
      component.confirmAction();
      tick(component.intervaloConsultaEnvio);
    };

    beforeEach(() => {
      spyOn((component as any).authStore, 'hasAccess').and.returnValue(true);
      component.ownerPortalMode.set('PORTAL_POR_DEFECTO');
      component.clients.set([cliente(1), cliente(2), cliente(3, { puedeReenviarInvitacion: false })]);
      reenviar = spyOn((component as any).apoderadoService, 'reenviarInvitaciones').and.returnValue(ok(lote('EN_CURSO')));
      avance = spyOn((component as any).apoderadoService, 'avanceReenvioInvitaciones')
        .and.returnValue(ok(terminado([{ id: 1, estado: 'ENVIADA' }, { id: 2, estado: 'ENVIADA' }])));
      aviso = spyOn((component as any).messageService, 'add');
      spyOn(component, 'loadClients');
      spyOnProperty(component, 'activeCompanyId', 'get').and.returnValue(4);
    });

    it('solo se pueden seleccionar los clientes que admiten reenvío', () => {
      expect(component.puedeSeleccionar(component.clients()[0])).toBeTrue();
      expect(component.puedeSeleccionar(component.clients()[2])).toBeFalse();
      expect(component.hayClientesSeleccionables()).toBeTrue();

      component.alternarSeleccion(component.clients()[2]);

      expect(component.seleccionadas().size).toBe(0);
    });

    it('sin permiso o con gestión interna no hay nada que seleccionar', () => {
      component.ownerPortalMode.set('SOLO_GESTION_INTERNA');
      expect(component.hayClientesSeleccionables()).toBeFalse();
      expect(component.puedeReenviarInvitaciones()).toBeFalse();
    });

    it('marca y desmarca de a uno', () => {
      component.alternarSeleccion(component.clients()[0]);
      expect(component.estaSeleccionado(component.clients()[0])).toBeTrue();

      component.alternarSeleccion(component.clients()[0]);
      expect(component.estaSeleccionado(component.clients()[0])).toBeFalse();
    });

    it('el selector general marca solo a los elegibles y al repetirlo los quita', () => {
      component.alternarTodos();
      expect([...component.seleccionadas()]).toEqual([1, 2]);
      expect(component.todosSeleccionados()).toBeTrue();

      component.alternarTodos();
      expect(component.seleccionadas().size).toBe(0);
    });

    it('no deja pasar del máximo de 50 por envío', () => {
      component.clients.set(Array.from({ length: 60 }, (_, i) => cliente(i + 1)));

      component.alternarTodos();
      expect(component.seleccionadas().size).toBe(50);
      expect(component.seleccionLlena()).toBeTrue();
      expect(component.todosSeleccionados()).toBeTrue();

      component.alternarSeleccion(component.clients()[55]);
      expect(component.seleccionadas().size).toBe(50);
    });

    it('al cargar otra página se descartan los seleccionados que ya no están', () => {
      component.alternarTodos();
      (component.loadClients as jasmine.Spy).and.callThrough();
      spyOn((component as any).apoderadoService, 'listar').and.returnValue(of({
        success: true, message: 'ok',
        data: { content: [cliente(2), cliente(9)], page: { totalElements: 2 } }
      }));

      component.loadClients(1);

      expect([...component.seleccionadas()]).toEqual([2]);
    });

    it('no envía nada hasta que se confirma', () => {
      component.alternarTodos();

      component.reenviarSeleccionadas();

      expect(component.confirmDialog()).not.toBeNull();
      expect(reenviar).not.toHaveBeenCalled();
    });

    it('sin selección no pide confirmación', () => {
      component.reenviarSeleccionadas();

      expect(component.confirmDialog()).toBeNull();
    });

    it('al confirmar crea el envío y responde sin esperar los correos', fakeAsync(() => {
      component.alternarTodos();
      component.reenviarSeleccionadas();
      component.confirmAction();

      expect(reenviar).toHaveBeenCalledWith([1, 2], 4);
      expect(component.reenviandoInvitaciones()).toBeTrue();
      expect(component.envioEnCurso()?.loteId).toBe(9);
      expect(avance).not.toHaveBeenCalled();
      discardPeriodicTasks();
    }));

    it('consulta el avance cada dos segundos y muestra cuántas lleva', fakeAsync(() => {
      avance.and.returnValues(ok(lote('EN_CURSO', { procesadas: 1 })), ok(terminado([{ id: 1, estado: 'ENVIADA' }, { id: 2, estado: 'ENVIADA' }])));
      component.alternarTodos();
      component.reenviarSeleccionadas();
      component.confirmAction();

      tick(2000);
      expect(avance).toHaveBeenCalledWith(9);
      expect(component.envioEnCurso()?.procesadas).toBe(1);
      expect(component.reenviandoInvitaciones()).toBeTrue();

      tick(2000);
      expect(component.reenviandoInvitaciones()).toBeFalse();
      expect(component.envioEnCurso()).toBeNull();
    }));

    it('al terminar bien avisa, quita a los enviados de la selección y recarga la lista', fakeAsync(() => {
      component.alternarTodos();
      enviarYEsperar();

      expect(aviso).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'success', summary: 'Invitaciones enviadas', detail: 'Enviadas: 2' }));
      expect(component.seleccionadas().size).toBe(0);
      expect(component.informeEnvio()).toBeNull();
      expect(component.loadClients).toHaveBeenCalled();
    }));

    it('si algún correo falla muestra quién y por qué en un panel que no desaparece', fakeAsync(() => {
      avance.and.returnValue(ok(terminado([
        { id: 1, estado: 'FALLIDA', motivo: 'No pudimos enviar el correo de invitación' },
        { id: 2, estado: 'ENVIADA' }
      ])));
      component.alternarTodos();

      enviarYEsperar();

      expect(aviso).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'error', detail: 'Enviadas: 1 · con error: 1' }));
      expect(component.informeEnvio()).toEqual({
        resumen: 'Enviadas: 1 · con error: 1',
        problemas: [{ id: 1, nombre: 'N1 A', estado: 'FALLIDA', motivo: 'No pudimos enviar el correo de invitación' }]
      });
      expect([...component.seleccionadas()]).toEqual([1]);

      component.cerrarInformeEnvio();
      expect(component.informeEnvio()).toBeNull();
    }));

    it('los omitidos por espera aparecen con su motivo y siguen seleccionados para reintentar', fakeAsync(() => {
      avance.and.returnValue(ok(terminado([
        { id: 1, estado: 'ENVIADA' },
        { id: 2, estado: 'OMITIDA', motivo: 'La invitación se envió hace poco. Podrás reenviarla en 7 minutos' }
      ])));
      component.alternarTodos();

      enviarYEsperar();

      expect(component.informeEnvio()?.problemas).toEqual([
        { id: 2, nombre: 'N2 A', estado: 'OMITIDA', motivo: 'La invitación se envió hace poco. Podrás reenviarla en 7 minutos' }
      ]);
      expect([...component.seleccionadas()]).toEqual([2]);
      expect(aviso).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'success' }));
    }));

    it('si todo se omite lo dice sin marcarlo como éxito', fakeAsync(() => {
      avance.and.returnValue(ok(terminado([{ id: 1, estado: 'OMITIDA', motivo: 'espera' }])));
      component.alternarSeleccion(component.clients()[0]);

      enviarYEsperar();

      expect(aviso).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'info', summary: 'No se envió ninguna invitación' }));
    }));

    it('si el envío se interrumpe lo muestra como error e indica qué falta', fakeAsync(() => {
      avance.and.returnValue(ok(terminado([{ id: 1, estado: 'ENVIADA' }], 'INTERRUMPIDO')));
      component.alternarTodos();

      enviarYEsperar();

      expect(aviso).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'error', summary: 'El envío se interrumpió' }));
      expect(component.informeEnvio()?.resumen).toContain('Vuelve a seleccionar a quienes faltan');
      expect(component.informeEnvio()?.resumen).toContain('procesadas 1 de 2');
      expect([...component.seleccionadas()]).toEqual([2]);
      expect(component.reenviandoInvitaciones()).toBeFalse();
    }));

    it('si el servidor rechaza el inicio muestra el motivo y no consulta nada', fakeAsync(() => {
      reenviar.and.returnValue(throwError(() => ({ error: { message: 'Ya hay un envío de invitaciones en curso. Espera a que termine' } })));
      component.alternarTodos();

      component.reenviarSeleccionadas();
      component.confirmAction();
      tick(5000);

      expect(aviso).toHaveBeenCalledWith(jasmine.objectContaining({
        severity: 'error', detail: 'Ya hay un envío de invitaciones en curso. Espera a que termine'
      }));
      expect(avance).not.toHaveBeenCalled();
      expect(component.reenviandoInvitaciones()).toBeFalse();
      expect(component.seleccionadas().size).toBe(2);
    }));

    it('si no se puede consultar el avance tres veces avisa que el envío sigue en el servidor', fakeAsync(() => {
      avance.and.returnValue(throwError(() => new Error('sin red')));
      component.alternarTodos();
      component.reenviarSeleccionadas();
      component.confirmAction();

      tick(6000);

      expect(component.reenviandoInvitaciones()).toBeFalse();
      expect(component.informeEnvio()?.resumen).toContain('Sigue en curso en el servidor');
    }));

    it('una consulta fallida aislada no corta el seguimiento', fakeAsync(() => {
      avance.and.returnValues(
        throwError(() => new Error('corte')),
        ok(terminado([{ id: 1, estado: 'ENVIADA' }, { id: 2, estado: 'ENVIADA' }]))
      );
      component.alternarTodos();
      component.reenviarSeleccionadas();
      component.confirmAction();

      tick(4000);

      expect(component.reenviandoInvitaciones()).toBeFalse();
      expect(aviso).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Invitaciones enviadas' }));
    }));

    it('mientras se envía no se puede lanzar otro envío', fakeAsync(() => {
      component.alternarTodos();
      component.reenviarSeleccionadas();
      component.confirmAction();
      component.confirmDialog.set(null);

      component.reenviarSeleccionadas();

      expect(component.confirmDialog()).toBeNull();
      discardPeriodicTasks();
    }));

    it('con permiso de modificar y portal habilitado se puede reenviar', () => {
      expect(component.puedeReenviarInvitaciones()).toBeTrue();
      component.ownerPortalMode.set('PORTAL_OPCIONAL');
      expect(component.puedeReenviarInvitaciones()).toBeTrue();
    });

    it('la etiqueta de invitación pendiente no se muestra en quien está de baja', () => {
      const estado = (activo: boolean, estadoAccesoPortal: string) => ({ activo, estadoAccesoPortal }) as any;

      expect(component.mostrarEstadoPortal(estado(true, 'INVITACION_PENDIENTE'))).toBeTrue();
      expect(component.mostrarEstadoPortal(estado(false, 'INVITACION_PENDIENTE'))).toBeFalse();
      expect(component.mostrarEstadoPortal(estado(false, 'REVOCADO'))).toBeTrue();
    });

    it('acceso pendiente e invitación pendiente se muestran como una sola etiqueta', () => {
      const estado = (cuentaPendiente: boolean, estadoAccesoPortal: string) =>
        ({ activo: true, cuentaPendiente, estadoAccesoPortal }) as any;

      expect(component.portalAccessLabel(estado(true, 'INVITACION_PENDIENTE'))).toBe('Invitación pendiente');
      expect(component.portalAccessLabel(estado(true, 'ACTIVO'))).toBe('Invitación pendiente');
      expect(component.portalAccessLabel(estado(false, 'INVITACION_PENDIENTE'))).toBe('Invitación pendiente');
      expect(component.portalAccessLabel(estado(false, 'ACTIVO'))).toBe('Portal activo');
      expect(component.portalAccessClass(estado(true, 'ACTIVO'))).toBe(component.portalAccessClass(estado(false, 'INVITACION_PENDIENTE')));
    });
  });

  describe('restablecer acceso del apoderado', () => {
    let solicitar: jasmine.Spy;
    let aviso: jasmine.Spy;

    beforeEach(() => {
      solicitar = spyOn((component as any).apoderadoService, 'requestPasswordReset').and.returnValue(of({ success: true }));
      aviso = spyOn((component as any).messageService, 'add');
      component.selectedClientForReset.set({
        id: 8,
        userId: 21,
        nombre: 'María',
        apellido: 'Rojas',
        email: 'maria@example.test',
        activo: true
      } as any);
      component.showPasswordResetModal.set(true);
    });

    it('envía la empresa seleccionada junto con la cuenta del apoderado', () => {
      spyOnProperty(component, 'activeCompanyId', 'get').and.returnValue(4);

      component.submitPasswordReset();

      expect(solicitar).toHaveBeenCalledWith(21, 'maria@example.test', 4);
      expect(component.showPasswordResetModal()).toBeFalse();
      expect(aviso).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'success' }));
    });

    it('mantiene abierto el diálogo cuando el servidor rechaza la solicitud', () => {
      solicitar.and.returnValue(throwError(() => ({ error: { message: 'La cuenta todavía no está habilitada' } })));

      component.submitPasswordReset();

      expect(component.showPasswordResetModal()).toBeTrue();
      expect(aviso).toHaveBeenCalledWith(jasmine.objectContaining({
        severity: 'error',
        detail: 'La cuenta todavía no está habilitada'
      }));
    });
  });

  describe('autorización del uso de IA', () => {
    const estado = (estadoIa?: 'OTORGADO' | 'RETIRADO') => ({
      avisoPublicado: true, avisoVersion: 1, informada: true, finalidades: estadoIa
        ? [{ codigo: 'USO_IA_CLINICA', descripcion: 'IA', estado: estadoIa, fecha: null, canal: null }] : []
    }) as any;

    beforeEach(() => {
      component.selectedClientId.set(7);
      spyOn(component, 'canClientAction').and.returnValue(true);
    });

    it('sin registro, el cliente figura como no autorizado', () => {
      component.estadoPrivacidadCliente.set(estado());

      expect(component.estadoIaCliente()).toBe('SIN_REGISTRO');
    });

    it('el personal registra lo que el cliente decidió, para ese cliente', () => {
      const decidir = spyOn((component as any).privacidadService, 'decidirPorElCliente').and.returnValues(
        of({ success: true, message: 'ok', data: estado('OTORGADO') }),
        of({ success: true, message: 'ok', data: estado('RETIRADO') }));
      spyOn((component as any).messageService, 'add');

      component.decidirIaCliente(true);
      expect(decidir).toHaveBeenCalledWith(7, 'USO_IA_CLINICA', true, undefined);
      expect(component.estadoIaCliente()).toBe('OTORGADO');

      component.decidirIaCliente(false);
      expect(decidir).toHaveBeenCalledWith(
        7,
        'USO_IA_CLINICA',
        false,
        'Revocación solicitada presencialmente por el cliente'
      );
      expect(component.estadoIaCliente()).toBe('RETIRADO');
    });

    it('sin permiso para modificar clientes no se registra nada', () => {
      (component.canClientAction as jasmine.Spy).and.returnValue(false);
      const decidir = spyOn((component as any).privacidadService, 'decidirPorElCliente');

      component.decidirIaCliente(true);

      expect(decidir).not.toHaveBeenCalled();
    });
  });
  describe('detalle del cliente', () => {
    it('pide solo las mascotas de ese cliente, en una página dentro del límite del servidor', () => {
      const mascotas = [{ id: 1, nombreCompleto: 'Luna', apoderadoId: 7 }, { id: 2, nombreCompleto: 'Rocky', apoderadoId: 7 }];
      spyOn((component as any).apoderadoService, 'getById').and.returnValue(of({ data: { id: 7 } }));
      const listar = spyOn((component as any).mascotaService, 'listar').and.returnValue(of({ data: { content: mascotas } }));
      spyOn((component as any).privacidadService, 'estadoDelCliente').and.returnValue(of({ data: {} }));

      component.viewClientDetail({ id: 7 } as any);

      expect(listar.calls.mostRecent().args.slice(1)).toEqual([undefined, undefined, 0, 100, undefined, false, 7]);
      expect(component.clientPets().map(p => p.id)).toEqual([1, 2]);
      expect(component.displayDetailModal()).toBeTrue();
    });
  });

  describe('fecha de nacimiento al editar', () => {
    it('un cliente antiguo llega sin fecha y el formulario la exige antes de guardar', () => {
      spyOn((component as any).apoderadoService, 'getById').and.returnValue(of({ success: true, data: { id: 5, nombre: 'Luis', apellido: 'Rojas', fechaNacimiento: null } } as any));
      spyOn(component, 'loadClientRoles');

      component.editClient({ id: 5 } as any);

      const control = component.clientForm.get('fechaNacimiento')!;
      expect(control.errors?.['required']).toBeTrue();
      expect(component.fechaNacimientoErrorMsg).toContain('obligatoria');
    });

    it('rechaza una fecha de menor y acepta la de un adulto', () => {
      const control = component.clientForm.get('fechaNacimiento')!;
      const anio = new Date().getFullYear();

      control.setValue(`${anio - 10}-06-15`);
      expect(control.errors?.['menorDeEdad']).toBeTrue();
      expect(component.fechaNacimientoErrorMsg).toContain('mayor de edad');

      control.setValue(`${anio - 40}-06-15`);
      expect(control.valid).toBeTrue();
    });
  });
});
