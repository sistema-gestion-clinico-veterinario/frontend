import { ComponentFixture, TestBed } from '@angular/core/testing';
import { VetIconComponent } from './vet-icon.component';
import { VET_ICONOS, iconoEspecie, resolverIconoVet } from './vet-icon.registry';

describe('VetIconComponent', () => {
  let fixture: ComponentFixture<VetIconComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [VetIconComponent] });
    fixture = TestBed.createComponent(VetIconComponent);
  });

  it('dibuja el icono propio cuando existe', () => {
    fixture.componentRef.setInput('name', 'huella');
    fixture.detectChanges();
    const svg = fixture.nativeElement.querySelector('svg');
    expect(svg).not.toBeNull();
    expect(svg.querySelectorAll('circle').length).toBe(4);
  });

  it('traduce una clase de PrimeIcons al icono propio equivalente', () => {
    fixture.componentRef.setInput('pi', 'pi pi-calendar text-sm');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('svg')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('i')).toBeNull();
  });

  it('usa el icono de PrimeIcons cuando no hay equivalente', () => {
    fixture.componentRef.setInput('pi', 'pi pi-whatsapp');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('svg')).toBeNull();
    expect(fixture.nativeElement.querySelector('i.pi-whatsapp')).not.toBeNull();
  });

  it('el nombre explícito tiene prioridad sobre la clase de PrimeIcons', () => {
    expect(resolverIconoVet('gato', 'pi pi-home')).toBe('gato');
    expect(resolverIconoVet('desconocido', 'pi pi-home')).toBe('inicio');
    expect(resolverIconoVet(null, null)).toBeNull();
  });

  it('los indicadores de carga giran y respetan la preferencia de movimiento reducido', () => {
    fixture.componentRef.setInput('pi', 'pi pi-spin pi-spinner text-xs');
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('svg')).not.toBeNull();
    expect(host.classList).toContain('animate-spin');
    expect(host.classList).toContain('motion-reduce:animate-none');
    expect(host.classList).toContain('text-xs');
  });

  it('elige el icono según la especie', () => {
    expect(iconoEspecie('PERRO')).toBe('perro');
    expect(iconoEspecie('Canino')).toBe('perro');
    expect(iconoEspecie('Gato')).toBe('gato');
    expect(iconoEspecie('Ave')).toBe('huella');
    expect(iconoEspecie(undefined)).toBe('huella');
  });

  it('todos los iconos definidos tienen trazos', () => {
    for (const trazos of Object.values(VET_ICONOS)) {
      expect(trazos.length).toBeGreaterThan(10);
    }
  });
});
