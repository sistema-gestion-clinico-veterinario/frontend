export function claveDePrueba(): string {
  const tomar = (alfabeto: string, cantidad: number): string => {
    const azar = crypto.getRandomValues(new Uint32Array(cantidad));
    return Array.from(azar, (valor) => alfabeto[valor % alfabeto.length]).join('');
  };
  return tomar('BCDFGHJKLMNPQRSTVWXZ', 5) + tomar('bcdfghjkmnpqrstvwxz', 5) + tomar('2346789', 3) + tomar('!#$%&*+?', 2);
}
