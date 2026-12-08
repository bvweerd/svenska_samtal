"""Spraak naar tekst voor de spraakchat: KB-Whisper (KBLab, voor Zweeds getraind) via faster-whisper op de CPU.

POST /transcribe met de opname als body (webm/ogg/wav, zoals de browser hem maakt) -> {"text": "..."}.
GET /health -> {"ok": true}. Alleen bedoeld voor de spraakchat-server in hetzelfde Docker-netwerk.
De herkende tekst wordt niet gelogd, alleen de grootte en de duur.
"""
import io
import json
import os
import re
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from faster_whisper import WhisperModel

MAAT = os.environ.get("WHISPER_MODEL", "base")
THREADS = int(os.environ.get("WHISPER_THREADS", "0"))  # 0 = alle kernen
MAX_BYTES = 10_000_000

model = WhisperModel(f"/modellen/kb-whisper-{MAAT}", device="cpu", compute_type="int8", cpu_threads=THREADS)
# KB-Whisper is getraind op ondertitels en schrijft getallen en tijden vaak als cijfers ("halv sju" -> "00:00",
# "tre" -> "300"). Tokens met cijfers verbieden dwingt uitgeschreven Zweedse getallen af; op opnames van een
# Nederlandse leerling ging het aantal goed herkende getallen daarmee van 32 naar 51 van de 57.
GEEN_CIJFERS = [-1] + [i for i in range(model.hf_tokenizer.get_vocab_size())
                       if any(c.isdigit() for c in (model.hf_tokenizer.decode([i]) or ""))]
slot = threading.Lock()  # één opname tegelijk: het model gebruikt alle toegewezen kernen al


def herken(audio):
    # Taal vast op Zweeds. VAD knipt stiltes weg, zodat Whisper daar geen zinnen gaat verzinnen.
    segmenten, _ = model.transcribe(audio, language="sv", beam_size=1, condition_on_previous_text=False,
                                    vad_filter=True, suppress_tokens=GEEN_CIJFERS)
    tekst = " ".join(s.text.strip() for s in segmenten).strip()
    # Met de cijfers verboden begint de tekst soms met een los leesteken ("! Bram vaknar ..."): weghalen.
    return re.sub(r"^\W+", "", tekst)


class Handler(BaseHTTPRequestHandler):
    def antwoord(self, status, obj):
        body = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/health":
            return self.antwoord(200, {"ok": True})
        self.antwoord(404, {"error": "not found"})

    def do_POST(self):
        if self.path != "/transcribe":
            return self.antwoord(404, {"error": "not found"})
        n = int(self.headers.get("Content-Length") or 0)
        if not 0 < n <= MAX_BYTES:
            return self.antwoord(400, {"error": "Ingen eller för stor ljudfil"})
        audio = io.BytesIO(self.rfile.read(n))
        t0 = time.perf_counter()
        try:
            with slot:
                tekst = herken(audio)
        except Exception as e:  # kapotte of onbekende audio
            print("fout bij herkennen:", type(e).__name__, e, flush=True)
            return self.antwoord(400, {"error": "Kunde inte läsa ljudet"})
        print(f"herkend: {n} bytes -> {len(tekst)} tekens in {time.perf_counter() - t0:.1f} s", flush=True)
        self.antwoord(200, {"text": tekst})

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    print(f"kb-whisper-{MAAT} geladen, luistert op :8000", flush=True)
    ThreadingHTTPServer(("0.0.0.0", 8000), Handler).serve_forever()
