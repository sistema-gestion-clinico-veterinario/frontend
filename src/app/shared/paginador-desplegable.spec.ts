import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PaginatorModule } from 'primeng/paginator';
import { PrimeNG } from 'primeng/config';
import { AUTHENTICATED_PRIMENG_CONFIG } from '../authenticated.routes';

@Component({
  standalone: true,
  imports: [PaginatorModule],
  template: `
    <div id="marco" [style.top.px]="arriba" style="position: fixed; left: 8px; width: 420px; z-index: 1">
    <div id="tarjeta" class="overflow-hidden" style="border: 1px solid #e2e8f0">
      @if (enBody) {
        <p-paginator appendTo="body" [rows]="10" [totalRecords]="100" [rowsPerPageOptions]="[10, 20, 50, 100]"></p-paginator>
      } @else {
        <p-paginator [rows]="10" [totalRecords]="100" [rowsPerPageOptions]="[10, 20, 50, 100]"></p-paginator>
      }
    </div>
    </div>`
})
class TarjetaConPaginadorComponent {
  enBody = true;
  arriba = 8;
}

describe('Opciones «Mostrar N por página» dentro de una tarjeta con overflow-hidden', () => {
  let fixture: ComponentFixture<TarjetaConPaginadorComponent>;

  const abrir = async () => {
    const control = fixture.nativeElement.querySelector('.p-paginator-rpp-dropdown .p-select-label') as HTMLElement;
    control.click();
    fixture.detectChanges();
    await new Promise(resolve => setTimeout(resolve, 400));
    fixture.detectChanges();
    return document.querySelector('.p-select-overlay') as HTMLElement | null;
  };

  const montar = (enBody: boolean, arriba = 8) => {
    fixture = TestBed.createComponent(TarjetaConPaginadorComponent);
    fixture.componentInstance.enBody = enBody;
    fixture.componentInstance.arriba = arriba;
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [TarjetaConPaginadorComponent] }).compileComponents();
    TestBed.inject(PrimeNG).setConfig(AUTHENTICATED_PRIMENG_CONFIG);
  });

  afterEach(() => {
    document.querySelectorAll('.p-select-overlay').forEach(el => el.remove());
    fixture.nativeElement.remove();
  });

  it('sin appendTo el panel queda dentro de la tarjeta y se recorta', async () => {
    montar(false);

    const panel = await abrir();

    expect(panel).not.toBeNull();
    expect(fixture.nativeElement.querySelector('#tarjeta')!.contains(panel)).toBeTrue();
  });

  it('con appendTo="body" el panel sale de la tarjeta y se ve completo, con las cuatro opciones', async () => {
    montar(true);

    const panel = await abrir();

    expect(panel).not.toBeNull();
    expect(fixture.nativeElement.querySelector('#tarjeta')!.contains(panel)).toBeFalse();
    expect(panel!.closest('.p-overlay')!.parentElement).toBe(document.body);
    expect(panel!.querySelectorAll('.p-select-option').length).toBe(4);
    const caja = panel!.getBoundingClientRect();
    expect(caja.width).toBeGreaterThan(0);
    expect(caja.height).toBeGreaterThan(100);
  });

  it('con espacio debajo, el panel se abre hacia abajo, pegado al control', async () => {
    montar(true);

    const panel = await abrir();
    const control = fixture.nativeElement.querySelector('.p-paginator-rpp-dropdown') as HTMLElement;

    expect(panel!.getBoundingClientRect().top).toBeGreaterThanOrEqual(control.getBoundingClientRect().bottom - 2);
  });
});
