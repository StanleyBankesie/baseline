FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    BIOMETRIC_HOST=0.0.0.0 \
    BIOMETRIC_ENV=production

WORKDIR /app

# Minimal OpenCV runtime dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    libglib2.0-0 \
    libgomp1 \
    curl \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# Pre-fetch commercially licensed ONNX models during image build
RUN python models_manager.py

# Non-root user for security
RUN useradd -m -u 10001 biometric && chown -R biometric:biometric /app
USER biometric

EXPOSE 5050

HEALTHCHECK --interval=30s --timeout=5s --start-period=25s --retries=3 \
  CMD sh -c 'curl -fsS "http://127.0.0.1:${PORT:-5050}/ready" || exit 1'

# Dynamically bind to Railway's injected $PORT (defaults to 5050 locally)
CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT:-5050} --workers 1"]
