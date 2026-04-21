import logging
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger
from pytz import timezone
from app.core.config import settings
from app.db.database import db
from app.services.instagram import insta_service
from aiogram import Bot

logger = logging.getLogger(__name__)

async def check_instagram_updates(bot: Bot):
    logger.info("Starting daily Instagram check...")
    profiles = await db.get_profiles()

    if not profiles:
        logger.info("No profiles to check.")
        return

    digest_parts = ["Bugungi Instagram yangilanishlari\n"]
    has_updates = False

    for profile in profiles:
        try:
            new_posts = await insta_service.get_new_posts(profile['id'], profile['username'])
            if new_posts:
                has_updates = True
                digest_parts.append(f"@{profile['username']} akkauntidan yangi postlar:")
                for i, post in enumerate(new_posts, 1):
                    digest_parts.append(f"{i}. {post['url']}")
                digest_parts.append("") # Empty line
        except Exception as e:
            logger.error(f"Failed to check @{profile['username']}: {e}")
            # Continue with other profiles

    if has_updates:
        message = "\n".join(digest_parts)
    else:
        message = "Bugungi tekshiruv yakuni: yangi post yoki reel topilmadi."

    try:
        await bot.send_message(settings.ADMIN_ID, message)
        logger.info("Daily digest sent to admin.")
    except Exception as e:
        logger.error(f"Failed to send digest to admin: {e}")

def setup_scheduler(bot: Bot):
    tz = timezone(settings.TIMEZONE)
    scheduler = AsyncIOScheduler(timezone=tz)

    hour, minute = map(int, settings.CHECK_TIME.split(":"))

    scheduler.add_job(
        check_instagram_updates,
        trigger=CronTrigger(hour=hour, minute=minute, timezone=tz),
        args=[bot],
        id="daily_check",
        replace_existing=True
    )

    scheduler.start()
    logger.info(f"Scheduler started. Daily check at {settings.CHECK_TIME} {settings.TIMEZONE}")
    return scheduler
