from aiogram import Router, F
from aiogram.filters import Command, CommandStart
from aiogram.types import Message, CallbackQuery, InlineKeyboardButton, InlineKeyboardMarkup
from aiogram.fsm.context import FSMContext
from app.core.config import settings
from app.db.database import db
from app.services.instagram import insta_service
from app.bot.states import SetupStates, AddProfileStates, RemoveProfileStates
import re

router = Router()

# Middleware-like check for admin
@router.message(lambda message: message.from_user.id != settings.ADMIN_ID)
async def non_admin_handler(message: Message):
    return # Ignore messages from non-admins

@router.message(CommandStart())
async def cmd_start(message: Message, state: FSMContext):
    await state.clear()

    # Check if Instagram is configured
    insta_username = await db.get_setting("insta_username")
    if not insta_username:
        await message.answer(
            "Assalomu alaykum! Botni ishlatishdan oldin Instagram akkauntingizni sozlashingiz kerak.\n"
            "Iltimos, Instagram foydalanuvchi nomingizni (username) yuboring:"
        )
        await state.set_state(SetupStates.waiting_for_username)
        return

    await message.answer(
        "Instagram Monitoring Botiga xush kelibsiz!\n\n"
        "Buyruqlar:\n"
        "/add - Yangi profil qo'shish\n"
        "/list - Kuzatilayotgan profillar ro'yxati\n"
        "/remove - Profilni o'chirish\n"
        "/status - Tizim holati"
    )

# Setup Flow
@router.message(SetupStates.waiting_for_username)
async def setup_username(message: Message, state: FSMContext):
    await state.update_data(username=message.text)
    await message.answer("Endi Instagram parolingizni yuboring:")
    await state.set_state(SetupStates.waiting_for_password)

@router.message(SetupStates.waiting_for_password)
async def setup_password(message: Message, state: FSMContext):
    data = await state.get_data()
    username = data['username']
    password = message.text

    msg = await message.answer("Instagramga kirishga harakat qilinmoqda...")

    success, error = await insta_service.login(username, password)
    if success:
        await msg.edit_text("Muvaffaqiyatli sozlandi! Endi /add orqali profillar qo'shishingiz mumkin.")
        await state.clear()
    else:
        await msg.edit_text(f"Xatolik yuz berdi: {error}\n\nQaytadan foydalanuvchi nomini yuboring:")
        await state.set_state(SetupStates.waiting_for_username)

# Add Profile Flow
@router.message(Command("add"))
async def cmd_add(message: Message, state: FSMContext):
    await state.clear()
    await message.answer("Monitoring uchun Instagram profil URL manzilini yuboring (masalan: https://www.instagram.com/fomgroup.uz/):")
    await state.set_state(AddProfileStates.waiting_for_url)

@router.message(AddProfileStates.waiting_for_url)
async def process_add_url(message: Message, state: FSMContext):
    url = message.text.strip()
    # Basic URL validation and username extraction
    match = re.search(r"instagram\.com/([^/?#&]+)", url)
    if not match:
        await message.answer("Noto'g'ri URL. Iltimos, to'g'ri Instagram profil URL manzilini yuboring:")
        return

    username = match.group(1)

    msg = await message.answer(f"@{username} profili tekshirilmoqda...")

    success, profile_or_error = await insta_service.validate_profile(username)
    if success:
        await db.add_profile(username, url)
        await msg.edit_text(f"@{username} muvaffaqiyatli qo'shildi!")
        await state.clear()
    else:
        await msg.edit_text(f"Profilni topib bo'lmadi: {profile_or_error}\n\nBoshqa URL yuborib ko'ring:")

# List Profiles
@router.message(Command("list"))
async def cmd_list(message: Message):
    profiles = await db.get_profiles()
    if not profiles:
        await message.answer("Hozircha hech qanday profil kuzatilmayapti.")
        return

    text = "Kuzatilayotgan profillar:\n\n"
    for i, p in enumerate(profiles, 1):
        text += f"{i}. @{p['username']}\n"

    await message.answer(text)

# Remove Profile Flow
@router.message(Command("remove"))
async def cmd_remove(message: Message, state: FSMContext):
    profiles = await db.get_profiles()
    if not profiles:
        await message.answer("O'chirish uchun profillar yo'q.")
        return

    kb = []
    for p in profiles:
        kb.append([InlineKeyboardButton(text=f"@{p['username']}", callback_data=f"remove:{p['id']}")])

    markup = InlineKeyboardMarkup(inline_keyboard=kb)
    await message.answer("O'chirish uchun profilni tanlang:", reply_markup=markup)

@router.callback_query(F.data.startswith("remove:"))
async def process_remove(callback: CallbackQuery):
    profile_id = int(callback.data.split(":")[1])
    await db.remove_profile(profile_id)
    await callback.answer("Profil o'chirildi")
    await callback.message.edit_text("Profil muvaffaqiyatli o'chirildi.")

# Status
@router.message(Command("status"))
async def cmd_status(message: Message):
    profiles = await db.get_profiles()
    insta_username = await db.get_setting("insta_username")

    status_text = (
        "📊 Tizim holati:\n\n"
        f"👤 Admin ID: {settings.ADMIN_ID}\n"
        f"📱 Instagram: @{insta_username if insta_username else 'Sozlanmagan'}\n"
        f"👥 Kuzatuvdagi profillar: {len(profiles)} ta\n"
        f"🕒 Keyingi tekshiruv: {settings.CHECK_TIME} ({settings.TIMEZONE})"
    )
    await message.answer(status_text)
