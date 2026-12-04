ARG AXIOS_PYTHON_RUNTIME=patched-debian
FROM python:3.12-slim AS dependencies
COPY requirements.txt requirements-rtc.txt /tmp/
RUN python -m venv /opt/venv \
    && /opt/venv/bin/pip install --no-cache-dir -r /tmp/requirements-rtc.txt

FROM python:3.12-slim AS patched-debian
RUN apt-get update \
    && apt-get upgrade -y --no-install-recommends \
    && rm -rf /var/lib/apt/lists/*

FROM ${AXIOS_PYTHON_RUNTIME}
ENV PYTHONPATH=/opt/axios-deps PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
WORKDIR /opt/axios-voice
COPY --from=dependencies /opt/venv/lib/python3.12/site-packages /opt/axios-deps
COPY app/ app/
USER 10001
CMD ["python", "-m", "app.agent", "start"]
