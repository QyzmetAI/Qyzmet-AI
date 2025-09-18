# syntax=docker/dockerfile:1.6
FROM nvidia/cuda:12.4.1-cudnn-runtime-ubuntu22.04

SHELL ["/bin/bash","-o","pipefail","-c"]

ENV DEBIAN_FRONTEND=noninteractive \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    VENV_PATH=/opt/venv \
    NVIDIA_VISIBLE_DEVICES=all \
    NVIDIA_DRIVER_CAPABILITIES=compute,utility \
    APP_MODULE=app.main:app \
    UVICORN_WORKERS=1 \
    PORT=8000

RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 python3-venv python3-pip python3-dev build-essential git curl ca-certificates tini \
    && rm -rf /var/lib/apt/lists/* \
    && python3 -m venv ${VENV_PATH} \
    && ${VENV_PATH}/bin/pip install --upgrade pip setuptools wheel

WORKDIR /app

COPY . /app

RUN if [ -f requirements.txt ]; then ${VENV_PATH}/bin/pip install -r requirements.txt; fi \
    && if [ -f pyproject.toml ]; then ${VENV_PATH}/bin/pip install .; fi

ENV PATH="${VENV_PATH}/bin:${PATH}"

EXPOSE 8000

ENTRYPOINT ["/usr/bin/tini","--"]

CMD ["bash","-lc","uvicorn ${APP_MODULE:-app.main:app} --host 0.0.0.0 --port ${PORT:-8000} --workers ${UVICORN_WORKERS:-1}"]
