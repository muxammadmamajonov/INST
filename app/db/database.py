import aiosqlite
from app.core.config import settings

async def init_db():
    async with aiosqlite.connect(settings.DB_PATH) as db:
        await db.execute("""
            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT
            )
        """)

        await db.execute("""
            CREATE TABLE IF NOT EXISTS monitored_profiles (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                original_url TEXT NOT NULL,
                is_active INTEGER DEFAULT 1,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)

        await db.execute("""
            CREATE TABLE IF NOT EXISTS seen_media (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                profile_id INTEGER NOT NULL,
                media_code TEXT NOT NULL,
                media_type TEXT,
                permalink TEXT,
                published_at TIMESTAMP,
                first_seen_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (profile_id) REFERENCES monitored_profiles(id) ON DELETE CASCADE,
                UNIQUE(profile_id, media_code)
            )
        """)

        await db.commit()

class Database:
    def __init__(self, db_path):
        self.db_path = db_path

    async def get_setting(self, key):
        async with aiosqlite.connect(self.db_path) as db:
            db.row_factory = aiosqlite.Row
            cursor = await db.execute("SELECT value FROM settings WHERE key = ?", (key,))
            row = await cursor.fetchone()
            return row['value'] if row else None

    async def set_setting(self, key, value):
        async with aiosqlite.connect(self.db_path) as db:
            await db.execute("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)", (key, value))
            await db.commit()

    async def add_profile(self, username, original_url):
        async with aiosqlite.connect(self.db_path) as db:
            await db.execute(
                "INSERT OR IGNORE INTO monitored_profiles (username, original_url) VALUES (?, ?)",
                (username, original_url)
            )
            await db.commit()

    async def get_profiles(self):
        async with aiosqlite.connect(self.db_path) as db:
            db.row_factory = aiosqlite.Row
            cursor = await db.execute("SELECT * FROM monitored_profiles WHERE is_active = 1")
            return await cursor.fetchall()

    async def remove_profile(self, profile_id):
        async with aiosqlite.connect(self.db_path) as db:
            await db.execute("DELETE FROM monitored_profiles WHERE id = ?", (profile_id,))
            await db.commit()

    async def is_media_seen(self, profile_id, media_code):
        async with aiosqlite.connect(self.db_path) as db:
            cursor = await db.execute(
                "SELECT 1 FROM seen_media WHERE profile_id = ? AND media_code = ?",
                (profile_id, media_code)
            )
            return await cursor.fetchone() is not None

    async def mark_media_seen(self, profile_id, media_code, media_type, permalink, published_at):
        async with aiosqlite.connect(self.db_path) as db:
            await db.execute(
                """INSERT OR IGNORE INTO seen_media
                   (profile_id, media_code, media_type, permalink, published_at)
                   VALUES (?, ?, ?, ?, ?)""",
                (profile_id, media_code, media_type, permalink, published_at)
            )
            await db.commit()

db = Database(settings.DB_PATH)
