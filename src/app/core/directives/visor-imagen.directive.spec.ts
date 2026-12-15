import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { VisorImagenDirective } from './visor-imagen.directive';
import { VisorImagenService } from '../services/visor-imagen.service';

const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

@Component({
  standalone: true,
  imports: [VisorImagenDirective],
  template: `
    <div id="contenedor" (click)="clicEnElContenedor = clicEnElContenedor + 1">
      <img id="normal" appVisorImagen [src]="foto" alt="Collar antipulgas" />
      <img id="grande" appVisorImagen="https://cdn.test/grande.jpg" [src]="foto" alt="Miniatura" />
      <img id="roto" appVisorImagen src="/no-existe.png" alt="Rota" />
      <img id="sinalt" appVisorImagen [src]="foto" />
    </div>`
})
class AnfitrionComponent {
  foto = PIXEL;
  clicEnElContenedor = 0;
}

describe('VisorImagenDirective', () => {
  let fixture: ComponentFixture<AnfitrionComponent>;
  let visor: VisorImagenService;
  const imagen = (id: string) => fixture.nativeElement.querySelector('#' + id) as HTMLImageElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [AnfitrionComponent] }).compileComponents();
    fixture = TestBed.createComponent(AnfitrionComponent);
    visor = TestBed.inject(VisorImagenService);
    fixture.detectChanges();
    await Promise.all([imagen('normal'), imagen('sinalt')].map(img => img.decode()));
  });

  it('la imagen se anuncia como botón enfocable para ampliarla', () => {
    expect(imagen('normal').getAttribute('role')).toBe('button');
    expect(imagen('normal').tabIndex).toBe(0);
    expect(imagen('normal').classList).toContain('cursor-zoom-in');
    expect(imagen('normal').getAttribute('aria-label')).toBe('Ampliar imagen: Collar antipulgas');
    expect(imagen('sinalt').getAttribute('aria-label')).toBe('Ampliar imagen');
  });

  it('al hacer clic abre el visor con la imagen y su descripción', () => {
    imagen('normal').click();

    expect(visor.imagen()).toEqual({ src: PIXEL, descripcion: 'Collar antipulgas' });
  });

  it('el clic no se propaga al contenedor, para no disparar otras acciones de la fila o la tarjeta', () => {
    imagen('normal').click();

    expect(fixture.componentInstance.clicEnElContenedor).toBe(0);
  });

  it('con el teclado se abre con Enter y con Espacio', () => {
    imagen('normal').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(visor.imagen()).not.toBeNull();

    visor.cerrar();
    imagen('normal').dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    expect(visor.imagen()).not.toBeNull();
  });

  it('puede ampliar otra dirección distinta de la miniatura mostrada', () => {
    imagen('grande').click();

    expect(visor.imagen()?.src).toBe('https://cdn.test/grande.jpg');
  });

  it('una imagen que no cargó no abre un visor vacío', async () => {
    await new Promise(resolve => setTimeout(resolve, 200));

    imagen('roto').click();

    expect(visor.imagen()).toBeNull();
  });
});
