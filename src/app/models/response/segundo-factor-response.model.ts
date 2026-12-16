export interface InicioSegundoFactor {
  secreto: string;
  uri: string;
}

export interface ActivacionSegundoFactor {
  codigosRecuperacion: string[];
}
