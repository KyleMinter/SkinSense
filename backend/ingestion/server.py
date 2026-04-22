"""
server.py — HTTP entry point for the ingestion pipeline.

The Spring Boot API calls POST /ingest, which starts the pipeline
in a background thread and returns immediately.
"""
import logging
from contextlib import asynccontextmanager
from concurrent.futures import ThreadPoolExecutor

from fastapi import BackgroundTasks, FastAPI, HTTPException

from pipeline import get_job, run_full_pipeline

logging.basicConfig(level=logging.INFO)

_executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="ingestion")


@asynccontextmanager
async def lifespan(app: FastAPI):
    yield
    _executor.shutdown(wait=True)


app = FastAPI(title="SkinSense Ingestion Service", lifespan=lifespan)


@app.get("/health")
def health():
    return {"status": "UP"}


@app.post("/ingest", status_code=202)
def trigger(background_tasks: BackgroundTasks):
    """Fire-and-forget. Returns immediately; pipeline runs in background."""
    background_tasks.add_task(run_full_pipeline, triggered_by="api")
    return {"status": "accepted", "message": "Ingestion started"}


@app.get("/ingest/{job_id}")
def status(job_id: str):
    job = get_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    return {k: (v.isoformat() if hasattr(v, "isoformat") else v) for k, v in job.items()}
