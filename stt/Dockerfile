# Optional speech recognition on your own server: KB-Whisper (KBLab) with faster-whisper, CPU only.
FROM python:3.15-slim
WORKDIR /app
COPY stt/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

# onnxruntime (used by faster-whisper) reports usage to Microsoft by default; the sound and its use stay here.
ENV ORT_DISABLE_TELEMETRY=1

ARG WHISPER_MODEL=base
COPY stt/download.py ./
RUN python download.py ${WHISPER_MODEL}
COPY stt/stt.py ./
ENV WHISPER_MODEL=${WHISPER_MODEL} HF_HUB_OFFLINE=1 PYTHONUNBUFFERED=1
EXPOSE 8000
USER nobody
CMD ["python", "stt.py"]
