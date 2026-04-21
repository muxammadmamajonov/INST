from aiogram.fsm.state import State, StatesGroup

class SetupStates(StatesGroup):
    waiting_for_username = State()
    waiting_for_password = State()

class AddProfileStates(StatesGroup):
    waiting_for_url = State()

class RemoveProfileStates(StatesGroup):
    waiting_for_selection = State()
