"""
pipeline.py — single implementation of the SkinSense GLOBOCAN ingestion logic.

Three entry points call run_full_pipeline(); none of them duplicate logic:
  1. CLI       → cli.py    calls run_full_pipeline()
  2. HTTP API  → server.py calls run_full_pipeline() in a background thread
  3. Scheduler (future)    calls run_full_pipeline() directly
"""
import logging
import os
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone

import psycopg2
import psycopg2.extras

logger = logging.getLogger(__name__)

DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql://skinsense:changeme@localhost:5432/skinsense",
)


@dataclass
class PipelineResult:
    job_id: str
    status: str = "pending"
    rows_upserted: int = 0
    error_message: str | None = None
    started_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))
    finished_at: datetime | None = None


def run_full_pipeline(
    triggered_by: str = "unknown",
    dry_run: bool = False,
) -> PipelineResult:
    """
    Download, clean, and load GLOBOCAN data into the database.
    Returns a PipelineResult regardless of success or failure.
    """
    job_id = str(uuid.uuid4())
    result = PipelineResult(job_id=job_id)

    logger.info("Pipeline starting [job_id=%s triggered_by=%s dry_run=%s]",
                job_id, triggered_by, dry_run)

    conn = None
    try:
        conn = psycopg2.connect(DATABASE_URL)
        _create_job(conn, job_id, triggered_by)

        # TODO: implement download, clean, and load stages

        result.status = "completed"
        logger.info("Pipeline complete [job_id=%s]", job_id)

    except Exception as exc:
        result.status = "failed"
        result.error_message = str(exc)
        logger.exception("Pipeline failed [job_id=%s]", job_id)

    finally:
        result.finished_at = datetime.now(timezone.utc)
        if conn:
            try:
                _update_job(conn, result)
            finally:
                conn.close()

    return result


def get_job(job_id: str) -> dict | None:
    conn = psycopg2.connect(DATABASE_URL)
    try:
        with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            cur.execute("SELECT * FROM ingestion_jobs WHERE id = %s", (job_id,))
            row = cur.fetchone()
            return dict(row) if row else None
    finally:
        conn.close()


def _create_job(conn, job_id: str, triggered_by: str) -> None:
    with conn.cursor() as cur:
        cur.execute(
            "INSERT INTO ingestion_jobs (id, status, triggered_by, started_at) "
            "VALUES (%s, 'running', %s, NOW())",
            (job_id, triggered_by),
        )
    conn.commit()


def _update_job(conn, result: PipelineResult) -> None:
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE ingestion_jobs "
            "SET status=%s, finished_at=%s, rows_upserted=%s, error_message=%s "
            "WHERE id=%s",
            (result.status, result.finished_at,
             result.rows_upserted, result.error_message, result.job_id),
        )
    conn.commit()
