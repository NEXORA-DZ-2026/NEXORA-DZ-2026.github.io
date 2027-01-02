FROM nvidia/cuda:12.4.1-cudnn-runtime-ubuntu22.04

ENV DEBIAN_FRONTEND=noninteractive \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    HF_HOME=/models/huggingface \
    NEXORA_VIDEO_TMP=/tmp/nexora-video

RUN apt-get update && apt-get install -y --no-install-recommends \
    python3.10 python3.10-venv python3-pip ffmpeg fonts-dejavu-core ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt /app/requirements.txt
RUN python3.10 -m pip install --upgrade pip && \
    python3.10 -m pip install torch==2.5.1 --index-url https://download.pytorch.org/whl/cu124 && \
    python3.10 -m pip install -r /app/requirements.txt

COPY worker.py /app/worker.py
CMD ["python3.10", "/app/worker.py"]
