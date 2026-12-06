import { TestBed } from '@angular/core/testing';
import { ConfirmationService } from 'primeng/api';
import { ConfirmDialogComponent } from './confirm-dialog.component';

describe('ConfirmDialogComponent', () => {
  let servicio: ConfirmationService;

  function crear() {
    const fixture = TestBed.createComponent(ConfirmDialogComponent);
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [ConfirmDialogComponent], providers: [ConfirmationService] });
    servicio = TestBed.inject(ConfirmationService);
  });

  it('muestra el mensaje y ejecuta accept al confirmar', () => {
    const fixture = crear();
    const accept = jasmine.createSpy('accept');
    servicio.confirm({ header: 'Eliminar turno', message: '¿Eliminar?', accept });
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('Eliminar turno');
    expect(el.textContent).toContain('¿Eliminar?');
    const botones = el.querySelectorAll('button');
    (botones[1] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(accept).toHaveBeenCalledTimes(1);
    expect(el.querySelector('[role="alertdialog"]')).toBeNull();
  });

  it('ejecuta reject al cancelar y al pulsar Escape', () => {
    const fixture = crear();
    const reject = jasmine.createSpy('reject');
    servicio.confirm({ message: '¿Seguro?', reject });
    fixture.detectChanges();
    (fixture.nativeElement.querySelectorAll('button')[0] as HTMLButtonElement).click();
    expect(reject).toHaveBeenCalledTimes(1);

    servicio.confirm({ message: '¿Seguro?', reject });
    fixture.detectChanges();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(reject).toHaveBeenCalledTimes(2);
    expect(fixture.componentInstance.actual()).toBeNull();
  });
});
