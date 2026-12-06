import { ComponentFixture, TestBed } from '@angular/core/testing';
import { VetIlustracionComponent } from './vet-ilustracion.component';

describe('VetIlustracionComponent', () => {
  let fixture: ComponentFixture<VetIlustracionComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [VetIlustracionComponent] });
    fixture = TestBed.createComponent(VetIlustracionComponent);
  });

  it('el perro dormido cierra los ojos y el despierto los dibuja abiertos', () => {
    fixture.componentRef.setInput('tipo', 'perro');
    fixture.componentRef.setInput('dormido', true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('svg circle').length).toBe(0);

    fixture.componentRef.setInput('dormido', false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('svg circle').length).toBe(2);
  });

  it('el gato usa su propio encuadre', () => {
    fixture.componentRef.setInput('tipo', 'gato');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('svg').getAttribute('viewBox')).toBe('114 26 72 74');
  });

  it('el estetoscopio lleva una huella en la campana', () => {
    fixture.componentRef.setInput('tipo', 'estetoscopio');
    fixture.detectChanges();
    const svg = fixture.nativeElement.querySelector('svg');
    expect(svg.getAttribute('viewBox')).toBe('0 0 110 96');
    expect(svg.querySelectorAll('g ellipse').length).toBe(1);
  });
});
