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
  original_data_url: string;
  heatmap_data_url: string;
  highlighted_area_percent: number;
  method: 'Grad-CAM';
}

export interface RadiografiaAnalizada {
  filename: string;
  model: string;
  inference_ms: number;
  predictions: Record<string, PrediccionRadiografica>;
  diagnoses: string[];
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
  errors: { filename: string; message: string }[];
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
