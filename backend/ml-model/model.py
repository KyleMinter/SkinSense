"""
model.py — Skin cancer classifier.

The class interface is intentionally stable so lambda_handler.py
never needs to change as you swap in a real model.

Current state: placeholder returning random predictions.
To integrate a real model, implement _load_model() and _run_inference().
"""
import logging
import os

import numpy as np
from PIL import Image

logger = logging.getLogger(__name__)

MODEL_PATH = os.getenv("MODEL_PATH", "/var/task/weights/model.pt")
IMAGE_SIZE = (224, 224)

CLASSES = [
    "actinic_keratosis",
    "basal_cell_carcinoma",
    "benign_keratosis",
    "dermatofibroma",
    "melanocytic_nevi",
    "melanoma",
    "vascular_lesion",
]


class SkinCancerClassifier:

    def __init__(self):
        self._model = None
        self._load_model()

    def _load_model(self):
        """
        Load model weights from MODEL_PATH.

        Replace this stub with your framework loader, e.g.:
          import torch
          self._model = torch.load(MODEL_PATH, map_location="cpu")
          self._model.eval()
        """
        if os.path.exists(MODEL_PATH):
            logger.info("Loading model from %s", MODEL_PATH)
            # TODO: self._model = ...
        else:
            logger.warning("Model weights not found at %s — running in mock mode", MODEL_PATH)

    def is_ready(self) -> bool:
        return True  # change to: return self._model is not None

    def _preprocess(self, image: Image.Image) -> np.ndarray:
        image = image.resize(IMAGE_SIZE)
        arr = np.array(image, dtype=np.float32) / 255.0
        mean = np.array([0.485, 0.456, 0.406])
        std  = np.array([0.229, 0.224, 0.225])
        arr  = (arr - mean) / std
        return np.expand_dims(arr, axis=0)

    def _run_inference(self, preprocessed: np.ndarray) -> np.ndarray:
        """
        Replace with real inference, e.g.:
          tensor = torch.from_numpy(preprocessed).permute(0, 3, 1, 2)
          with torch.no_grad():
              logits = self._model(tensor)
          return torch.softmax(logits, dim=1).numpy()[0]
        """
        return np.random.dirichlet(np.ones(len(CLASSES)))

    def predict(self, image: Image.Image) -> dict:
        probs     = self._run_inference(self._preprocess(image))
        top_idx   = int(np.argmax(probs))
        return {
            "prediction":    CLASSES[top_idx],
            "confidence":    round(float(probs[top_idx]), 4),
            "probabilities": {
                cls: round(float(p), 4) for cls, p in zip(CLASSES, probs)
            },
        }
