export interface AnalysisData {
  sampleRate: number;
  hopLength: number;
  lpc: number[][];
  pitch: number[];
  voiced: number[];
  gain: number[];
}

export interface TranscribeWord {
  word: string;
  start: number;
  end: number;
}

export interface TranscribeResponse {
  sample_id: number;
  transcript: string;
  words: TranscribeWord[];
}

export interface SpeechSampleItem {
  id: number;
  transcript: string;
  duration: number;
  analysis: AnalysisData | null;
}

export interface AnalyzeResponse {
  sample_id: number;
  analysis: AnalysisData;
}

export interface TtsOptions {
  exaggeration?: number;
  cfg_weight?: number;
  temperature?: number;
  language?: string;
}

const API_BASE_URL = 'http://localhost:8000';

async function getErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const data = await response.json() as { detail?: string };
    return data.detail || fallback;
  } catch {
    return fallback;
  }
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  if (!response.ok) {
    throw new Error(await getErrorMessage(response, `HTTP-Fehler ${response.status}`));
  }
  return response.json() as Promise<T>;
}

async function fetchAudioUrl(url: string, init?: RequestInit): Promise<string> {
  const response = await fetch(url, init);
  if (!response.ok) {
    throw new Error(await getErrorMessage(response, `HTTP-Fehler ${response.status}`));
  }

  const blob = await response.blob();
  return URL.createObjectURL(blob);
}

export const speechApi = {
  async analyze(file: File, lpcOrder = 16): Promise<AnalyzeResponse> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('lpc_order', String(lpcOrder));

    return fetchJson<AnalyzeResponse>(`${API_BASE_URL}/analyze`, {
      method: 'POST',
      body: formData,
    });
  },

  async synthesize(analysis: AnalysisData): Promise<string> {
    return fetchAudioUrl(`${API_BASE_URL}/synthesize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(analysis),
    });
  },

  async transcribe(sampleId: number): Promise<TranscribeResponse> {
    const formData = new FormData();
    formData.append('sample_id', String(sampleId));

    return fetchJson<TranscribeResponse>(`${API_BASE_URL}/transcribe`, {
      method: 'POST',
      body: formData,
    });
  },

  async generateTts(
    text: string,
    referenceSampleId: number,
    options: TtsOptions = {},
  ): Promise<string> {
    return fetchAudioUrl(`${API_BASE_URL}/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text,
        reference_sample_id: referenceSampleId,
        language: options.language ?? 'de',
        exaggeration: options.exaggeration ?? 0.5,
        cfg_weight: options.cfg_weight ?? 0.5,
        temperature: options.temperature ?? 0.8,
      }),
    });
  },

  async getSamples(): Promise<SpeechSampleItem[]> {
    return fetchJson<SpeechSampleItem[]>(`${API_BASE_URL}/samples`);
  },

  getSampleAudioUrl(sampleId: number): string {
    return `${API_BASE_URL}/samples/${sampleId}/audio`;
  },

  async deleteSample(sampleId: number): Promise<void> {
    await fetchJson<{ status: string; id: number }>(
      `${API_BASE_URL}/samples/${sampleId}`,
      { method: 'DELETE' },
    );
  },
};
