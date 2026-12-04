FROM python:3.12-slim AS dependencies
ENV OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 PYTHONDONTWRITEBYTECODE=1 HOME=/tmp
RUN apt-get update && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 libgomp1 && rm -rf /var/lib/apt/lists/*
COPY requirements.txt /opt/requirements.txt
RUN pip install --no-cache-dir -r /opt/requirements.txt
FROM dependencies
COPY engine.py /opt/engine.py
USER 65532:65532
ENTRYPOINT ["python","-I","/opt/engine.py"]
