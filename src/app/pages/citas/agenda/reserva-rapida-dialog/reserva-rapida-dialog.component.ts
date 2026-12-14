import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CitaService } from '../../../../core/services/cita.service';
import { ServicioResponse } from '../../../../models/response/servicio-response';
import { CitaResponse } from '../../../../models/response/cita-response';
import { VetIconComponent } from '../../../../shared/components/vet-icon/vet-icon.component';
import { EmpleadoHabilitable, personalDelServicio } from '../../../../shared/utils/personal-del-servicio.util';

const TELEFONO = /^\+?[0-9 ]{7,15}$/;
const NOMBRE_MASCOTA = /^[\p{L}\p{N} .'-]+$/u;
const NOMBRE_CONTACTO = /^[\p{L} .'-]+$/u;

@Component({
  selector: 'app-reserva-rapida-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [FormsModule, VetIconComponent],
  templateUrl: './reserva-rapida-dialog.component.html'
})
export class ReservaRapidaDialogComponent {
  private readonly citaService = inject(CitaService);

  readonly empleados = input.required<EmpleadoHabilitable[]>();
  readonly servicios = input.required<ServicioResponse[]>();
  readonly closed = output<void>();
  readonly reservado = output<CitaResponse>();

  readonly veterinarioId = signal<number | null>(null);
  readonly servicioId = signal<number | null>(null);
  readonly esEmergencia = signal(false);
  readonly fecha = signal('');
  readonly hora = signal('');
  readonly motivo = signal('');
  readonly nombreMascota = signal('');
  readonly nombreContacto = signal('');
  readonly telefono = signal('');
  readonly horarios = signal<string[]>([]);
  readonly cargandoHorarios = signal(false);
  readonly enviando = signal(false);
  readonly error = signal('');
  readonly intentado = signal(false);

  readonly serviciosDisponibles = computed(() => this.servicios().filter(s => s.activo && s.disponible));
  readonly servicioElegido = computed(() => this.serviciosDisponibles().find(s => s.id === this.servicioId()) ?? null);
  readonly permiteEmergencia = computed(() => !!this.servicioElegido()?.permiteEmergencia);
  readonly personalDisponible = computed(() => {
    const servicio = this.servicioElegido();
    return servicio ? personalDelServicio(this.empleados(), servicio) : [];
  });
  readonly hoy = this.aTexto(new Date());

  readonly errorMotivo = computed(() => this.motivo().trim().length < 5 ? 'Indica el motivo (mínimo 5 letras)' : '');
  readonly errorTelefono = computed(() => {
    const valor = this.telefono().trim();
    return valor && !TELEFONO.test(valor) ? 'El teléfono debe tener entre 7 y 15 dígitos' : '';
  });
  readonly errorNombreMascota = computed(() => {
    const valor = this.nombreMascota().trim();
    return valor && !NOMBRE_MASCOTA.test(valor) ? 'El nombre contiene caracteres no permitidos' : '';
  });
  readonly errorNombreContacto = computed(() => {
    const valor = this.nombreContacto().trim();
    return valor && !NOMBRE_CONTACTO.test(valor) ? 'El nombre contiene caracteres no permitidos' : '';
  });
  readonly horarioListo = computed(() => this.esEmergencia() || (!!this.fecha() && !!this.hora()));
  readonly formularioValido = computed(() =>
    !!this.veterinarioId() && !!this.servicioId() && this.horarioListo() && !this.errorMotivo()
    && !this.errorTelefono() && !this.errorNombreMascota() && !this.errorNombreContacto());

  elegirVeterinario(valor: number | null): void {
    const id = valor ? Number(valor) : null;
    this.veterinarioId.set(id !== null && this.personalDisponible().some(p => p.value === id) ? id : null);
    this.cargarHorarios();
  }

  elegirServicio(valor: number | null): void {
    this.servicioId.set(valor ? Number(valor) : null);
    if (!this.permiteEmergencia()) this.esEmergencia.set(false);
    if (!this.personalDisponible().some(p => p.value === this.veterinarioId())) this.veterinarioId.set(null);
    this.cargarHorarios();
  }

  elegirFecha(valor: string): void {
    this.fecha.set(valor);
    this.cargarHorarios();
  }

  alternarEmergencia(valor: boolean): void {
    this.esEmergencia.set(valor);
    this.hora.set('');
    if (!valor) this.cargarHorarios();
  }

  reservar(): void {
    this.intentado.set(true);
    if (!this.formularioValido() || this.enviando()) return;
    const [fecha, hora] = this.esEmergencia() ? this.ahoraMasMargen() : [this.fecha(), this.hora()];
    this.enviando.set(true);
    this.error.set('');
    this.citaService.reservaRapida({
      veterinarioId: this.veterinarioId()!,
      servicioId: this.servicioId()!,
      fechaHoraInicio: `${fecha}T${hora}:00`,
      motivoCita: this.motivo().trim(),
      esEmergencia: this.esEmergencia(),
      nombreMascota: this.nombreMascota().trim() || undefined,
      nombreContacto: this.nombreContacto().trim() || undefined,
      telefono: this.telefono().trim() || undefined
    }).subscribe({
      next: res => {
        this.enviando.set(false);
        this.reservado.emit(res.data);
      },
      error: err => {
        this.enviando.set(false);
        this.error.set(err.error?.message || 'No se pudo reservar el horario');
      }
    });
  }

  private cargarHorarios(): void {
    this.hora.set('');
    this.horarios.set([]);
    if (this.esEmergencia() || !this.veterinarioId() || !this.servicioId() || !this.fecha()) return;
    this.cargandoHorarios.set(true);
    this.citaService.getAdminDisponibilidad(this.veterinarioId()!, this.fecha(), this.servicioId()!, false).subscribe({
      next: res => {
        this.horarios.set(res.data ?? []);
        this.cargandoHorarios.set(false);
      },
      error: () => this.cargandoHorarios.set(false)
    });
  }

  private ahoraMasMargen(): [string, string] {
    const inicio = new Date();
    inicio.setSeconds(0, 0);
    inicio.setMinutes(inicio.getMinutes() + 2);
    const hora = `${String(inicio.getHours()).padStart(2, '0')}:${String(inicio.getMinutes()).padStart(2, '0')}`;
    return [this.aTexto(inicio), hora];
  }

  private aTexto(fecha: Date): string {
    return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
  }
}
