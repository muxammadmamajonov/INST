"""Dedicated scheduler worker process (#82).

APScheduler runs here, in its own Fly ``worker`` process, so the web (``app``)
machines don't each boot it. The Postgres lease lock in ``services/scheduler``
still guards against overlap during a deploy (old + new worker briefly
coexisting). Launched via the ``worker`` process command in fly.toml:
``python -m app.worker``.
"""
from __future__ import annotations

import asyncio
import contextlib
import logging
import signal

from app.config import settings
from app.core.observability import (
    configure_logging,
    init_sentry,
    start_worker_metrics_server,
)
from app.services.scheduler import setup_scheduler, shutdown_scheduler

log = logging.getLogger("muddato.worker")


async def _boot() -> None:
    """Configure logging/Sentry and start the scheduler (unconditionally — this
    process *is* the scheduler, regardless of the RUN_SCHEDULER flag the web
    process honours)."""
    configure_logging()
    init_sentry()
    # Expose cron-health metrics (recorded in this process) so Fly can scrape them.
    start_worker_metrics_server(settings.metrics_port)
    await setup_scheduler()


async def run() -> None:
    await _boot()
    log.info("worker.started — scheduler running")
    stop = asyncio.Event()
    loop = asyncio.get_running_loop()
    for sig in (signal.SIGTERM, signal.SIGINT):
        with contextlib.suppress(NotImplementedError):  # non-Unix platforms
            loop.add_signal_handler(sig, stop.set)
    await stop.wait()
    log.info("worker.stopping")
    await shutdown_scheduler()


def main() -> None:
    asyncio.run(run())


if __name__ == "__main__":
    main()
