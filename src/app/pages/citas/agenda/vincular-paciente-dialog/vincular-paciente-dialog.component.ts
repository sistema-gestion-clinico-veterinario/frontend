import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ApoderadoService } from '../../../../core/services/apoderado.service';
import { MascotaService } from '../../../../core/services/mascota.service';
import { CitaService } from '../../../../core/services/cita.service';
import { CitaResponse } from '../../../../models/response/cita-response';
import { ApoderadoListResponse } from '../../../../models/response/apoderado-list-response';
import { MascotaResponse } from '../../../../models/response/mascota-response';
import { VetIconComponent } from '../../../../shared/components/vet-icon/vet-icon.component';

@Component({
  selector: 'app-vincular-paciente-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [FormsModule, VetIconComponent],
  templateUrl: './vincular-paciente-dialog.component.html'
})
export class VincularPacienteDialogComponent {
  private readonly apoderadoService = inject(ApoderadoService);
  private readonly mascotaService = inject(MascotaService);
  private readonly citaService = inject(CitaService);
  private readonly router = inject(Router);

  readonly cita = input.required<CitaResponse>();
  readonly companyId = input<number | null>(null);
  readonly closed = output<void>();
  readonly vinculada = output<CitaResponse>();

  readonly busqueda = signal('');
  readonly propietarios = signal<ApoderadoListResponse[]>([]);
  readonly propietario = signal<ApoderadoListResponse | null>(null);
  readonly mascotas = signal<MascotaResponse[]>([]);
  readonly mascotaId = signal<number | null>(null);
  readonly buscando = signal(false);
  readonly buscado = signal(false);
  readonly enviando = signal(false);
  readonly error = signal('');

  buscar(): void {
    const texto = this.busqueda().trim();
    if (texto.length < 2) return;
    this.buscando.set(true);
    this.propietario.set(null);
    this.mascotas.set([]);
    this.mascotaId.set(null);
    const companyId = this.companyId() ?? undefined;
    const porDocumento = /^\d+$/.test(texto);
    this.apoderadoService.listar(companyId, porDocumento ? undefined : texto, porDocumento ? texto : undefined, 0, 10, true).subscribe({
      next: res => {
        this.propietarios.set(res.data?.content ?? []);
        this.buscando.set(false);
        this.buscado.set(true);
      },
      error: () => {
        this.propietarios.set([]);
        this.buscando.set(false);
        this.buscado.set(true);
      }
    });
  }

  elegirPropietario(propietario: ApoderadoListResponse): void {
    this.propietario.set(propietario);
    this.mascotaId.set(null);
    this.mascotas.set([]);
    const companyId = this.companyId() ?? undefined;
    this.mascotaService.listar(companyId, undefined, undefined, 0, 50, true, true, propietario.id).subscribe({
      next: res => this.mascotas.set(res.data?.content ?? []),
      error: () => this.mascotas.set([])
    });
  }

  vincular(): void {
    const mascotaId = this.mascotaId();
    if (!mascotaId || this.enviando()) return;
    this.enviando.set(true);
    this.error.set('');
    this.citaService.vincularPaciente(this.cita().id, Number(mascotaId)).subscribe({
      next: res => {
        this.enviando.set(false);
        this.vinculada.emit(res.data);
      },
      error: err => {
        this.enviando.set(false);
        this.error.set(err.error?.message || 'No se pudo vincular la cita');
      }
    });
  }

  registrarCliente(): void {
    this.closed.emit();
    this.router.navigate(['/clientes/nuevo']);
  }
}
