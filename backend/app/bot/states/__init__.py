from aiogram.fsm.state import State, StatesGroup


class DemoCreate(StatesGroup):
    """Multi-step bot creation: business name → phone (UZ-only) → token."""
    business_name = State()
    phone = State()
    bot_token = State()


class BotKindChoice(StatesGroup):
    """Mid-flow: user picks demo vs paid plan before naming the bot."""
    choose_kind = State()


class ConstructorPay(StatesGroup):
    waiting_receipt = State()


class PlatformApprove(StatesGroup):
    waiting_amount = State()
    waiting_reason = State()


class ClientPay(StatesGroup):
    choose_installment = State()
    enter_amount = State()
    choose_method = State()
    waiting_receipt = State()


class AdminReject(StatesGroup):
    waiting_reason = State()
