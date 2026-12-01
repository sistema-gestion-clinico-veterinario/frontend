import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, computed, effect, inject, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { OpcionesSondeoVisible, sondeoVisible } from '../utils/sondeo-visible';

export type PreferenciaAhorro = 'automatico' | 'siempre' | 'nunca';

export const FACTOR_RALENTIZACION = 3;

const CLAVE_ALMACENAMIENTO = 'softvet_ahorro_preferencia';
const NIVEL_BATERIA_BAJA = 0.2;
const CONEXIONES_LENTAS = new Set(['slow-2g', '2g', '3g']);

interface ConexionDeRed extends EventTarget {
  saveData?: boolean;
  effectiveType?: string;
}

interface AdministradorDeBateria extends EventTarget {
  level: number;
  charging: boolean;
}

type NavegadorConSenales = Navigator & {
  connection?: ConexionDeRed;
  getBattery?: () => Promise<AdministradorDeBateria>;
};

function esPreferencia(valor: string | null): valor is PreferenciaAhorro {
  return valor === 'automatico' || valor === 'siempre' || valor === 'nunca';
}

@Injectable({ providedIn: 'root' })
export class AhorroEnergiaService {
  private readonly documento = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly navegador = this.documento.defaultView?.navigator as NavegadorConSenales | undefined;
  private readonly preferenciaSenal = signal<PreferenciaAhorro>(this.leerPreferencia());

  readonly saveData = signal(false);
  readonly conexionLenta = signal(false);
  readonly bateriaBaja = signal(false);
  readonly pestanaOculta = signal(false);
  readonly preferencia = this.preferenciaSenal.asReadonly();

  readonly modoAhorroActivo = computed(() => {
    const preferencia = this.preferenciaSenal();
    if (preferencia === 'siempre') return true;
    if (preferencia === 'nunca') return false;
    return this.saveData() || this.conexionLenta() || this.bateriaBaja();
  });

  readonly motivos = computed<string[]>(() => {
    if (!this.modoAhorroActivo()) return [];
    if (this.preferenciaSenal() === 'siempre') return ['activado por el usuario'];
    const motivos: string[] = [];
    if (this.saveData()) motivos.push('ahorro de datos del navegador');
    if (this.conexionLenta()) motivos.push('conexión lenta');
    if (this.bateriaBaja()) motivos.push('batería baja');
    return motivos;
  });

  readonly factor = computed(() => (this.modoAhorroActivo() ? FACTOR_RALENTIZACION : 1));

  constructor() {
    this.observarConexion();
    this.observarBateria();
    this.observarVisibilidad();
    effect(() => this.documento.documentElement.classList.toggle('modo-ahorro', this.modoAhorroActivo()));
  }

  setPreferencia(preferencia: PreferenciaAhorro): void {
    this.preferenciaSenal.set(preferencia);
    try {
      this.documento.defaultView?.localStorage.setItem(CLAVE_ALMACENAMIENTO, preferencia);
    } catch {
      return;
    }
  }

  sondeo(periodoMs: number, opciones: OpcionesSondeoVisible = {}): Observable<void> {
    return sondeoVisible(periodoMs, { ...opciones, factor: () => this.factor() });
  }

  private leerPreferencia(): PreferenciaAhorro {
    try {
      const guardada = this.documento.defaultView?.localStorage.getItem(CLAVE_ALMACENAMIENTO) ?? null;
      return esPreferencia(guardada) ? guardada : 'automatico';
    } catch {
      return 'automatico';
    }
  }

  private observarConexion(): void {
    const conexion = this.navegador?.connection;
    if (!conexion) return;
    const leer = () => {
      this.saveData.set(conexion.saveData === true);
      this.conexionLenta.set(CONEXIONES_LENTAS.has(conexion.effectiveType ?? ''));
    };
    leer();
    conexion.addEventListener?.('change', leer);
    this.destroyRef.onDestroy(() => conexion.removeEventListener?.('change', leer));
  }

  private observarBateria(): void {
    const navegador = this.navegador;
    if (typeof navegador?.getBattery !== 'function') return;
    let destruido = false;
    let bateria: AdministradorDeBateria | null = null;
    const leer = () => {
      if (bateria) this.bateriaBaja.set(bateria.level <= NIVEL_BATERIA_BAJA && !bateria.charging);
    };

    let solicitud: Promise<AdministradorDeBateria>;
    try {
      solicitud = navegador.getBattery();
    } catch {
      return;
    }
    solicitud
      .then(obtenida => {
        if (destruido) return;
        bateria = obtenida;
        leer();
        obtenida.addEventListener('levelchange', leer);
        obtenida.addEventListener('chargingchange', leer);
      })
      .catch(() => this.bateriaBaja.set(false));

    this.destroyRef.onDestroy(() => {
      destruido = true;
      bateria?.removeEventListener('levelchange', leer);
      bateria?.removeEventListener('chargingchange', leer);
    });
  }

  private observarVisibilidad(): void {
    const actualizar = () => this.pestanaOculta.set(this.documento.visibilityState === 'hidden');
    actualizar();
    this.documento.addEventListener('visibilitychange', actualizar);
    this.destroyRef.onDestroy(() => this.documento.removeEventListener('visibilitychange', actualizar));
  }
}
