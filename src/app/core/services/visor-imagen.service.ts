import { Injectable, signal } from '@angular/core';

export interface ImagenAmpliada {
  src: string;
  descripcion: string;
}

@Injectable({ providedIn: 'root' })
export class VisorImagenService {
  readonly imagen = signal<ImagenAmpliada | null>(null);

  abrir(src: string | null | undefined, descripcion?: string | null): void {
    const direccion = src?.trim();
    if (!direccion) return;
    this.imagen.set({ src: direccion, descripcion: descripcion?.trim() || 'Imagen' });
  }

  cerrar(): void {
    this.imagen.set(null);
  }
}
