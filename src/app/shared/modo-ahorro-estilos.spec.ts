describe('estilos del modo ahorro', () => {
  let contenedor: HTMLElement;

  const estilo = (id: string) => getComputedStyle(contenedor.querySelector(`#${id}`) as HTMLElement);

  beforeEach(() => {
    contenedor = document.createElement('div');
    contenedor.innerHTML = `
      <div id="transicion" class="transition-colors duration-150"></div>
      <div id="pulso" class="animate-pulse"></div>
      <div id="giro" class="animate-spin"></div>`;
    document.body.appendChild(contenedor);
  });

  afterEach(() => {
    contenedor.remove();
    document.documentElement.classList.remove('modo-ahorro');
  });

  it('sin la clase conserva las transiciones y las animaciones', () => {
    expect(estilo('transicion').transitionDuration).toBe('0.15s');
    expect(estilo('pulso').animationDuration).toBe('2s');
    expect(estilo('giro').animationDuration).toBe('1s');
  });

  it('con la clase detiene las transiciones y los pulsos decorativos', () => {
    document.documentElement.classList.add('modo-ahorro');

    expect(estilo('transicion').transitionDuration).toBe('0s');
    expect(estilo('pulso').animationDuration).toBe('0s');
  });

  it('con la clase conserva el giro de los indicadores de carga', () => {
    document.documentElement.classList.add('modo-ahorro');

    expect(estilo('giro').animationName).toBe('spin');
    expect(estilo('giro').animationDuration).toBe('1s');
  });
});
