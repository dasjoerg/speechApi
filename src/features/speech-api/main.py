import os
import io
import json
import uuid
import numpy as np
import soundfile as sf
import librosa
import torch
import torchaudio as ta
from scipy.signal import lfilter
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, FileResponse
from pydantic import BaseModel
from sqlalchemy import create_engine, Column, Integer, String, Text
from sqlalchemy.orm import declarative_base, sessionmaker

# --- 1. Datenbank-Setup (SQLite) ---
os.makedirs("storage", exist_ok=True)
engine = create_engine("sqlite:///./speech_data.db", connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(bind=engine)
Base = declarative_base()

class SpeechSample(Base):
    __tablename__ = "speech_samples"
    id = Column(Integer, primary_key=True, index=True)
    audio_path = Column(String, unique=True)
    transcript = Column(Text, nullable=True)
    analysis_json = Column(Text, nullable=True)

Base.metadata.create_all(bind=engine)

# --- 2. FastAPI & CORS ---
app = FastAPI(title="Modern Speech Analysis, Synthesis & Chatterbox TTS API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# KI-Modelle werden erst beim ersten Aufruf (Lazy Loading) geladen
_whisper_model = None
_chatterbox_model = None

def get_whisper():
    global _whisper_model
    if _whisper_model is None:
        from faster_whisper import WhisperModel
        _whisper_model = WhisperModel("small", device="cpu", compute_type="int8")
    return _whisper_model

def get_chatterbox():
    global _chatterbox_model
    if _chatterbox_model is None:
        import perth
        # Fix für Python 3.12: Watermarker-Dummy setzen, falls perth None liefert
        if getattr(perth, "PerthImplicitWatermarker", None) is None:
            class DummyWatermarker:
                def apply_watermark(self, wav, sample_rate=None, **kwargs):
                    return wav
            perth.PerthImplicitWatermarker = DummyWatermarker

        from chatterbox.mtl_tts import ChatterboxMultilingualTTS
        device = "cuda" if torch.cuda.is_available() else "cpu"
        _chatterbox_model = ChatterboxMultilingualTTS.from_pretrained(device=device)
    return _chatterbox_model


# --- ENDPOINT 1: Schnelle Audio-Analyse (LPC, YIN-Pitch, Voiced/Unvoiced) ---
@app.post("/analyze")
def analyze_audio(file: UploadFile = File(...), lpc_order: int = Form(16)):
    file_id = f"{uuid.uuid4()}.wav"
    file_path = os.path.join("storage", file_id)
    
    audio_bytes = file.file.read()
    y, sr = librosa.load(io.BytesIO(audio_bytes), sr=16000, duration=30.0)
    sf.write(file_path, y, sr)

    # Pre-Emphasis & Framing
    y_filt = librosa.effects.preemphasis(y)
    frame_len = int(0.025 * sr)
    hop_len = int(0.010 * sr)
    frames = librosa.util.frame(y_filt, frame_length=frame_len, hop_length=hop_len)
    windowed = frames * np.hamming(frame_len)[:, None]

    # LPC-Koeffizienten
    lpc_coeffs = librosa.lpc(windowed, order=lpc_order, axis=0).T

    # Pitch via YIN
    f0 = librosa.yin(y, fmin=65.0, fmax=600.0, sr=sr, frame_length=frame_len * 2, hop_length=hop_len)

    # Energie & Zero Crossing Rate
    rms = librosa.feature.rms(y=y, frame_length=frame_len, hop_length=hop_len)[0]
    zcr = librosa.feature.zero_crossing_rate(y=y, frame_length=frame_len, hop_length=hop_len)[0]

    min_len = min(len(lpc_coeffs), len(f0), len(rms), len(zcr))
    lpc_coeffs = lpc_coeffs[:min_len]
    f0 = f0[:min_len]
    rms = rms[:min_len]
    zcr = zcr[:min_len]

    voiced = []
    clean_pitch = []
    energy_threshold = np.max(rms) * 0.05 if np.max(rms) > 0 else 0.001

    for freq, energy, z in zip(f0, rms, zcr):
        if energy > energy_threshold and z < 0.25 and 65.0 <= freq <= 550.0:
            voiced.append(2) # Grün: Voiced
            clean_pitch.append(round(float(freq), 2))
        else:
            voiced.append(1) # Blau: Unvoiced
            clean_pitch.append(0.0)

    result = {
        "sampleRate": sr,
        "hopLength": hop_len,
        "lpc": lpc_coeffs.tolist(),
        "pitch": clean_pitch,
        "voiced": voiced,
        "gain": rms.tolist()
    }

    db = SessionLocal()
    sample = SpeechSample(audio_path=file_path, analysis_json=json.dumps(result))
    db.add(sample)
    db.commit()
    db.refresh(sample)
    db.close()

    return {"sample_id": sample.id, "analysis": result}

# --- ENDPOINT 2: LPC-Resynthese (Source-Filter-Synthesizer) ---
class SynthesizeRequest(BaseModel):
    sampleRate: int = 16000
    hopLength: int = 160
    lpc: list[list[float]]
    pitch: list[float]
    voiced: list[int]
    gain: list[float]

@app.post("/synthesize")
def synthesize_audio(req: SynthesizeRequest):
    sr = req.sampleRate
    hop = req.hopLength
    output_signal = np.zeros(len(req.lpc) * hop)
    
    phase = 0.0
    for i, (a, f0, v_state, g) in enumerate(zip(req.lpc, req.pitch, req.voiced, req.gain)):
        if v_state == 2 and f0 > 0:
            t = np.arange(hop) / sr
            excitation = np.sin(2 * np.pi * f0 * t + phase)
            phase += 2 * np.pi * f0 * (hop / sr)
            excitation = np.where(excitation > 0.9, 1.0, 0.0)
        else:
            excitation = np.random.normal(0, 0.3, hop)

        frame_audio = lfilter([1.0], a, excitation) * g
        start = i * hop
        output_signal[start : start + hop] = frame_audio

    if np.max(np.abs(output_signal)) > 0:
        output_signal = output_signal / np.max(np.abs(output_signal)) * 0.9

    buf = io.BytesIO()
    sf.write(buf, output_signal, sr, format="WAV")
    buf.seek(0)
    return StreamingResponse(buf, media_type="audio/wav")

# --- ENDPOINT 3: Spracherkennung (Whisper ohne PyAV-Fehler) ---
@app.post("/transcribe")
def transcribe_audio(sample_id: int = Form(...)):
    db = SessionLocal()
    sample = db.query(SpeechSample).filter(SpeechSample.id == sample_id).first()
    if not sample:
        db.close()
        raise HTTPException(status_code=404, detail="Audio-Sample nicht gefunden")

    model = get_whisper()
    audio_array, _ = librosa.load(sample.audio_path, sr=16000)
    segments, info = model.transcribe(audio_array, language="de", word_timestamps=True)
    
    words = []
    full_text = []
    for seg in segments:
        full_text.append(seg.text.strip())
        if seg.words:
            for w in seg.words:
                words.append({"word": w.word.strip(), "start": w.start, "end": w.end})

    transcript_text = " ".join(full_text)
    sample.transcript = transcript_text
    db.commit()
    db.close()

    return {"sample_id": sample_id, "transcript": transcript_text, "words": words}

# --- ENDPOINT 4: Zero-Shot Voice Cloning mit Chatterbox Multilingual ---
class TTSRequest(BaseModel):
    text: str
    reference_sample_id: int
    language: str = "de"
    exaggeration: float = 0.5
    cfg_weight: float = 0.5
    temperature: float = 0.8

# --- ENDPOINT 4: Zero-Shot Voice Cloning mit Chatterbox Multilingual ---
class TTSRequest(BaseModel):
    text: str
    reference_sample_id: int
    language: str = "de"
    exaggeration: float = 0.5
    cfg_weight: float = 0.5
    temperature: float = 0.8

@app.post("/tts")
def text_to_speech(req: TTSRequest):
    if not req.text.strip():
        raise HTTPException(status_code=400, detail="Text darf nicht leer sein")

    db = SessionLocal()
    sample = db.query(SpeechSample).filter(SpeechSample.id == req.reference_sample_id).first()
    db.close()

    if not sample or not os.path.exists(sample.audio_path):
        raise HTTPException(status_code=404, detail="Referenz-Aufnahme nicht gefunden")

    model = get_chatterbox()

    with torch.inference_mode():
        wav = model.generate(
            req.text,
            language_id=req.language,
            audio_prompt_path=sample.audio_path,
            exaggeration=req.exaggeration,
            cfg_weight=req.cfg_weight,
            temperature=req.temperature
        )

    buf = io.BytesIO()
    ta.save(buf, wav.cpu(), model.sr, format="wav")
    buf.seek(0)
    return StreamingResponse(buf, media_type="audio/wav")


# --- ENDPOINT 5-7: Datenbank-Verwaltung (Liste, Audio, Löschen) ---
@app.get("/samples")
def list_samples():
    db = SessionLocal()
    samples = db.query(SpeechSample).order_by(SpeechSample.id.desc()).all()
    
    result = []
    for s in samples:
        analysis = json.loads(s.analysis_json) if s.analysis_json else None
        duration_sec = 0.0
        if analysis and "pitch" in analysis:
            duration_sec = round((len(analysis["pitch"]) * analysis["hopLength"]) / analysis["sampleRate"], 2)

        result.append({
            "id": s.id,
            "transcript": s.transcript or "Noch nicht transkribiert",
            "duration": duration_sec,
            "analysis": analysis
        })
    db.close()
    return result

@app.get("/samples/{sample_id}/audio")
def get_sample_audio(sample_id: int):
    db = SessionLocal()
    sample = db.query(SpeechSample).filter(SpeechSample.id == sample_id).first()
    db.close()

    if not sample or not os.path.exists(sample.audio_path):
        raise HTTPException(status_code=404, detail="Audiodatei nicht gefunden")

    return FileResponse(sample.audio_path, media_type="audio/wav")

@app.delete("/samples/{sample_id}")
def delete_sample(sample_id: int):
    db = SessionLocal()
    sample = db.query(SpeechSample).filter(SpeechSample.id == sample_id).first()
    if not sample:
        db.close()
        raise HTTPException(status_code=404, detail="Eintrag nicht gefunden")

    if os.path.exists(sample.audio_path):
        os.remove(sample.audio_path)

    db.delete(sample)
    db.commit()
    db.close()
    return {"status": "deleted", "id": sample_id}
