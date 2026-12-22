"""Speech to text for the chat: KB-Whisper (KBLab, trained for Swedish) with faster-whisper on the CPU.

POST /transcribe with the recording as body (webm/ogg/wav, as the browser makes it) -> {"text": "..."}.
GET /health -> {"ok": true}. Only meant for the chat server in the same Docker network.
The recognised text is not logged, only the size and the time.
"""
import io
import json
import os
import re
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from faster_whisper import WhisperModel

SIZE = os.environ.get("WHISPER_MODEL", "base")
THREADS = int(os.environ.get("WHISPER_THREADS", "0"))  # 0 = all cores
MAX_BYTES = 10_000_000

model = WhisperModel(f"/models/kb-whisper-{SIZE}", device="cpu", compute_type="int8", cpu_threads=THREADS)
slot = threading.Lock()  # one recording at a time: the model already uses all its cores


def recognise(audio):
    # Language fixed to Swedish. VAD cuts out silence, so that Whisper invents no sentences there.
    segments, _ = model.transcribe(audio, language="sv", beam_size=1, condition_on_previous_text=False,
                                    vad_filter=True)
    text = " ".join(s.text.strip() for s in segments).strip()
    # Sometimes the text begins with a loose punctuation mark ("! Bram vaknar ..."): remove it.
    return re.sub(r"^\W+", "", text)


class Handler(BaseHTTPRequestHandler):
    def reply(self, status, obj):
        body = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/health":
            return self.reply(200, {"ok": True})
        self.reply(404, {"error": "not found"})

    def do_POST(self):
        if self.path != "/transcribe":
            return self.reply(404, {"error": "not found"})
        n = int(self.headers.get("Content-Length") or 0)
        if not 0 < n <= MAX_BYTES:
            return self.reply(400, {"error": "Ingen eller för stor ljudfil"})
        audio = io.BytesIO(self.rfile.read(n))
        t0 = time.perf_counter()
        try:
            with slot:
                text = recognise(audio)
        except Exception as e:  # broken or unknown audio
            print("recognition failed:", type(e).__name__, e, flush=True)
            return self.reply(400, {"error": "Kunde inte läsa ljudet"})
        print(f"recognised: {n} bytes -> {len(text)} characters in {time.perf_counter() - t0:.1f} s", flush=True)
        self.reply(200, {"text": text})

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    print(f"kb-whisper-{SIZE} loaded, listening on :8000", flush=True)
    ThreadingHTTPServer(("0.0.0.0", 8000), Handler).serve_forever()
