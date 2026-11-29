FROM python:3.11-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    libgomp1 \
    curl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

RUN pip install --no-cache-dir fastapi "uvicorn[standard]" huggingface_hub && \
    pip install --no-cache-dir llama-cpp-python --prefer-binary \
      --extra-index-url https://abetlen.github.io/llama-cpp-python/whl/cpu

COPY app.py /app/app.py

ENV PORT=7860
EXPOSE 7860

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "7860"]
