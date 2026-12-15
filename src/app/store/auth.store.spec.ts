import { TestBed } from '@angular/core/testing';
import { AuthStore } from './auth.store';
import { MenuItemDTO, MenuStructureDTO } from '../models/response/auth-login-response.model';

const cleanAuth = {
  token: null as null,
  refreshToken: null as null,
  roles: [] as string[],
  menu: [] as (MenuItemDTO | MenuStructureDTO)[],
  passwordChanged: false,
  needsCompanySelection: false,
};

function flatItem(codigo: string, overrides: Partial<MenuItemDTO> = {}): MenuItemDTO {
  return {
    id: 1, codigo, nombre: codigo,
    activo: true, leer: true, escribir: false, modificar: false, eliminar: false,
    ruta: `/${codigo.toLowerCase()}`,
    ...overrides,
  } as MenuItemDTO;
}

describe('AuthStore', () => {
  let store: InstanceType<typeof AuthStore>;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    store = TestBed.inject(AuthStore);
    store.logout();
  });

  describe('setAuth storage seguro', () => {
    it('no persiste identidad, permisos ni tokens en localStorage', () => {
      store.setAuth({
        ...cleanAuth,
        token: 'jwt-secreto',
        refreshToken: 'refresh-secreto',
        roles: ['ROLE_ADMIN'],
        menu: [flatItem('VISTA_MASCOTAS', { ruta: '/mascotas' })],
      });

      const persisted = JSON.parse(localStorage.getItem('auth_ui_preferences') ?? '{}');

      expect(store.token()).toBe('jwt-secreto');
      expect(persisted.token).toBeUndefined();
      expect(persisted.refreshToken).toBeUndefined();
      expect(persisted.roles).toBeUndefined();
      expect(persisted.menu).toBeUndefined();
      expect(persisted.allowedRoutes).toBeUndefined();
      expect(localStorage.getItem('auth')).toBeNull();
      expect(store.sessionStatus()).toBe('authenticated');
    });
  });

  describe('preferencias por clínica', () => {
    const empresa = (id: number) => ({ establishmentId: id, name: `Clínica ${id}` });

    it('cada clínica guarda sus preferencias en su propia clave', () => {
      store.setAuth({ ...cleanAuth, companyId: 1, companySlug: 'clinica-a', selectedEnterprise: empresa(1), roles: ['ROLE_ADMIN'], menu: [] });

      expect(localStorage.getItem('auth_ui_preferences:clinica-a')).toContain('"establishmentId":1');
      expect(localStorage.getItem('auth_ui_preferences')).toBeNull();
    });

    it('cerrar sesión en una clínica no borra las preferencias de otra', () => {
      localStorage.setItem('auth_ui_preferences:clinica-b', JSON.stringify({ selectedEnterprise: empresa(2) }));
      store.setAuth({ ...cleanAuth, companyId: 1, companySlug: 'clinica-a', selectedEnterprise: empresa(1), roles: ['ROLE_ADMIN'], menu: [] });

      store.logout();

      expect(localStorage.getItem('auth_ui_preferences:clinica-a')).toBeNull();
      expect(localStorage.getItem('auth_ui_preferences:clinica-b')).not.toBeNull();
    });

    it('la cuenta de plataforma, sin clínica, conserva la clave de siempre', () => {
      store.setAuth({ ...cleanAuth, companyId: null, companySlug: null, selectedEnterprise: empresa(9), roles: ['ROLE_SUPER'], menu: [] });

      expect(localStorage.getItem('auth_ui_preferences')).toContain('"establishmentId":9');

      store.logout();

      expect(localStorage.getItem('auth_ui_preferences')).toBeNull();
    });

    it('no guarda identidad ni tokens bajo la clave de la clínica', () => {
      store.setAuth({ ...cleanAuth, companyId: 1, companySlug: 'clinica-a', token: 'jwt-secreto', roles: ['ROLE_ADMIN'], menu: [] });

      const guardado = localStorage.getItem('auth_ui_preferences:clinica-a') ?? '';

      expect(guardado).not.toContain('jwt-secreto');
      expect(guardado).not.toContain('ROLE_ADMIN');
    });
  });

  describe('hasAccess – flat menu item', () => {
    it('returns true when flat item has the requested permission', () => {
      store.setAuth({ ...cleanAuth, roles: ['ROLE_EMPLEADO'], menu: [flatItem('VISTA_MASCOTAS')] });
      expect(store.hasAccess('VISTA_MASCOTAS', 'leer')).toBeTrue();
    });

    it('returns false when the item is not present in the menu', () => {
      store.setAuth({ ...cleanAuth, roles: ['ROLE_EMPLEADO'], menu: [] });
      expect(store.hasAccess('VISTA_MASCOTAS', 'leer')).toBeFalse();
    });
  });

  describe('hasAccess – alias resolution', () => {
    it('resolves HISTORIAS alias to VISTA_HISTORIAS before searching', () => {
      store.setAuth({ ...cleanAuth, roles: ['ROLE_EMPLEADO'], menu: [flatItem('VISTA_HISTORIAS')] });
      expect(store.hasAccess('HISTORIAS', 'leer')).toBeTrue();
    });
  });

  describe('hasAccess – MenuStructureDTO', () => {
    it('finds a vista nested inside a MenuStructureDTO group', () => {
      const group: MenuStructureDTO = {
        ventanaNombre: 'Gestión', orden: 1,
        vistas: [flatItem('VISTA_EMPLEADOS', { escribir: true })],
      };
      store.setAuth({ ...cleanAuth, roles: ['ROLE_EMPLEADO'], menu: [group] });
      expect(store.hasAccess('VISTA_EMPLEADOS', 'escribir')).toBeTrue();
    });
  });

  describe('hasRouteAccess', () => {
    it('does not bypass route permissions for a platform administrator', () => {
      store.setAuth({ ...cleanAuth, activeRolePurpose: 'PLATFORM_ADMIN', menu: [] });
      expect(store.hasRouteAccess('cualquier/ruta')).toBeFalse();
    });

    it('normalizes a route with leading and trailing slashes before matching', () => {
      store.setAuth({ ...cleanAuth, roles: ['ROLE_EMPLEADO'], menu: [flatItem('VISTA_MASCOTAS', { ruta: '/mascotas' })] });
      expect(store.hasRouteAccess('/mascotas/')).toBeTrue();
    });

    it('resolves the alias admin/mascotas → mascotas before checking allowedRoutes', () => {
      store.setAuth({ ...cleanAuth, roles: ['ROLE_EMPLEADO'], menu: [flatItem('VISTA_MASCOTAS', { ruta: '/mascotas' })] });
      expect(store.hasRouteAccess('admin/mascotas')).toBeTrue();
    });

    it('la pantalla de privacidad se abre con el módulo Mi Empresa, sea cual sea la ruta con la que llegue al menú', () => {
      for (const ruta of ['/company', '/admin/company']) {
        store.setAuth({ ...cleanAuth, roles: ['ROLE_ADMIN'], menu: [flatItem('VISTA_COMPANY', { ruta })] });

        expect(store.hasRouteAccess('admin/privacidad')).withContext(ruta).toBeTrue();
        expect(store.hasRouteAccess('/admin/privacidad/')).withContext(ruta).toBeTrue();
      }
    });

    it('todas las pantallas de privacidad, incluida Cumplimiento y privacidad, se abren con el módulo Mi Empresa', () => {
      const pantallas = ['admin/privacidad', 'admin/privacidad/solicitudes', 'admin/privacidad/derechos',
        'admin/privacidad/descargas', 'admin/privacidad/configuracion'];
      for (const ruta of ['/company', '/admin/company']) {
        store.setAuth({ ...cleanAuth, roles: ['ROLE_ADMIN'], menu: [flatItem('VISTA_COMPANY', { ruta })] });

        for (const pantalla of pantallas) {
          expect(store.hasRouteAccess(pantalla)).withContext(`${pantalla} con ${ruta}`).toBeTrue();
        }
      }
    });

    it('sin Mi Empresa en el menú tampoco se entra a Cumplimiento y privacidad', () => {
      store.setAuth({ ...cleanAuth, roles: ['ROLE_EMPLEADO'], menu: [flatItem('VISTA_MASCOTAS', { ruta: '/mascotas' })] });

      expect(store.hasRouteAccess('admin/privacidad/configuracion')).toBeFalse();
    });

    it('sin Mi Empresa en el menú no se puede entrar a la pantalla de privacidad', () => {
      store.setAuth({ ...cleanAuth, roles: ['ROLE_EMPLEADO'], menu: [flatItem('VISTA_MASCOTAS', { ruta: '/mascotas' })] });

      expect(store.hasRouteAccess('admin/privacidad')).toBeFalse();
    });

    it('allows legal/accept for any authenticated user regardless of RBAC menu (utility route, like profile/password-change)', () => {
      store.setAuth({ ...cleanAuth, activeRolePurpose: 'PLATFORM_ADMIN', menu: [] });
      expect(store.hasRouteAccess('legal/accept')).toBeTrue();
      expect(store.hasRouteAccess('/legal/accept/')).toBeTrue();
    });
  });

  describe('rutas hijas y simulacion de rol', () => {
    it('allows child routes under an allowed module route', () => {
      store.setAuth({ ...cleanAuth, roles: ['ROLE_EMPLEADO'], menu: [flatItem('VISTA_MASCOTAS', { ruta: '/mascotas' })] });
      expect(store.hasRouteAccess('admin/mascotas/123/editar')).toBeTrue();
    });

    it('changes active role and menu while preserving original roles', () => {
      const originalMenu = [flatItem('VISTA_MASCOTAS', { ruta: '/mascotas' })];
      const simulatedMenu = [flatItem('VISTA_PAGOS', { ruta: '/admin/pagos' })];
      store.setAuth({ ...cleanAuth, roles: ['ROLE_ADMIN'], menu: originalMenu });

      store.simulateRole(2, 'ROLE_RECEPCIONISTA', simulatedMenu);

      expect(store.roles()).toEqual(['ROLE_RECEPCIONISTA']);
      expect(store.originalRoles()).toEqual(['ROLE_ADMIN']);
      expect(store.hasRouteAccess('admin/pagos')).toBeTrue();

      store.stopSimulation();

      expect(store.roles()).toEqual(['ROLE_ADMIN']);
      expect(store.hasRouteAccess('mascotas')).toBeTrue();
    });
  });

  describe('isSuperAdmin / isAdmin', () => {
    it('isSuperAdmin returns true for PLATFORM_ADMIN purpose', () => {
      store.setAuth({ ...cleanAuth, activeRolePurpose: 'PLATFORM_ADMIN', menu: [] });
      expect(store.isSuperAdmin()).toBeTrue();
    });

    it('isAdmin returns true for COMPANY_ADMIN purpose', () => {
      store.setAuth({ ...cleanAuth, activeRolePurpose: 'COMPANY_ADMIN', menu: [] });
      expect(store.isAdmin()).toBeTrue();
    });

    it('isSuperAdmin returns false for COMPANY_ADMIN purpose', () => {
      store.setAuth({ ...cleanAuth, activeRolePurpose: 'COMPANY_ADMIN', menu: [] });
      expect(store.isSuperAdmin()).toBeFalse();
    });
  });
});
