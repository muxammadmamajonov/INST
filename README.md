# Instagram Monitoring Telegram Bot

Production-quality Telegram bot for monitoring Instagram profiles and receiving daily digests of new posts and reels.

## Features

- **Single-admin access**: Only the configured admin can use the bot.
- **Interactive Setup**: Configure Instagram credentials directly through the bot.
- **Daily Digest**: Automatically checks monitored profiles every day at 09:00 (Asia/Tashkent).
- **SQLite Storage**: Efficiently stores monitored profiles and seen media.
- **Modular Architecture**: Clean separation of concerns (bot, db, services, scheduler).

## Tech Stack

- Python 3.12+
- [aiogram 3.x](https://github.com/aiogram/aiogram) - Telegram Bot Framework
- [Instaloader](https://instaloader.github.io/) - Instagram scraping
- [APScheduler](https://apscheduler.agronholm.org/) - Task scheduling
- [aiosqlite](https://github.com/omnilib/aiosqlite) - Asynchronous SQLite

## Setup

1. **Clone the repository**:
   ```bash
   git clone <repo-url>
   cd insta-monitor-bot
   ```

2. **Install dependencies**:
   ```bash
   pip install .
   ```

3. **Configure Environment**:
   Create a `.env` file in the root directory:
   ```env
   BOT_TOKEN=your_telegram_bot_token
   ADMIN_ID=your_telegram_user_id
   ```

4. **Run the bot**:
   ```bash
   python app/main.py
   ```

## First-time Admin Setup

1. Send `/start` to the bot.
2. The bot will prompt you for your Instagram **username**.
3. Then, it will ask for your Instagram **password**.
   - *Note: These credentials are used to create a local session file. Subsequent restarts will reuse this session.*
4. Once logged in, use `/add` to start monitoring profiles by sending their URL (e.g., `https://www.instagram.com/fomgroup.uz/`).

## Commands

- `/start` - Start the bot and see the main menu.
- `/add` - Add a new Instagram profile to monitor.
- `/list` - View all currently monitored profiles.
- `/remove` - Remove a profile from the monitoring list.
- `/status` - Check the system status and configuration.

## Deployment Notes

- The bot stores data in the `data/` directory. Ensure this directory is persisted if deploying via containers.
- Timezone is set to `Asia/Tashkent`. This can be adjusted in `app/core/config.py`.
- Daily check time is `09:00`.
