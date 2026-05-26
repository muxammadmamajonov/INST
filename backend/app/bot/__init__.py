"""aiogram 3.x bots: the constructor (platform) bot and the per-tenant bots.

Handlers are thin and delegate to app.services (architecture doc §17/§24).
Both webhook (production, multi-bot) and long-polling (dev) entrypoints are
supported — see app.bot.runner and app.bot.dispatch.
"""
