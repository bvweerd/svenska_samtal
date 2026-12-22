# Optional speech recognition on your own server: KB-Whisper (KBLab) with faster-whisper, CPU only.
FROM python:3.11-slim
RUN pip install --no-cache-dir faster-whisper==1.2.1 "av<16" huggingface_hub
WORKDIR /app
ARG WHISPER_MODEL=base
COPY stt/download.py ./
RUN python download.py ${WHISPER_MODEL}
COPY stt/stt.py ./
ENV WHISPER_MODEL=${WHISPER_MODEL} HF_HUB_OFFLINE=1 PYTHONUNBUFFERED=1
EXPOSE 8000
USER nobody
CMD ["python", "stt.py"]
