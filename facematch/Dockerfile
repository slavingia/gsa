FROM python:3.12-slim

RUN useradd --system --no-create-home --uid 10001 facematch
WORKDIR /srv/facematch
COPY pyproject.toml ./
COPY facematch ./facematch
RUN pip install --no-cache-dir ".[sface]"

USER facematch
ENV FACEMATCH_HOST=0.0.0.0 \
    FACEMATCH_PORT=8795 \
    FACEMATCH_MODEL=sface \
    FACEMATCH_MODEL_PATH=/models/face_recognition_sface_2021dec.onnx \
    FACEMATCH_DETECTOR_PATH=/models/face_detection_yunet_2023mar.onnx \
    PYTHONDONTWRITEBYTECODE=1
EXPOSE 8795
CMD ["python", "-m", "facematch"]
