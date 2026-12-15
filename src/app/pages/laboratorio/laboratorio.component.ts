import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, catchError, debounceTime, distinctUntilChanged, of, switchMap } from 'rxjs';
import { MascotaService } from '../../core/services/mascota.service';
import { MascotaResponse } from '../../models/response/mascota-response';
import { IaAutorizacionService, esErrorDeAutorizacionIa } from '../../core/services/ia-autorizacion.service';
import { AutorizacionIa } from '../../models/response/autorizacion-ia-response';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ToastModule } from 'primeng/toast';
import { MessageService } from 'primeng/api';
import { LaboratorioIaService } from '../../core/services/laboratorio-ia.service';
import { LaboratorioIAResponse, ParametroClinico } from '../../models/response/laboratorio-ia-response';
import { CompanyComplianceService } from '../../core/services/company-compliance.service';
import { VetIconComponent } from '../../shared/components/vet-icon/vet-icon.component';
import { VisorImagenDirective } from '../../core/directives/visor-imagen.directive';
import { ActivableDirective } from '../../core/directives/activable.directive';

@Component({
  selector: 'app-laboratorio',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [ActivableDirective, VetIconComponent, CommonModule, FormsModule, ToastModule, VisorImagenDirective],
  providers: [MessageService],
  templateUrl: './laboratorio.component.html',
})
export class LaboratorioComponent {
  private readonly service = inject(LaboratorioIaService);
  private readonly toast   = inject(MessageService);
  private readonly mascotaService = inject(MascotaService);
  private readonly autorizacionService = inject(IaAutorizacionService);
  private readonly complianceService = inject(CompanyComplianceService);
  private readonly busquedas = new Subject<string>();

  mascota        = signal<MascotaResponse | null>(null);
  resultados     = signal<MascotaResponse[]>([]);
  buscando       = signal(false);
  autorizacion   = signal<AutorizacionIa | null>(null);
  verificando    = signal(false);
  errorAutorizacion = signal(false);
  textoBusqueda  = signal('');
  iaDisponible   = signal<boolean | null>(null);

  readonly puedeAnalizar = computed(() =>
    !!this.archivo() && !!this.mascota() && !!this.autorizacion()?.autorizada && !this.cargando());

  constructor() {
    inject(DestroyRef).onDestroy(() => this.actualizarVistaPrevia(null));
    this.complianceService.actualesDeMiClinica().subscribe({
      next: respuesta => this.iaDisponible.set(
        !!respuesta.data.find(control => control.control === 'USO_IA')?.habilitado
      ),
      error: () => this.iaDisponible.set(false)
    });
    this.busquedas.pipe(
      debounceTime(300),
      distinctUntilChanged(),
      switchMap(texto => {
        if (texto.trim().length < 2) {
          this.resultados.set([]);
          this.buscando.set(false);
          return of(null);
        }
        this.buscando.set(true);
        return this.mascotaService.listar(undefined, texto.trim(), undefined, 0, 6, true, true).pipe(
          catchError(() => of(null)));
      }),
      takeUntilDestroyed(inject(DestroyRef))
    ).subscribe(respuesta => {
      this.buscando.set(false);
      this.resultados.set(respuesta?.data?.content ?? []);
    });
  }

  buscar(texto: string): void {
    this.textoBusqueda.set(texto);
    this.busquedas.next(texto);
  }

  elegirMascota(mascota: MascotaResponse): void {
    this.mascota.set(mascota);
    this.resultados.set([]);
    this.textoBusqueda.set('');
    const especie = /gato|felin/i.test(mascota.especie ?? '') ? 'Gato' : /perro|canin/i.test(mascota.especie ?? '') ? 'Perro' : null;
    if (especie) this.especie.set(especie);
    this.verificarAutorizacion();
  }

  quitarMascota(): void {
    this.mascota.set(null);
    this.autorizacion.set(null);
    this.errorAutorizacion.set(false);
    this.resultado.set(null);
  }

  verificarAutorizacion(): void {
    const mascota = this.mascota();
    if (!mascota) return;
    this.verificando.set(true);
    this.errorAutorizacion.set(false);
    this.autorizacion.set(null);
    this.autorizacionService.autorizacion(mascota.id).subscribe({
      next: ({ data }) => {
        this.autorizacion.set(data);
        this.verificando.set(false);
      },
      error: () => {
        this.errorAutorizacion.set(true);
        this.verificando.set(false);
      }
    });
  }

  archivo   = signal<File | null>(null);
  especie   = signal<string>('Perro');
  cargando  = signal(false);
  resultado = signal<LaboratorioIAResponse | null>(null);
  arrastrar = signal(false);
  vistaPrevia = signal<string | null>(null);

  readonly ESPECIES = ['Perro', 'Gato'];

  onFileChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files?.length) this.setArchivo(input.files[0]);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.arrastrar.set(false);
    const file = event.dataTransfer?.files[0];
    if (file) this.setArchivo(file);
  }

  private setArchivo(file: File): void {
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    const validas = ['pdf', 'jpg', 'jpeg', 'png', 'bmp', 'tiff'];
    if (!validas.includes(ext)) {
      this.toast.add({ severity: 'warn', summary: 'Formato no válido', detail: 'Use PDF, JPG o PNG.' });
      return;
    }
    this.archivo.set(file);
    this.resultado.set(null);
    this.actualizarVistaPrevia(file, ext);
  }

  private actualizarVistaPrevia(file: File | null, ext = ''): void {
    const anterior = this.vistaPrevia();
    if (anterior) URL.revokeObjectURL(anterior);
    const visible = !!file && ['jpg', 'jpeg', 'png', 'bmp'].includes(ext);
    this.vistaPrevia.set(visible ? URL.createObjectURL(file) : null);
  }

  analizar(): void {
    const file = this.archivo();
    const mascota = this.mascota();
    if (!file || !mascota || !this.autorizacion()?.autorizada) return;
    this.cargando.set(true);
    this.resultado.set(null);

    this.service.analizar(file, this.especie(), mascota.id).subscribe({
      next: res => {
        this.resultado.set(res);
        this.cargando.set(false);
        this.toast.add({ severity: 'success', summary: 'Análisis completado', detail: `${res.secciones_presentes.length} sección(es) extraídas` });
      },
      error: err => {
        this.cargando.set(false);
        if (esErrorDeAutorizacionIa(err)) {
          const actual = this.autorizacion();
          if (actual) this.autorizacion.set({ ...actual, autorizada: false, fecha: null, canal: null });
        }
        const msg = err?.error?.message ?? 'No se pudo conectar con el servicio de IA.';
        this.toast.add({ severity: 'error', summary: 'Error', detail: msg });
      }
    });
  }

  limpiar(): void {
    this.archivo.set(null);
    this.resultado.set(null);
    this.actualizarVistaPrevia(null);
  }

  estadoClass(estado: string): string {
    if (estado === 'alto')  return 'bg-red-50 text-red-600';
    if (estado === 'bajo')  return 'bg-amber-50 text-amber-600';
    return 'bg-green-50 text-green-700';
  }

  estadoDot(estado: string): string {
    if (estado === 'alto')  return 'bg-red-500';
    if (estado === 'bajo')  return 'bg-amber-400';
    return 'bg-green-500';
  }

  tieneSeccion(sec: string): boolean {
    return this.resultado()?.secciones_presentes.includes(sec) ?? false;
  }

  trackByTest(_: number, p: ParametroClinico) { return p.test; }
}
