# 🎙️ Speech API

Eine leistungsstarke und einfache API für Spracherkennung (Speech-to-Text) und Sprachsynthese (Text-to-Speech). Entwickelt für schnelle Integration, geringe Latenz und hohe Genauigkeit.

## ✨ Features

* **Speech-to-Text (STT):** Transkribiert Audiodateien (MP3, WAV, OGG) zuverlässig in Text.
* **Text-to-Speech (TTS):** Wandelt Text in natürlich klingende Sprachausgaben um.
* **Mehrsprachigkeit:** Unterstützt Deutsch, Englisch und weitere Sprachen automatisch.
* **REST-Schnittstelle:** Einfache Anbindung an jedes Frontend oder Backend per JSON.

## 🛠️ Voraussetzungen

* Python 3.10 oder höher
* `pip` (Python Package Manager)
* Optional: CUDA-fähige GPU für schnellere Inferenz

## 🚀 Installation

1. **Repository klonen:**
   ```bash
   git clone https://github.com
   cd DEIN-REPO-NAME
   ```

2. **Virtuelle Umgebung erstellen und aktivieren:**
   ```bash
   python -m venv .venv
   # Unter Linux/macOS:
   source .venv/bin/activate
   # Unter Windows:
   .venv\Scripts\activate
   ```

3. **Abhängigkeiten installieren:**
   ```bash
   pip install -r requirements.txt
   ```

4. **Umgebungsvariablen einrichten (optional):**
   Erstelle eine `.env`-Datei im Hauptverzeichnis:
   ```env
   PORT=8000
   MODEL_SIZE=base
   API_KEY=dein_geheimer_schluessel
   ```

## 💻 Nutzung & Start

Starte den lokalen Server mit folgendem Befehl (Beispiel für FastAPI):

```bash
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

Die interaktive API-Dokumentation (Swagger UI) erreichst du unter `http://localhost:8000/docs`.

### Beispiel-Anfrage (cURL)

**Audio transkribieren (Speech-to-Text):**
```bash
curl -X POST "http://localhost:8000/api/v1/transcribe" \
  -H "accept: application/json" \
  -H "Content-Type: multipart/form-data" \
  -F "file=@beispiel_audio.wav"
```

**Antwort:**
```json
{
  "status": "success",
  "language": "de",
  "text": "Hallo Welt, das ist ein Test der Speech API."
}
```

## 📁 Projektstruktur

```text
├── .gitignore
├── main.py              # Einstiegspunkt und API-Routen
├── requirements.txt     # Installierte Python-Pakete
└── README.md            # Projektdokumentation
```

## 📄 Lizenz

Dieses Projekt steht unter der MIT-Lizenz.
