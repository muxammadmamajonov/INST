import logging
import instaloader
from pathlib import Path
from app.core.config import settings
from app.db.database import db
import asyncio

logger = logging.getLogger(__name__)

class InstagramService:
    def __init__(self):
        self.loader = instaloader.Instaloader(
            download_pictures=False,
            download_videos=False,
            download_video_thumbnails=False,
            download_geotags=False,
            download_comments=False,
            save_metadata=False,
            compress_json=False,
        )
        self.session_file = settings.SESSIONS_DIR / "session"
        self.logged_in = False

    async def login(self, username, password):
        try:
            # Run blocking instaloader calls in thread pool
            await asyncio.to_thread(self.loader.login, username, password)
            await asyncio.to_thread(self.loader.save_session_to_file, str(self.session_file))
            self.logged_in = True
            await db.set_setting("insta_username", username)
            return True, None
        except Exception as e:
            logger.error(f"Login failed: {e}")
            return False, str(e)

    async def load_session(self):
        insta_username = await db.get_setting("insta_username")
        if not insta_username or not self.session_file.exists():
            return False

        try:
            await asyncio.to_thread(self.loader.load_session_from_file, insta_username, str(self.session_file))
            self.logged_in = True
            return True
        except Exception as e:
            logger.error(f"Failed to load session: {e}")
            return False

    async def validate_profile(self, username):
        try:
            profile = await asyncio.to_thread(instaloader.Profile.from_username, self.loader.context, username)
            return True, profile
        except Exception as e:
            logger.error(f"Profile validation failed for {username}: {e}")
            return False, str(e)

    async def get_new_posts(self, profile_id, username):
        if not self.logged_in:
            success = await self.load_session()
            if not success:
                logger.error("Not logged in and could not load session")
                return []

        new_items = []
        try:
            profile = await asyncio.to_thread(instaloader.Profile.from_username, self.loader.context, username)
            # Check only recent posts (e.g., last 10) to avoid long checks
            count = 0
            for post in profile.get_posts():
                if count >= 10:
                    break

                is_seen = await db.is_media_seen(profile_id, post.shortcode)
                if not is_seen:
                    item = {
                        "shortcode": post.shortcode,
                        "type": "video" if post.is_video else "image",
                        "url": f"https://www.instagram.com/p/{post.shortcode}/",
                        "published_at": post.date_utc.isoformat()
                    }
                    new_items.append(item)
                    await db.mark_media_seen(
                        profile_id,
                        post.shortcode,
                        item["type"],
                        item["url"],
                        item["published_at"]
                    )
                else:
                    # Since posts are ordered by date, we can stop if we hit a seen post
                    # But reels/posts might be mixed, so let's be careful.
                    # Usually, if we hit a seen post, it's safe to assume older ones are also seen.
                    # However, to be robust, let's just check the first 10.
                    pass
                count += 1
        except Exception as e:
            logger.error(f"Error checking profile {username}: {e}")
            # Raise or return error so it can be handled in digest logic
            raise e

        return new_items

insta_service = InstagramService()
