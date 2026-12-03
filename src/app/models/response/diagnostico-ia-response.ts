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

export interface ResultadoModeloRadiografico {
  model: string;
  radiographs: RadiografiaAnalizada[];
  summary: {
    diagnoses: string[];
    predictions: Record<string, PrediccionRadiografica>;
  };
  errors: { filename: string; message: string; source_context?: ContextoFuenteClinica }[];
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
