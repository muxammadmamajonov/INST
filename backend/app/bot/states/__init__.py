from aiogram.fsm.state import State, StatesGroup


class DemoCreate(StatesGroup):
    business_name = State()
    bot_token = State()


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
