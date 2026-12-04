export interface PrediccionRadiografica {
  label: string;
  probability: number;
  threshold: number;
  margin: number;
  positive: boolean;
}

export interface ExplicacionRadiografica {
  class_name: string;
  class_label: string;
  probability: number;
  threshold: number;
  margin: number;
  positive: boolean;
  heatmap_data_url: string;
  highlighted_area_percent: number;
  focus: {
    x_percent: number;
    y_percent: number;
    zone: string;
  };
  narrative: string;
  method: 'Grad-CAM';
  original_data_url?: string;
}

export interface ContextoFuenteClinica {
  consulta_id?: number;
  consulta_fecha?: string;
  consulta_motivo?: string;
  archivo_id?: number;
  descripcion?: string;
}

export interface RadiografiaAnalizada {
  analysis_id: string;
  filename: string;
  model: string;
  inference_ms: number;
  predictions: Record<string, PrediccionRadiografica>;
  diagnoses: string[];
  original_data_url: string;
  explanations: ExplicacionRadiografica[];
  technical_conclusion: string;
  source_context?: ContextoFuenteClinica;
  /** Compatibilidad temporal con respuestas anteriores. */
  explanation: ExplicacionRadiografica;
  image_quality?: { parece_radiografia: boolean; issues: string[] };
  dicom_metadata?: Record<string, string>;
}

export interface ConcordanciaClaseRadiografica {
  class_name: string;
  class_label: string;
  status: 'single_projection' | 'concordant' | 'partial' | 'below_threshold';
  positive_count: number;
  evaluated_count: number;
  mean_probability: number;
  min_probability: number;
  max_probability: number;
  spread: number;
  strongest_projection_index: number;
  projections: {
    projection_index: number;
    probability: number;
    threshold: number;
    positive: boolean;
  }[];
}

export interface ConcordanciaRadiografica {
  total_radiographs: number;
  overall_status: 'single_projection' | 'concordant' | 'partial' | 'no_positive_concordance';
  classes: ConcordanciaClaseRadiografica[];
}

export interface ResultadoModeloRadiografico {
  model: string;
  radiographs: RadiografiaAnalizada[];
  summary: {
    diagnoses: string[];
    predictions: Record<string, PrediccionRadiografica>;
  };
  concordance?: ConcordanciaRadiografica;
  errors: { filename: string; message: string; source_context?: ContextoFuenteClinica }[];
}

export interface ReporteIaResumen {
  id: number;
  mascotaId: number;
  escenario?: string;
  creadoPorNombre: string;
  creadoPorEmail: string;
  rol: string;
  creadoEn: string;
}

export interface ContenidoReporteIa {
  resultadoModelo: ResultadoModeloRadiografico | null;
  texto: string;
  escenario: string;
  imageQualityIssues: string[];
}

export interface ReporteIaDetalle extends ReporteIaResumen {
  contenido: ContenidoReporteIa;
}

export type SseEvento =
  | { type: 'meta'; escenario: string; modelo: string; image_quality?: { parece_radiografia: boolean; issues: string[] } }
  | { type: 'status'; stage: 'procesando_radiografias' | 'procesando_laboratorio' | 'redactando_informe' }
  | ({ type: 'model_result' } & ResultadoModeloRadiografico)
  | { type: 'chunk';       text: string }
  | { type: 'continuando'; parte: number }
  | { type: 'error'; message?: string }
  | { type: 'done' };

export const ESCENARIO_LABEL: Record<string, string> = {
  HC_solo:                  'Historia Clínica',
  HC_Hemograma:             'HC + Hemograma',
  HC_Radiografia:           'HC + Radiografía',
  HC_Hemograma_Radiografia: 'HC + Hemograma + Radiografía',
};
