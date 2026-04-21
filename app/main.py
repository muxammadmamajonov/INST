import asyncio
import logging
from aiogram import Bot, Dispatcher
from app.core.config import settings
from app.core.logger import setup_logging
from app.db.database import init_db
from app.bot.handlers import router
from app.scheduler.scheduler import setup_scheduler
from app.services.instagram import insta_service

async def on_startup(bot: Bot):
    await init_db()
    # Try to load existing Instagram session
    await insta_service.load_session()
    # Setup scheduler
    setup_scheduler(bot)
    logging.info("Bot started and ready.")

async def main():
    setup_logging()

    bot = Bot(token=settings.BOT_TOKEN)
    dp = Dispatcher()

    dp.include_router(router)
    dp.startup.register(on_startup)

    try:
        await dp.start_polling(bot)
    finally:
        await bot.session.close()

if __name__ == "__main__":
    try:
        asyncio.run(main())
    except (KeyboardInterrupt, SystemExit):
        logging.info("Bot stopped.")
