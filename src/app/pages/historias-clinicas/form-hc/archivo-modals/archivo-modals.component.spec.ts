import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ArchivoModalsComponent } from './archivo-modals.component';
import { VisorImagenService } from '../../../../core/services/visor-imagen.service';

describe('ArchivoModalsComponent', () => {
  let component: ArchivoModalsComponent;
  let fixture: ComponentFixture<ArchivoModalsComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ArchivoModalsComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(ArchivoModalsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
  it('la imagen de un hemograma o una radiografía subida como foto se puede ampliar con un clic', () => {
    const visor = TestBed.inject(VisorImagenService);
    fixture.componentRef.setInput('previewArchivo', { id: 1, nombre: 'hemograma.jpg', tipo: 'LABORATORIO', tamanioBytes: 1000 });
    fixture.componentRef.setInput('previewTipo', 'imagen');
    fixture.componentRef.setInput('previewUrl', 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7');
    fixture.detectChanges();
    const foto = (fixture.nativeElement as HTMLElement).querySelector('img[role="button"]') as HTMLImageElement;

    expect(foto).not.toBeNull();
    foto.click();

    expect(visor.imagen()?.descripcion).toBe('hemograma.jpg');
    visor.cerrar();
  });
});
