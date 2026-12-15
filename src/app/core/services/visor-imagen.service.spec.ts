import { TestBed } from '@angular/core/testing';
import { VisorImagenService } from './visor-imagen.service';

describe('VisorImagenService', () => {
  let servicio: VisorImagenService;

  beforeEach(() => {
    servicio = TestBed.inject(VisorImagenService);
  });

  it('empieza sin imagen abierta', () => {
    expect(servicio.imagen()).toBeNull();
  });

  it('abre la imagen con su descripción', () => {
    servicio.abrir('https://cdn.test/producto.jpg', 'Collar antipulgas');

    expect(servicio.imagen()).toEqual({ src: 'https://cdn.test/producto.jpg', descripcion: 'Collar antipulgas' });
  });

  it('usa «Imagen» cuando no hay descripción', () => {
    servicio.abrir('data:image/png;base64,AA==', '  ');

    expect(servicio.imagen()?.descripcion).toBe('Imagen');
  });

  it('no abre nada con una dirección vacía o ausente', () => {
    servicio.abrir('', 'x');
    servicio.abrir('   ', 'x');
    servicio.abrir(null);
    servicio.abrir(undefined);

    expect(servicio.imagen()).toBeNull();
  });

  it('cierra la imagen', () => {
    servicio.abrir('https://cdn.test/a.jpg');

    servicio.cerrar();

    expect(servicio.imagen()).toBeNull();
  });
});
