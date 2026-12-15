import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PaginatorModule } from 'primeng/paginator';
import { PrimeNG } from 'primeng/config';
import { AUTHENTICATED_PRIMENG_CONFIG } from '../authenticated.routes';

@Component({
  standalone: true,
  imports: [PaginatorModule],
  template: `<p-paginator [rows]="10" [totalRecords]="100" [rowsPerPageOptions]="[10, 20, 50]"></p-paginator>`
})
class PaginadorHostComponent {}

describe('Selector «Mostrar N por página» del paginador', () => {
  let fixture: ComponentFixture<PaginadorHostComponent>;
  let selector: HTMLElement;
  let etiqueta: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [PaginadorHostComponent] }).compileComponents();
    TestBed.inject(PrimeNG).setConfig(AUTHENTICATED_PRIMENG_CONFIG);
    fixture = TestBed.createComponent(PaginadorHostComponent);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    selector = fixture.nativeElement.querySelector('.p-paginator-rpp-dropdown') as HTMLElement;
    etiqueta = selector.querySelector('.p-select-label') as HTMLElement;
  });

  afterEach(() => fixture.nativeElement.remove());

  it('existe el selector y su etiqueta interior', () => {
    expect(selector).not.toBeNull();
    expect(etiqueta).not.toBeNull();
  });

  it('con el foco del teclado dibuja un solo marco, el del control, sin un segundo anillo sobre el número', () => {
    etiqueta.focus();
    fixture.detectChanges();

    expect(selector.classList).toContain('p-focus');
    expect(getComputedStyle(selector).outlineStyle).toBe('solid');
    expect(getComputedStyle(selector).outlineWidth).toBe('2px');
    expect(getComputedStyle(etiqueta).outlineStyle).toBe('none');
  });

  it('sin foco no dibuja ningún anillo', () => {
    expect(getComputedStyle(selector).outlineStyle).toBe('none');
    expect(getComputedStyle(etiqueta).outlineStyle).toBe('none');
  });

  it('al abrir las opciones con el teclado el anillo sigue siendo uno solo', () => {
    etiqueta.focus();
    etiqueta.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    fixture.detectChanges();

    expect(getComputedStyle(etiqueta).outlineStyle).toBe('none');
  });
});
