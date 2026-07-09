from celery import Celery
from backend.core.config import settings

celery_app = Celery(
    "shopping_agent_workers",
    broker=settings.REDIS_URL,
    backend=settings.REDIS_URL,
    include=["backend.workers.tasks"]
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="Asia/Kolkata",
    enable_utc=True,
    broker_connection_retry_on_startup=True
)

# Setup Celery Beat periodic schedule
# Standard cron runs every 6 hours, for dev testing we can set it to a regular interval (e.g. every 5 minutes or 1 hour)
celery_app.conf.beat_schedule = {
    "check-wishlist-prices-periodic": {
        "task": "backend.workers.tasks.check_wishlist_prices",
        "schedule": 300.0,  # Run every 5 minutes for dev/testing ease
    }
}
