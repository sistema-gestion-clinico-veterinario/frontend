import { ConfirmationService } from 'primeng/api';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { RosterComponent } from './roster.component';
import { AhorroEnergiaService } from '../../../../core/services/ahorro-energia.service';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { RouterTestingModule } from '@angular/router/testing';

describe('RosterComponent', () => {
  let component: RosterComponent;
  let fixture: ComponentFixture<RosterComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RosterComponent, HttpClientTestingModule, RouterTestingModule],
      providers: [ConfirmationService]
    })
    .compileComponents();

    fixture = TestBed.createComponent(RosterComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});

describe('RosterComponent - temporizador de la hora actual', () => {
  const DIEZ_MINUTOS = 10 * 60 * 1000;
  let visibilidad: jasmine.Spy;

  beforeEach(async () => {
    visibilidad = spyOnProperty(document, 'visibilityState', 'get').and.returnValue('visible');
    await TestBed.configureTestingModule({
      imports: [RosterComponent, HttpClientTestingModule, RouterTestingModule],
      providers: [ConfirmationService]
    }).compileComponents();
  });

  afterEach(() => {
    localStorage.removeItem('softvet_ahorro_preferencia');
    document.documentElement.classList.remove('modo-ahorro');
  });

  function crear() {
    const fixture = TestBed.createComponent(RosterComponent);
    fixture.detectChanges();
    fixture.componentInstance.viewMode.set('day');
    const actualizaciones = spyOn(fixture.componentInstance as any, 'updateTimeOffset');
    return { fixture, actualizaciones };
  }

  it('en 10 minutos simulados actualiza 10 veces en modo normal', fakeAsync(() => {
    const { fixture, actualizaciones } = crear();

    tick(DIEZ_MINUTOS);

    expect(actualizaciones).toHaveBeenCalledTimes(10);
    fixture.destroy();
  }));

  it('en 10 minutos simulados actualiza 3 veces con el modo ahorro activo', fakeAsync(() => {
    TestBed.inject(AhorroEnergiaService).setPreferencia('siempre');
    const { fixture, actualizaciones } = crear();

    tick(DIEZ_MINUTOS);

    expect(actualizaciones).toHaveBeenCalledTimes(3);
    fixture.destroy();
  }));

  it('con la pestaña oculta no actualiza y al volver actualiza una vez', fakeAsync(() => {
    visibilidad.and.returnValue('hidden');
    const { fixture, actualizaciones } = crear();

    tick(DIEZ_MINUTOS);
    expect(actualizaciones).not.toHaveBeenCalled();

    visibilidad.and.returnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(actualizaciones).toHaveBeenCalledTimes(1);
    fixture.destroy();
  }));

  it('solo actualiza la línea de la hora en la vista de día', fakeAsync(() => {
    const { fixture, actualizaciones } = crear();
    fixture.componentInstance.viewMode.set('week');

    tick(DIEZ_MINUTOS);

    expect(actualizaciones).not.toHaveBeenCalled();
    fixture.destroy();
  }));

  it('al destruir el componente deja de actualizar y no queda ningún temporizador', fakeAsync(() => {
    const { fixture, actualizaciones } = crear();
    tick(120000);
    expect(actualizaciones).toHaveBeenCalledTimes(2);

    fixture.destroy();
    tick(DIEZ_MINUTOS);

    expect(actualizaciones).toHaveBeenCalledTimes(2);
  }));
});
