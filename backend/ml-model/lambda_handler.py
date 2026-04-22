"""
lambda_handler.py — entry point for the SkinSense ML inference Lambda.

The Lambda runtime calls handler() for each inference request.
The model is loaded once at container startup (outside the handler),
so warm invocations skip the expensive load step.

Expected event payload (sent by the Spring Boot API):
  {
    "image_base64": "<base64-encoded image bytes>",
    "content_type": "image/jpeg"
  }

Response:
  {
    "prediction":    "melanoma",
    "confidence":    0.87,
    "probabilities": { ... }
  }
"""
import base64
import io
import logging

from PIL import Image

from model import SkinCancerClassifier

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Loaded once per container — warm invocations reuse this instance
classifier = SkinCancerClassifier()


def handler(event: dict, context) -> dict:
    """
    Lambda entry point.
    Decodes the incoming image, runs inference, returns the result.
    """
    try:
        image_b64 = event.get("image_base64")
        if not image_b64:
            return {"error": "Missing image_base64 in event payload"}

        image_bytes = base64.b64decode(image_b64)
        image = Image.open(io.BytesIO(image_bytes)).convert("RGB")

        result = classifier.predict(image)
        logger.info("Prediction: %s (%.2f)", result["prediction"], result["confidence"])
        return result

    except Exception as exc:
        logger.exception("Inference failed")
        return {"error": str(exc)}
