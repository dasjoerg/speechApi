import React, { useEffect, useRef, useState } from 'react';
import {
  speechApi,
  type AnalysisData,
  type SpeechSampleItem,
  type TranscribeResponse,
} from './speechApi';
import { BrowserWavRecorder } from './wavRecorder';

export const SpeechStudio: React.FC = () => {
  const [isRecording, setIsRecording] = useState(false);
  const [loading, setLoading] = useState<string | null>(null);
  const [sampleId, setSampleId] = useState<number | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisData | null>(null);
  const [originalAudioUrl, setOriginalAudioUrl] = useState<string | null>(null);
  const [synthAudioUrl, setSynthAudioUrl] = useState<string | null>(null);
  const [transcriptData, setTranscriptData] = useState<TranscribeResponse | null>(null);
  const [ttsText, setTtsText] = useState('Hallo, das ist meine eigene synthetisierte Stimme.');
  const [ttsAudioUrl, setTtsAudioUrl] = useState<string | null>(null);
  const [exaggeration, setExaggeration] = useState<number>(0.5);
  const [cfgWeight, setCfgWeight] = useState<number>(0.5);
  const [temperature, setTemperature] = useState<number>(0.8);

  const recorderRef = useRef<BrowserWavRecorder | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Zeichnet Pitch-Kurve & Voiced (grün) / Unvoiced (blau) Balken
  useEffect(() => {
    if (!analysis || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    const timelineHeight = 24;
    const chartHeight = height - timelineHeight - 10;

    ctx.clearRect(0, 0, width, height);

    // Hintergrund
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, width, height);

    const totalFrames = analysis.pitch.length;
    if (totalFrames === 0) return;

    const frameWidth = width / totalFrames;
    const maxPitch = Math.max(...analysis.pitch, 400); // mindestens 400 Hz Skala

    // 1. Grüne (voiced=2) und Blaue (unvoiced=1) Balken unter der Zeitleiste
    for (let i = 0; i < totalFrames; i++) {
      const x = i * frameWidth;
      const isVoiced = analysis.voiced[i] === 2;
      ctx.fillStyle = isVoiced ? '#22c55e' : '#3b82f6'; // Grün vs. Blau
      ctx.fillRect(x, chartHeight + 6, Math.ceil(frameWidth), timelineHeight);
    }

    // 2. Energie / Gain als dezente Fläche im Hintergrund
    const maxGain = Math.max(...analysis.gain, 0.01);
    ctx.fillStyle = 'rgba(148, 163, 184, 0.2)';
    ctx.beginPath();
    ctx.moveTo(0, chartHeight);
    for (let i = 0; i < totalFrames; i++) {
      const x = i * frameWidth;
      const y = chartHeight - (analysis.gain[i] / maxGain) * (chartHeight * 0.8);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(width, chartHeight);
    ctx.closePath();
    ctx.fill();

    // 3. Pitch-Frequenzkurve (f0)
    ctx.strokeStyle = '#facc15'; // Gelbe Pitch-Linie
    ctx.lineWidth = 2;
    ctx.beginPath();
    let penDown = false;

    for (let i = 0; i < totalFrames; i++) {
      const f0 = analysis.pitch[i];
      const x = i * frameWidth + frameWidth / 2;
      if (f0 > 0 && analysis.voiced[i] === 2) {
        const y = chartHeight - (f0 / maxPitch) * (chartHeight - 15);
        if (!penDown) {
          ctx.moveTo(x, y);
          penDown = true;
        } else {
          ctx.lineTo(x, y);
        }
      } else {
        penDown = false;
      }
    }
    ctx.stroke();
  }, [analysis]);

  const processAudioFile = async (file: File) => {
    setOriginalAudioUrl(URL.createObjectURL(file));
    setSynthAudioUrl(null);
    setTranscriptData(null);
    setLoading('Analysiere Audiosignal (LPC & Pitch)...');
    try {
      const res = await speechApi.analyze(file, 16);
      setSampleId(res.sample_id);
      setAnalysis(res.analysis);
      await loadSamples();
    } catch (err) {
      alert(err + 'Fehler bei der Analyse. Läuft der Python-Server auf Port 8000?');
    } finally {
      setLoading(null);
    }
  };

  const toggleRecording = async () => {
    if (!isRecording) {
      recorderRef.current = new BrowserWavRecorder();
      await recorderRef.current.start();
      setIsRecording(true);
    } else {
      setIsRecording(false);
      if (recorderRef.current) {
        const wavFile = await recorderRef.current.stop();
        await processAudioFile(wavFile);
      }
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) await processAudioFile(file);
  };

  const handleSynthesize = async () => {
    if (!analysis) return;
    setLoading('Berechne LPC-Resynthese...');
    try {
      const url = await speechApi.synthesize(analysis);
      setSynthAudioUrl(url);
    } finally {
      setLoading(null);
    }
  };

  const handleTranscribe = async () => {
    if (!sampleId) return;
    setLoading('Erkenne Sprache (Whisper)...');
    try {
      const res = await speechApi.transcribe(sampleId);
      setTranscriptData(res);
      await loadSamples();
    } finally {
      setLoading(null);
    }
  };

  const handleTts = async () => {
    if (!sampleId || !ttsText.trim()) return;
    setLoading('Generiere Stimme (Voice Cloning)...');
    try {
      const url = await speechApi.generateTts(ttsText, sampleId, {
        exaggeration,
        cfg_weight: cfgWeight,
        temperature,
      });
      setTtsAudioUrl(url);
    } finally {
      setLoading(null);
    }
  };

  // 1. State und Ladefunktion in SpeechStudio.tsx ergänzen:
  const [samplesList, setSamplesList] = useState<SpeechSampleItem[]>([]);

  const loadSamples = async () => {
    try {
      const list = await speechApi.getSamples();
      setSamplesList(list);
    } catch (err) {
      console.error('Konnte Samples nicht laden:', err);
    }
  };

  useEffect(() => {
    loadSamples();
  }, []);

  // Hinweis: Rufe `await loadSamples();` auch am Ende von `processAudioFile` und `handleTranscribe` auf!

  const handleSelectSample = (item: SpeechSampleItem) => {
    setSampleId(item.id);
    setAnalysis(item.analysis);
    setOriginalAudioUrl(speechApi.getSampleAudioUrl(item.id));
    setSynthAudioUrl(null);
    setTranscriptData(
      item.transcript !== 'Noch nicht transkribiert'
        ? { sample_id: item.id, transcript: item.transcript, words: [] }
        : null
    );
  };

  const handleDeleteSample = async (id: number) => {
    await speechApi.deleteSample(id);
    if (sampleId === id) {
      setSampleId(null);
      setAnalysis(null);
    }
    await loadSamples();
  };

  return (
    <div style={{ maxWidth: 800, margin: '0 auto', padding: 16, fontFamily: 'sans-serif' }}>
      <h2>Speech Studio (LPC, Synthese, STT & TTS)</h2>

      {/* Aufnahme & Upload */}
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
        <button
          onClick={toggleRecording}
          style={{
            padding: '10px 18px',
            backgroundColor: isRecording ? '#ef4444' : '#2563eb',
            color: '#fff',
            border: 'none',
            borderRadius: 8,
            cursor: 'pointer',
            fontWeight: 'bold',
          }}
        >
          {isRecording ? '⏹ Aufnahme stoppen' : '🎙 Mikrofon starten'}
        </button>

        <label style={{ padding: '10px 18px', background: '#e2e8f0', borderRadius: 8, cursor: 'pointer' }}>
          📁 Audiodatei wählen
          <input type="file" accept="audio/*" onChange={handleFileUpload} style={{ display: 'none' }} />
        </label>
      </div>

      {loading && <div style={{ padding: 10, background: '#fef3c7', borderRadius: 6, marginBottom: 12 }}>⏳ {loading}</div>}

      {/* Visualisierung: Pitch & Voiced/Unvoiced Zeitleiste */}
      {analysis && (
        <div style={{ marginBottom: 20 }}>
          <div style={{ fontSize: 13, marginBottom: 6, display: 'flex', gap: 16 }}>
            <span>🟡 Pitch (f0)</span>
            <span>🟢 Voiced (Vokal)</span>
            <span>🔵 Unvoiced (Konsonant/Rauschen)</span>
          </div>
          <canvas
            ref={canvasRef}
            width={760}
            height={220}
            style={{ width: '100%', borderRadius: 8, display: 'block' }}
          />
          {originalAudioUrl && (
            <div style={{ marginTop: 10 }}>
              <small>Originalaufnahme:</small>
              <audio controls src={originalAudioUrl} style={{ width: '100%' }} />
            </div>
          )}
        </div>
      )}

      {/* Aktionen: Resynthese & Spracherkennung */}
      {analysis && sampleId && (
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 20 }}>
          <button onClick={handleSynthesize} style={{ padding: '8px 14px', cursor: 'pointer' }}>
            🔊 LPC-Resynthese abspielen
          </button>
          <button onClick={handleTranscribe} style={{ padding: '8px 14px', cursor: 'pointer' }}>
            📝 Sprache erkennen (Whisper)
          </button>
        </div>
      )}

      {synthAudioUrl && (
        <div style={{ marginBottom: 20, padding: 12, background: '#f1f5f9', borderRadius: 8 }}>
          <strong>Resynthetisiertes LPC-Signal:</strong>
          <audio controls src={synthAudioUrl} style={{ width: '100%', marginTop: 6 }} />
        </div>
      )}

      {transcriptData && (
        <div style={{ marginBottom: 20, padding: 12, background: '#f0fdf4', borderRadius: 8 }}>
          <strong>Erkannter Text:</strong>
          <p style={{ fontSize: 16, margin: '6px 0' }}>„{transcriptData.transcript}“</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {transcriptData.words.map((w, idx) => (
              <span key={idx} style={{ background: '#dcfce7', padding: '2px 8px', borderRadius: 4, fontSize: 12 }}>
                {w.word} ({w.start.toFixed(2)}s–{w.end.toFixed(2)}s)
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Text-to-Speech mit eigener Stimme */}
      {sampleId && (
        <div style={{ padding: 14, border: '1px solid #cbd5e1', borderRadius: 8 }}>
          <strong>🗣️ Text-to-Speech (mit aktueller Aufnahme als Stimm-Referenz)</strong>
          <textarea
            rows={2}
            value={ttsText}
            onChange={(e) => setTtsText(e.target.value)}
            style={{ width: '100%', marginTop: 8, padding: 8, borderRadius: 6 }}
          />

          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginTop: 10, fontSize: 13 }}>
            <label style={{ flex: 1, minWidth: 160 }}>
              🎭 Ausdruck (Exaggeration): <strong>{exaggeration}</strong>
              <input
                type="range" min="0.25" max="1.5" step="0.05"
                value={exaggeration}
                onChange={(e) => setExaggeration(parseFloat(e.target.value))}
                style={{ width: '100%' }}
              />
            </label>

            <label style={{ flex: 1, minWidth: 160 }}>
              ⏱️ Tempo / Rhythmus (CFG): <strong>{cfgWeight}</strong>
              <input
                type="range" min="0.2" max="1.0" step="0.05"
                value={cfgWeight}
                onChange={(e) => setCfgWeight(parseFloat(e.target.value))}
                style={{ width: '100%' }}
              />
            </label>

            <label style={{ flex: 1, minWidth: 160 }}>
              🎲 Lebendigkeit (Temp): <strong>{temperature}</strong>
              <input
                type="range" min="0.4" max="1.2" step="0.05"
                value={temperature}
                onChange={(e) => setTemperature(parseFloat(e.target.value))}
                style={{ width: '100%' }}
              />
            </label>
          </div>

          <button onClick={handleTts} style={{ marginTop: 8, padding: '8px 16px', cursor: 'pointer' }}>
            Stimme generieren
          </button>
          {ttsAudioUrl && <audio controls src={ttsAudioUrl} style={{ width: '100%', marginTop: 10 }} />}
        </div>
      )}


      {/* Gespeicherte Aufnahmen aus SQLite */}
      <div style={{ marginTop: 28 }}>
        <h3>📚 Gespeicherte Sprachdaten ({samplesList.length})</h3>
        {samplesList.length === 0 ? (
          <p style={{ color: '#64748b', fontSize: 14 }}>Noch keine Aufnahmen in der Datenbank vorhanden.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {samplesList.map((item) => {
              const isSelected = item.id === sampleId;
              return (
                <div
                  key={item.id}
                  style={{
                    padding: 12,
                    borderRadius: 8,
                    border: isSelected ? '2px solid #2563eb' : '1px solid #cbd5e1',
                    background: isSelected ? '#eff6ff' : '#ffffff',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 12,
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ flex: 1, minWidth: 200 }}>
                    <div style={{ fontSize: 12, color: '#64748b' }}>
                      <strong>ID #{item.id}</strong> • Dauer: {item.duration}s
                      {isSelected && <span style={{ color: '#2563eb', marginLeft: 8 }}>✓ Aktive TTS-Referenz</span>}
                    </div>
                    <div style={{ fontSize: 15, marginTop: 4, fontWeight: 500 }}>„{item.transcript}“</div>
                  </div>

                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <button
                      onClick={() => handleSelectSample(item)}
                      style={{ padding: '6px 12px', cursor: 'pointer', borderRadius: 6 }}
                    >
                      📊 Laden & als TTS nutzen
                    </button>
                    <button
                      onClick={() => handleDeleteSample(item.id)}
                      style={{ padding: '6px 10px', cursor: 'pointer', borderRadius: 6, color: '#dc2626' }}
                      title="Eintrag löschen"
                    >
                      🗑️
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
