"""Domain service layer.

Telegram handlers and API routers stay thin and call into these services, which
own all business logic + tenant isolation (architecture doc, sections 17 & 24).
"""
