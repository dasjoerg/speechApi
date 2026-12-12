🎙️ Speech API

Eine leistungsstarke und einfache API für Spracherkennung (Speech-to-Text) und Sprachsynthese (Text-to-Speech). Entwickelt für schnelle Integration, geringe Latenz und hohe Genauigkeit.

✨ Features

• Speech-to-Text (STT): Transkribiert Audiodateien (MP3, WAV, OGG) zuverlässig in Text.
• Text-to-Speech (TTS): Wandelt Text in natürlich klingende Sprachausgaben um.
• Mehrsprachigkeit: Unterstützt Deutsch, Englisch und weitere Sprachen automatisch.
• REST-Schnittstelle: Einfache Anbindung an jedes Frontend oder Backend per JSON.

🛠️ Voraussetzungen

• Python 3.10 oder höher
• pip (Python Package Manager)
• Optional: CUDA-fähige GPU für schnellere Inferenz (da große ML-Bibliotheken genutzt werden)

🚀 Installation

1. Repository klonen:bash
git clone https://github.com/[DEIN-NUTZERNAME]/[DEIN-REPO-NAME].git
cd [DEIN-REPO-NAME]
Verwende Code mit Vorsicht.
2. Virtuelle Umgebung erstellen und aktivieren:bash
python -m venv .venv
# Unter Linux/macOS:
source .venv/bin/activate
# Unter Windows:
.venv\Scripts\activate
Verwende Code mit Vorsicht.
3. Abhängigkeiten installieren:bash
pip install -r requirements.txt
Verwende Code mit Vorsicht.
4. Umgebungsvariablen einrichten (falls benötigt):
Erstelle eine .env-Datei im Hauptverzeichnis:env
PORT=8000
MODEL_SIZE=base
API_KEY=dein_geheimer_schluessel
Verwende Code mit Vorsicht.

💻 Nutzung & Start

Starte den lokalen Server mit folgendem Befehl (Beispiel für FastAPI / Uvicorn):
bash
uvicorn main:app --reload --host 0.0.0.0 --port 8000
Verwende Code mit Vorsicht.
Die interaktive API-Dokumentation (Swagger UI) erreichst du anschließend im Browser unter http://localhost:8000/docs.

Beispiel-Anfrage (cURL)

Audio transkribieren (Speech-to-Text):
bash
curl -X POST "http://localhost:8000/api/v1/transcribe" \
  -H "accept: application/json" \
  -H "Content-Type: multipart/form-data" \
  -F "file=@beispiel_audio.wav"
Verwende Code mit Vorsicht.
Antwort:
json
{
  "status": "success",
  "language": "de",
  "text": "Hallo Welt, das ist ein Test der Speech API."
}
Verwende Code mit Vorsicht.

📁 Projektstruktur

Code anzeigen
Diagramm-SVG herunterladen

📄 Lizenz

Dieses Projekt steht unter der MIT-Lizenz.