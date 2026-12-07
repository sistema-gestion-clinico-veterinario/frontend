import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ToastModule } from 'primeng/toast';
import { DescargasMasivasService } from '../../../../core/services/descargas-masivas.service';
import { ResumenAlertasDescarga } from '../../../../models/privacy/descargas-masivas.model';
import { VetIconComponent } from '../../../../shared/components/vet-icon/vet-icon.component';

@Component({
  selector: 'app-descargas-masivas',
  standalone: true,
  imports: [CommonModule, RouterLink, ToastModule, VetIconComponent],
  providers: [MessageService],
  templateUrl: './descargas-masivas.component.html',
  styleUrl: '../privacy-subpage.scss'
})
export class DescargasMasivasComponent implements OnInit {
  private readonly service = inject(DescargasMasivasService);
  private readonly messages = inject(MessageService);

  readonly resumen = signal<ResumenAlertasDescarga | null>(null);
  readonly cargando = signal(true);
  readonly error = signal('');
  readonly soloPendientes = signal(true);
  readonly trabajando = signal<number | null>(null);

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.cargando.set(true);
    this.error.set('');
    this.service.listar(this.soloPendientes()).subscribe({
      next: respuesta => {
        this.resumen.set(respuesta.data ?? null);
        this.cargando.set(false);
      },
      error: err => {
        this.error.set(err.error?.message ?? 'No se pudieron cargar las alertas.');
        this.cargando.set(false);
      }
    });
  }

  cambiarFiltro(soloPendientes: boolean): void {
    this.soloPendientes.set(soloPendientes);
    this.cargar();
  }

  marcarRevisada(id: number): void {
    if (this.trabajando() !== null) return;
    this.trabajando.set(id);
    this.service.marcarRevisada(id).subscribe({
      next: () => {
        this.trabajando.set(null);
        this.messages.add({ severity: 'success', summary: 'Alerta revisada', detail: 'Quedó registrada en la auditoría.' });
        this.cargar();
      },
      error: err => {
        this.trabajando.set(null);
        this.messages.add({
          severity: 'error',
          summary: 'No se pudo marcar',
          detail: err.error?.message ?? 'Inténtalo nuevamente.'
        });
      }
    });
  }
}
