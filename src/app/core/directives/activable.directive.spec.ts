import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivableDirective } from './activable.directive';

@Component({
  standalone: true,
  imports: [ActivableDirective],
  template: `
    <div id="zona" [appActivable]="habilitada()" (click)="clics = clics + 1">
      Elegir archivo
      <button id="interno" type="button">Quitar</button>
    </div>
    <div id="otra" appActivable activableRol="link" (click)="clics = clics + 1"></div>
  `
})
class ProbadorComponent {
  habilitada = signal(true);
  clics = 0;
}

describe('ActivableDirective', () => {
  let fixture: ComponentFixture<ProbadorComponent>;
  let zona: HTMLElement;

  const pulsar = (elemento: HTMLElement, key: string) => {
    const evento = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    elemento.dispatchEvent(evento);
    return evento;
  };

  beforeEach(() => {
    fixture = TestBed.createComponent(ProbadorComponent);
    fixture.detectChanges();
    zona = fixture.nativeElement.querySelector('#zona');
  });

  it('se puede enfocar y se anuncia como botón', () => {
    expect(zona.getAttribute('tabindex')).toBe('0');
    expect(zona.getAttribute('role')).toBe('button');
  });

  it('permite otro rol', () => {
    expect(fixture.nativeElement.querySelector('#otra').getAttribute('role')).toBe('link');
  });

  it('Enter y Espacio activan el clic sin desplazar la página', () => {
    const espacio = pulsar(zona, ' ');
    pulsar(zona, 'Enter');

    expect(fixture.componentInstance.clics).toBe(2);
    expect(espacio.defaultPrevented).toBeTrue();
  });

  it('otras teclas no hacen nada', () => {
    pulsar(zona, 'a');
    pulsar(zona, 'Tab');

    expect(fixture.componentInstance.clics).toBe(0);
  });

  it('una tecla pulsada en un control interno no activa la zona', () => {
    pulsar(zona.querySelector('#interno') as HTMLElement, 'Enter');

    expect(fixture.componentInstance.clics).toBe(0);
  });

  it('deshabilitada no se enfoca ni se anuncia ni responde', () => {
    fixture.componentInstance.habilitada.set(false);
    fixture.detectChanges();

    expect(zona.hasAttribute('tabindex')).toBeFalse();
    expect(zona.hasAttribute('role')).toBeFalse();
    pulsar(zona, 'Enter');
    expect(fixture.componentInstance.clics).toBe(0);
  });
});
