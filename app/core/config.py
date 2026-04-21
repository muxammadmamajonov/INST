from pydantic_settings import BaseSettings, SettingsConfigDict
from pathlib import Path

class Settings(BaseSettings):
    BOT_TOKEN: str
    ADMIN_ID: int

    DB_PATH: Path = Path("data/db.sqlite3")
    SESSIONS_DIR: Path = Path("data/sessions")

    TIMEZONE: str = "Asia/Tashkent"
    CHECK_TIME: str = "09:00"

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

settings = Settings()

# Ensure directories exist
settings.SESSIONS_DIR.mkdir(parents=True, exist_ok=True)
settings.DB_PATH.parent.mkdir(parents=True, exist_ok=True)
