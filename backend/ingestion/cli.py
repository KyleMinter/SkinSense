"""
cli.py — CLI entry point for the ingestion pipeline.

Usage:
  python cli.py ingest
  python cli.py ingest --dry-run
  python cli.py ingest --db-url postgresql://user:pass@host:5432/skinsense
  python cli.py status <job-id>
"""
import argparse
import json
import logging
import os
import sys
from datetime import datetime

from pipeline import get_job, run_full_pipeline

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")


def cmd_ingest(args: argparse.Namespace) -> int:
    if args.db_url:
        os.environ["DATABASE_URL"] = args.db_url

    result = run_full_pipeline(triggered_by="cli", dry_run=args.dry_run)

    print(f"\nStatus:        {result.status}")
    print(f"Job ID:        {result.job_id}")
    print(f"Rows upserted: {result.rows_upserted}")
    if result.error_message:
        print(f"Error:         {result.error_message}")

    return 0 if result.status == "completed" else 1


def cmd_status(args: argparse.Namespace) -> int:
    job = get_job(args.job_id)
    if not job:
        print(f"Job not found: {args.job_id}", file=sys.stderr)
        return 1

    serialisable = {
        k: v.isoformat() if isinstance(v, datetime) else v
        for k, v in job.items()
    }
    print(json.dumps(serialisable, indent=2, default=str))
    return 0


def main():
    parser = argparse.ArgumentParser(description="SkinSense ingestion CLI")
    sub = parser.add_subparsers(dest="command", required=True)

    p = sub.add_parser("ingest", help="Run the ingestion pipeline")
    p.add_argument("--dry-run", action="store_true")
    p.add_argument("--db-url", default=None)
    p.set_defaults(func=cmd_ingest)

    s = sub.add_parser("status", help="Check job status")
    s.add_argument("job_id")
    s.set_defaults(func=cmd_status)

    args = parser.parse_args()
    sys.exit(args.func(args))


if __name__ == "__main__":
    main()
