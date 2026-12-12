import asyncio
import hashlib
import hmac
import json
import logging
import os
import re
import secrets
import string
import uuid
from contextlib import suppress
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import List, Literal, Optional
from urllib.parse import parse_qsl, urlparse

import bcrypt
import httpx
import jwt
from dotenv import load_dotenv
from fastapi import APIRouter, Depends, FastAPI, HTTPException, Request
from motor.motor_asyncio import AsyncIOMotorClient
from openai import AsyncOpenAI
from pydantic import BaseModel, Field, ValidationError
from pymongo import ASCENDING, DESCENDING, IndexModel
from starlette.middleware.cors import CORSMiddleware

from fastapi.responses import HTMLResponse, PlainTextResponse, Response

from seed_data import FOODS, RECIPES

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

client = AsyncIOMotorClient(os.environ["MONGO_URL"])
db = client[os.environ["DB_NAME"]]
JWT_SECRET = os.environ["JWT_SECRET"]
NVIDIA_API_KEY = os.environ.get("NVIDIA_API_KEY", "")
ADMIN_EMAIL = os.environ["ADMIN_EMAIL"]
ADMIN_PASSWORD = os.environ["ADMIN_PASSWORD"]
TELEGRAM_BOT_TOKEN = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
TELEGRAM_WEB_APP_URL = os.environ.get("TELEGRAM_WEB_APP_URL", "https://nush-ai-test-miniapp.onrender.com/").strip()
TELEGRAM_WEB_APP_RELEASE = "2026-11-28-recipe-ring-crop-fix"
TELEGRAM_WEBHOOK_URL = os.environ.get("TELEGRAM_WEBHOOK_URL", "https://nush-ai-api.onrender.com/api/telegram/webhook").strip()
APPLE_CLIENT_ID = os.environ.get("APPLE_CLIENT_ID", "com.emergent.yemekai.ola3om")
APPLE_JWKS = jwt.PyJWKClient("https://appleid.apple.com/auth/keys")
NVIDIA_CHAT_MODEL = os.environ.get("NVIDIA_CHAT_MODEL", "nvidia/nemotron-3.5-lightning-30b-a3b")
NVIDIA_VISION_MODEL = os.environ.get("NVIDIA_VISION_MODEL", "nvidia/nemotron-3.5-super-vl-120b-a12b")
NVIDIA_BASE_URL = "https://integrate.api.nvidia.com/v1"
NVIDIA_TIMEOUT_SECONDS = float(os.environ.get("NVIDIA_TIMEOUT_SECONDS", "60"))
logger = logging.getLogger("nush")
logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
# httpx INFO logs include full request URLs; Telegram API URLs contain the bot token.
logging.getLogger("httpx").setLevel(logging.WARNING)

INDEXES: dict[str, list[IndexModel]] = {
    "users": [IndexModel([("email", ASCENDING)], name="email", unique=True),
              IndexModel([("user_id", ASCENDING)], name="user_id", unique=True),
              IndexModel([("telegram_id", ASCENDING)], name="telegram_id", unique=True, partialFilterExpression={"telegram_id": {"$exists": True}}),
              IndexModel([("apple_sub", ASCENDING)], name="apple_sub", unique=True, partialFilterExpression={"apple_sub": {"$exists": True}})],
    "user_sessions": [IndexModel([("session_token", ASCENDING)], name="token", unique=True),
                      IndexModel([("expires_at", ASCENDING)], name="ttl", expireAfterSeconds=0)],
    "foods": [IndexModel([("id", ASCENDING)], name="id", unique=True),
              IndexModel([("category", ASCENDING)], name="category"),
              IndexModel([("barcode", ASCENDING)], name="barcode")],
    "meals": [IndexModel([("user_id", ASCENDING), ("date", ASCENDING)], name="user_date"),
              IndexModel([("user_id", ASCENDING), ("client_id", ASCENDING)], name="dedupe", unique=True,
                         partialFilterExpression={"client_id": {"$type": "string"}})],
    "workout_programs": [IndexModel([("user_id", ASCENDING), ("created_at", DESCENDING)], name="user_created")],
    "workout_exercises": [IndexModel([("user_id", ASCENDING), ("created_at", DESCENDING)], name="user_created")],
    "exercise_photos": [IndexModel([("user_id", ASCENDING), ("exercise_id", ASCENDING)], name="user_exercise_photo", unique=True)],
    "water_logs": [IndexModel([("user_id", ASCENDING), ("date", ASCENDING)], name="user_date")],
    "activity_logs": [IndexModel([("user_id", ASCENDING), ("date", ASCENDING)], name="user_date"),
                      IndexModel([("user_id", ASCENDING), ("client_id", ASCENDING)], name="dedupe", unique=True,
                                 partialFilterExpression={"client_id": {"$type": "string"}})],
    "weight_logs": [IndexModel([("user_id", ASCENDING), ("date", DESCENDING)], name="user_date")],
    "food_scans": [IndexModel([("user_id", ASCENDING), ("date", ASCENDING)], name="user_date")],
    "daily_checkins": [IndexModel([("user_id", ASCENDING), ("date", ASCENDING)], name="user_date", unique=True)],
    "meal_plans": [IndexModel([("user_id", ASCENDING), ("created_at", DESCENDING)], name="user_created")],
    "shopping_lists": [IndexModel([("user_id", ASCENDING), ("created_at", DESCENDING)], name="user_created")],
    "ai_messages": [IndexModel([("user_id", ASCENDING), ("created_at", ASCENDING)], name="user_created")],
    "favourites": [IndexModel([("user_id", ASCENDING), ("food_id", ASCENDING)], name="user_food", unique=True)],
    "recipes": [IndexModel([("id", ASCENDING)], name="id", unique=True), IndexModel([("tags", ASCENDING)], name="tags")],
    "referrals": [IndexModel([("user_id", ASCENDING)], name="user_id", unique=True), IndexModel([("referrer_id", ASCENDING)], name="referrer")],
    "rate_limits": [IndexModel([("key", ASCENDING)], name="key"), IndexModel([("created_at", ASCENDING)], name="ttl", expireAfterSeconds=3600)],
    "audit_logs": [IndexModel([("created_at", DESCENDING)], name="created")],
}

app = FastAPI(title="Nush AI API")
api = APIRouter(prefix="/api")


@app.get("/health", include_in_schema=False)
async def health():
    return {"status": "ok"}


def now():
    return datetime.now(timezone.utc)


def new_id():
    return uuid.uuid4().hex


def today_baku():
    return (now() + timedelta(hours=4)).strftime("%Y-%m-%d")


async def audit(user_id: str, action: str, meta: Optional[dict] = None):
    await db.audit_logs.insert_one({"id": new_id(), "user_id": user_id, "action": action, "meta": meta or {}, "created_at": now().isoformat()})


# ---------------- Auth ----------------
class RegisterIn(BaseModel):
    email: str
    password: str = Field(min_length=6)
    name: str = ""


class LoginIn(BaseModel):
    email: str
    password: str


class SessionIn(BaseModel):
    session_id: str


class TelegramLoginIn(BaseModel):
    init_data: str = Field(min_length=1, max_length=8192)


class AppleLoginIn(BaseModel):
    identity_token: str = Field(min_length=1, max_length=10000)
    name: str = Field(default="", max_length=120)
    nonce: str = Field(min_length=1, max_length=100)


def public_user(u: dict) -> dict:
    return {k: u.get(k) for k in ("user_id", "email", "name", "picture", "role", "language", "profile", "targets", "referral_code", "boost_until", "created_at")}


def make_jwt(user_id: str) -> str:
    return jwt.encode({"sub": user_id, "exp": now() + timedelta(days=30), "type": "access"}, JWT_SECRET, algorithm="HS256")


async def current_user(request: Request) -> dict:
    auth = request.headers.get("Authorization", "")
    if not auth.startswith("Bearer "):
        raise HTTPException(401, "Not authenticated")
    token = auth[7:]
    user_id = None
    try:
        user_id = jwt.decode(token, JWT_SECRET, algorithms=["HS256"])["sub"]
    except jwt.PyJWTError:
        s = await db.user_sessions.find_one({"session_token": token}, {"_id": 0})
        if s:
            exp = s["expires_at"]
            if exp.tzinfo is None:
                exp = exp.replace(tzinfo=timezone.utc)
            if exp > now():
                user_id = s["user_id"]
    if not user_id:
        raise HTTPException(401, "Invalid token")
    user = await db.users.find_one({"user_id": user_id}, {"_id": 0, "password_hash": 0})
    if not user or user.get("status") == "suspended":
        raise HTTPException(401, "User not found")
    return user


async def admin_user(user: dict = Depends(current_user)) -> dict:
    if user.get("role") != "admin":
        raise HTTPException(403, "Admin only")
    return user


def ref_code() -> str:
    return "".join(secrets.choice(string.ascii_uppercase.replace("O", "").replace("I", "") + "23456789") for _ in range(6))


def new_user_doc(email: str, name: str, **extra) -> dict:
    return {"user_id": f"user_{new_id()[:12]}", "email": email, "name": name, "role": "user", "status": "active", "referral_code": ref_code(), "boost_until": None,
            "language": "az", "profile": None, "targets": None,
            "subscription": {"plan": "free", "status": "none", "expires_at": None},
            "created_at": now().isoformat(), **extra}


@api.post("/auth/register")
async def register(body: RegisterIn):
    email = body.email.strip().lower()
    if await db.users.find_one({"email": email}):
        raise HTTPException(400, "Email already registered")
    doc = new_user_doc(email, body.name.strip(), password_hash=bcrypt.hashpw(body.password.encode(), bcrypt.gensalt()).decode())
    await db.users.insert_one(doc)
    await audit(doc["user_id"], "register")
    return {"token": make_jwt(doc["user_id"]), "user": public_user(doc)}


@api.post("/auth/login")
async def login(body: LoginIn):
    u = await db.users.find_one({"email": body.email.strip().lower()}, {"_id": 0})
    if not u or not u.get("password_hash") or not bcrypt.checkpw(body.password.encode(), u["password_hash"].encode()):
        raise HTTPException(401, "Invalid email or password")
    if u.get("status") == "suspended":
        raise HTTPException(403, "Account suspended")
    return {"token": make_jwt(u["user_id"]), "user": public_user(u)}


@api.post("/auth/session")
async def google_session(body: SessionIn):
    async with httpx.AsyncClient(timeout=15) as c:
        r = await c.get("https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data", headers={"X-Session-ID": body.session_id})
    if r.status_code != 200:
        raise HTTPException(401, "Invalid session")
    data = r.json()
    email = data["email"].lower()
    u = await db.users.find_one({"email": email}, {"_id": 0})
    if not u:
        u = new_user_doc(email, data.get("name", ""), picture=data.get("picture"))
        await db.users.insert_one(u)
        u.pop("_id", None)
    await db.user_sessions.insert_one({"session_token": data["session_token"], "user_id": u["user_id"],
                                       "expires_at": now() + timedelta(days=7), "created_at": now()})
    return {"session_token": data["session_token"], "user": public_user(u)}


def telegram_webhook_secret() -> str:
    return hmac.new(TELEGRAM_BOT_TOKEN.encode(), b"Nush AI Telegram webhook", hashlib.sha256).hexdigest()


def telegram_web_app_url() -> str:
    separator = "&" if "?" in TELEGRAM_WEB_APP_URL else "?"
    return f"{TELEGRAM_WEB_APP_URL}{separator}release={TELEGRAM_WEB_APP_RELEASE}"


@api.post("/telegram/webhook", include_in_schema=False)
async def telegram_webhook(request: Request):
    secret = telegram_webhook_secret()
    if not secret or not hmac.compare_digest(request.headers.get("x-telegram-bot-api-secret-token", ""), secret):
        raise HTTPException(403, "Invalid Telegram webhook secret")

    update = await request.json()
    message = update.get("message") if isinstance(update, dict) else None
    chat = message.get("chat") if isinstance(message, dict) else None
    text = message.get("text", "") if isinstance(message, dict) else ""
    if not isinstance(chat, dict) or chat.get("type") != "private" or not isinstance(text, str) or not text.startswith("/"):
        return {"ok": True}

    command = text.split(maxsplit=1)[0].split("@", maxsplit=1)[0]
    if command != "/start":
        return {"ok": True}

    async with httpx.AsyncClient(timeout=10) as telegram:
        response = await telegram.post(
            f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/sendMessage",
            json={
                "chat_id": chat["id"],
                "text": "Welcome to Nush AI. Tap below to open the app.",
                "reply_markup": {
                    "inline_keyboard": [[
                        {"text": "Open Nush AI", "web_app": {"url": telegram_web_app_url()}}
                    ]]
                },
            },
        )
    if not response.is_success or not response.json().get("ok"):
        raise HTTPException(502, "Could not send Telegram start message")
    return {"ok": True}


@api.post("/auth/telegram")
async def telegram_login(body: TelegramLoginIn):
    if not TELEGRAM_BOT_TOKEN:
        raise HTTPException(503, "Telegram sign-in is not configured")
    fields = dict(parse_qsl(body.init_data, keep_blank_values=True))
    received_hash = fields.pop("hash", "")
    check_string = "\n".join(f"{key}={value}" for key, value in sorted(fields.items()))
    secret = hmac.new(b"WebAppData", TELEGRAM_BOT_TOKEN.encode(), hashlib.sha256).digest()
    expected_hash = hmac.new(secret, check_string.encode(), hashlib.sha256).hexdigest()
    if not received_hash or not hmac.compare_digest(received_hash, expected_hash):
        raise HTTPException(401, "Invalid Telegram login data")
    try:
        auth_date = int(fields["auth_date"])
        telegram_user = json.loads(fields["user"])
        telegram_id = int(telegram_user["id"])
    except (KeyError, TypeError, ValueError, json.JSONDecodeError):
        raise HTTPException(401, "Invalid Telegram login data")
    if auth_date > int(now().timestamp()) + 60 or int(now().timestamp()) - auth_date > 86400:
        raise HTTPException(401, "Telegram login data expired")
    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    if user and user.get("status") == "suspended":
        raise HTTPException(403, "Account suspended")
    if not user:
        name = " ".join(part for part in (telegram_user.get("first_name"), telegram_user.get("last_name")) if part).strip()
        user = new_user_doc(f"telegram_{telegram_id}@telegram.nush.invalid", name or telegram_user.get("username") or "Telegram user",
                            telegram_id=telegram_id, telegram_username=telegram_user.get("username"), picture=telegram_user.get("photo_url"))
        await db.users.insert_one(user)
        user.pop("_id", None)
        await audit(user["user_id"], "register_telegram")
    return {"token": make_jwt(user["user_id"]), "user": public_user(user)}


@api.post("/auth/apple")
async def apple_login(body: AppleLoginIn):
    try:
        key = await asyncio.to_thread(APPLE_JWKS.get_signing_key_from_jwt, body.identity_token)
        claims = jwt.decode(body.identity_token, key.key, algorithms=["RS256"], audience=APPLE_CLIENT_ID, issuer="https://appleid.apple.com", options={"require": ["exp", "iat", "sub", "nonce"]})
    except Exception:
        raise HTTPException(401, "Invalid Apple identity token")
    apple_sub = claims.get("sub")
    if not apple_sub or not hmac.compare_digest(str(claims.get("nonce", "")), body.nonce):
        raise HTTPException(401, "Invalid Apple identity token")
    user = await db.users.find_one({"apple_sub": apple_sub}, {"_id": 0})
    if user and user.get("status") == "suspended":
        raise HTTPException(403, "Account suspended")
    if not user:
        email = claims.get("email") if claims.get("email_verified") in (True, "true", "1") else None
        user = await db.users.find_one({"email": email}, {"_id": 0}) if email else None
        name = body.name.strip() or "Apple user"
        if user:
            if user.get("apple_sub") and user["apple_sub"] != apple_sub:
                raise HTTPException(409, "Apple account is linked elsewhere")
            await db.users.update_one({"user_id": user["user_id"]}, {"$set": {"apple_sub": apple_sub}})
            user["apple_sub"] = apple_sub
        else:
            user = new_user_doc(email or f"apple_{apple_sub}@apple.nush.invalid", name, apple_sub=apple_sub)
            await db.users.insert_one(user)
            user.pop("_id", None)
            await audit(user["user_id"], "register_apple")
    return {"token": make_jwt(user["user_id"]), "user": public_user(user)}


@api.get("/auth/me")
async def me(user: dict = Depends(current_user)):
    return public_user(user)


# ---------------- Profile & targets ----------------
class ProfileIn(BaseModel):
    name: str
    age: int = Field(ge=13, le=100)
    gender: str
    height_cm: float = Field(ge=100, le=250)
    weight_kg: float = Field(ge=30, le=300)
    target_weight_kg: float = Field(ge=30, le=300)
    country: str = "AZ"
    language: str = "az"
    activity: str = "sedentary"
    goal: str = "lose"
    pace: str = "moderate"
    diet: str = "none"
    allergies: List[str] = []
    cuisines: List[str] = []
    workouts_per_week: int = 0


ACTIVITY = {"sedentary": 1.2, "light": 1.375, "moderate": 1.55, "very": 1.725, "extreme": 1.9}


def compute_targets(p: ProfileIn) -> dict:
    male = p.gender == "male"
    bmr = 10 * p.weight_kg + 6.25 * p.height_cm - 5 * p.age + (5 if male else -161)
    tdee = bmr * ACTIVITY.get(p.activity, 1.2)
    if p.goal == "lose":
        kcal = tdee - {"slow": 250, "moderate": 500, "fast": 750}.get(p.pace, 500)
        kcal = max(kcal, bmr, 1500 if male else 1200)  # safety floor: never below BMR
    elif p.goal == "muscle":
        kcal = tdee + 300
    else:
        kcal = tdee
    prot_per_kg = {"lose": 1.8, "muscle": 2.0}.get(p.goal, 1.4)
    if p.diet == "high_protein":
        prot_per_kg += 0.3
    protein = prot_per_kg * p.weight_kg
    fat = kcal * 0.27 / 9
    carbs = max((kcal - protein * 4 - fat * 9) / 4, 50)
    if p.diet == "low_carb":
        carbs = min(carbs, 120)
        fat = (kcal - protein * 4 - carbs * 4) / 9
    bmi = p.weight_kg / ((p.height_cm / 100) ** 2)
    return {"bmi": round(bmi, 1), "bmr": round(bmr), "tdee": round(tdee), "calories": round(kcal),
            "protein_g": round(protein), "carbs_g": round(carbs), "fat_g": round(fat),
            "water_ml": int(round(p.weight_kg * 35 / 50) * 50), "formula": "Mifflin-St Jeor (estimate)"}


@api.put("/profile")
async def save_profile(body: ProfileIn, user: dict = Depends(current_user)):
    targets = compute_targets(body)
    first = user.get("profile") is None
    if not first and user.get("targets", {}).get("custom"):
        targets = {**targets, **{k: user["targets"][k] for k in ("calories", "protein_g", "carbs_g", "fat_g", "water_ml")}, "custom": True}
    prof = body.model_dump()
    prof["start_weight_kg"] = (user.get("profile") or {}).get("start_weight_kg") or body.weight_kg
    await db.users.update_one({"user_id": user["user_id"]}, {"$set": {"profile": prof, "targets": targets, "name": body.name, "language": body.language}})
    if first:
        await db.weight_logs.insert_one({"id": new_id(), "user_id": user["user_id"], "date": today_baku(), "weight_kg": body.weight_kg, "created_at": now().isoformat()})
    u = await db.users.find_one({"user_id": user["user_id"]}, {"_id": 0, "password_hash": 0})
    return public_user(u)


class ProfileAvatarIn(BaseModel):
    image_base64: str = Field(min_length=100, max_length=1_500_000)


@api.put("/profile/avatar")
async def save_profile_avatar(body: ProfileAvatarIn, user: dict = Depends(current_user)):
    image = body.image_base64.split(",", 1)[-1]
    if len(image) > 1_500_000:
        raise HTTPException(413, "Profile photo is too large")
    await db.users.update_one({"user_id": user["user_id"]}, {"$set": {"picture": f"data:image/jpeg;base64,{image}"}})
    updated = await db.users.find_one({"user_id": user["user_id"]}, {"_id": 0, "password_hash": 0})
    return public_user(updated)


class TargetsIn(BaseModel):
    calories: int = Field(ge=1000, le=6000)
    protein_g: int = Field(ge=20, le=400)
    carbs_g: int = Field(ge=20, le=800)
    fat_g: int = Field(ge=20, le=300)
    water_ml: int = Field(ge=500, le=6000)


@api.put("/targets")
async def update_targets(body: TargetsIn, user: dict = Depends(current_user)):
    t = {**(user.get("targets") or {}), **body.model_dump(), "custom": True}
    await db.users.update_one({"user_id": user["user_id"]}, {"$set": {"targets": t}})
    return t


class LangIn(BaseModel):
    language: str


@api.put("/language")
async def set_language(body: LangIn, user: dict = Depends(current_user)):
    if body.language not in ("az", "ru", "en", "es", "fr", "de", "it", "tr", "ar", "pl"):
        raise HTTPException(400, "Unsupported language")
    await db.users.update_one({"user_id": user["user_id"]}, {"$set": {"language": body.language, "profile.language": body.language}})
    return {"language": body.language}


# ---------------- Foods ----------------
FOOD_FIELDS = {"_id": 0, "image_url": 0}


@api.get("/foods")
async def search_foods(q: str = "", category: str = "", user: dict = Depends(current_user)):
    flt: dict = {"status": "approved"}
    if category:
        flt.update({"low_calorie": {"kcal": {"$lte": 100}}, "high_protein": {"protein": {"$gte": 15}}, "high_calorie": {"kcal": {"$gte": 300}}}.get(category, {"category": category}))
    if q.strip():
        rx = {"$regex": re.escape(q.strip()), "$options": "i"}
        flt["$or"] = [{"name_az": rx}, {"name_ru": rx}, {"name_en": rx}]
    recipe_ids = [r["id"] async for r in db.recipes.find({}, {"_id": 0, "id": 1})]
    non_recipe = {"id": {"$nin": recipe_ids, "$not": re.compile(r"^rcp_")}}
    flt.update(non_recipe)
    foods = await db.foods.find(flt, FOOD_FIELDS).limit(60).to_list(60)
    own_filter = {**{k: v for k, v in flt.items() if k not in ("status", "id")}, "status": "private", "owner_id": user["user_id"], **non_recipe}
    own = await db.foods.find(own_filter, FOOD_FIELDS).limit(20).to_list(20)
    favs = {f["food_id"] async for f in db.favourites.find({"user_id": user["user_id"]}, {"_id": 0, "food_id": 1})}
    out = own + foods
    for f in out:
        f["favourite"] = f["id"] in favs
    return out


class FoodIn(BaseModel):
    name_az: str
    name_ru: str = ""
    name_en: str = ""
    category: str = "other"
    kcal: float = Field(ge=0, le=900)
    protein: float = Field(ge=0, le=100)
    carbs: float = Field(ge=0, le=100)
    fat: float = Field(ge=0, le=100)
    fibre: float = 0
    sugar: float = 0
    serving_g: float = 100
    allergens: List[str] = []
    ingredients: str = ""
    barcode: Optional[str] = None
    brand: str = ""


@api.post("/foods")
async def create_food(body: FoodIn, user: dict = Depends(current_user)):
    doc = {**body.model_dump(), "id": new_id(), "owner_id": user["user_id"], "status": "private",
           "source": "user", "verified": False, "created_at": now().isoformat()}
    doc["name_ru"] = doc["name_ru"] or doc["name_az"]
    doc["name_en"] = doc["name_en"] or doc["name_az"]
    await db.foods.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.post("/foods/submit")
async def submit_food(body: FoodIn, user: dict = Depends(current_user)):
    doc = {**body.model_dump(), "id": new_id(), "owner_id": user["user_id"], "status": "pending",
           "source": "user_submission", "verified": False, "created_at": now().isoformat()}
    await db.foods.insert_one(doc)
    return {"ok": True, "id": doc["id"]}


@api.post("/favourites/{food_id}")
async def toggle_fav(food_id: str, user: dict = Depends(current_user)):
    existing = await db.favourites.find_one({"user_id": user["user_id"], "food_id": food_id})
    if existing:
        await db.favourites.delete_one({"_id": existing["_id"]})
        return {"favourite": False}
    if not await db.foods.find_one({"id": food_id}) and not await db.recipes.find_one({"id": food_id}):
        raise HTTPException(404, "Food not found")
    await db.favourites.insert_one({"user_id": user["user_id"], "food_id": food_id, "created_at": now().isoformat()})
    return {"favourite": True}


@api.get("/favourites")
async def list_favs(user: dict = Depends(current_user)):
    ids = [f["food_id"] async for f in db.favourites.find({"user_id": user["user_id"]})]
    return await db.foods.find({"id": {"$in": ids}}, FOOD_FIELDS).to_list(200)


@api.get("/barcode/{code}")
async def barcode(code: str, user: dict = Depends(current_user)):
    if not re.fullmatch(r"\d{8,14}", code):
        raise HTTPException(400, "Invalid barcode")
    local = await db.foods.find_one({"barcode": code, "status": {"$in": ["approved", "private"]}}, FOOD_FIELDS)
    if local:
        return {"found": True, "food": local}
    try:
        async with httpx.AsyncClient(timeout=12, headers={"User-Agent": "NushAI/1.0 (support@nush.az)"}) as c:
            r = await c.get(f"https://world.openfoodfacts.org/api/v2/product/{code}.json",
            params={"fields": "product_name,brands,nutriments,ingredients_text,allergens_tags,serving_size,serving_quantity"})
        data = r.json() if r.status_code == 200 else {}
    except Exception as e:
        logger.warning("OFF lookup failed: %s", e)
        raise HTTPException(503, "Product database unavailable")
    p = data.get("product")
    if data.get("status") != 1 or not p:
        return {"found": False}
    n = p.get("nutriments", {})
    name = p.get("product_name") or code
    food = {"id": f"off_{code}", "name_az": name, "name_ru": name, "name_en": name, "brand": p.get("brands", ""),
            "category": "packaged", "kcal": round(float(n.get("energy-kcal_100g") or 0), 1),
            "protein": round(float(n.get("proteins_100g") or 0), 1), "carbs": round(float(n.get("carbohydrates_100g") or 0), 1),
            "fat": round(float(n.get("fat_100g") or 0), 1), "fibre": round(float(n.get("fiber_100g") or 0), 1),
            "sugar": round(float(n.get("sugars_100g") or 0), 1), "serving_g": float(p.get("serving_quantity") or 100),
            "ingredients": p.get("ingredients_text", ""), "allergens": [a.split(":")[-1] for a in p.get("allergens_tags", [])],
            "barcode": code, "source": "Open Food Facts", "verified": False, "status": "approved"}
    return {"found": True, "food": food}


# ---------------- Diary ----------------
class MealIn(BaseModel):
    date: str
    meal_type: str = Field(pattern="^(breakfast|lunch|dinner|snack)$")
    name: str
    name_az: str = ""
    name_ru: str = ""
    name_en: str = ""
    ingredients: str = Field(default="", max_length=1000)
    grams: float = Field(gt=0, le=5000)
    kcal: float = Field(ge=0, le=10000)
    protein: float = Field(ge=0)
    carbs: float = Field(ge=0)
    fat: float = Field(ge=0)
    fibre: float = 0
    sugar: float = 0
    food_id: Optional[str] = None
    recipe_id: Optional[str] = None
    source: str = "manual"
    category: Optional[str] = None
    client_id: Optional[str] = None


@api.post("/meals")
async def add_meal(body: MealIn, user: dict = Depends(current_user)):
    if body.client_id:
        dup = await db.meals.find_one({"user_id": user["user_id"], "client_id": body.client_id}, {"_id": 0})
        if dup:
            return dup
    doc = {**body.model_dump(), "id": new_id(), "user_id": user["user_id"], "created_at": now().isoformat()}
    await db.meals.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.get("/meals/{meal_id}")
async def get_meal(meal_id: str, user: dict = Depends(current_user)):
    meal = await db.meals.find_one({"id": meal_id, "user_id": user["user_id"]}, {"_id": 0})
    if not meal:
        raise HTTPException(404, "Meal not found")
    return meal


@api.put("/meals/{meal_id}")
async def edit_meal(meal_id: str, body: MealIn, user: dict = Depends(current_user)):
    data = body.model_dump(exclude={"client_id"})
    r = await db.meals.update_one({"id": meal_id, "user_id": user["user_id"]}, {"$set": data})
    if not r.matched_count:
        raise HTTPException(404, "Meal not found")
    return await db.meals.find_one({"id": meal_id}, {"_id": 0})


@api.delete("/meals/{meal_id}")
async def delete_meal(meal_id: str, user: dict = Depends(current_user)):
    r = await db.meals.delete_one({"id": meal_id, "user_id": user["user_id"]})
    if not r.deleted_count:
        raise HTTPException(404, "Meal not found")
    return {"ok": True}


class MealEstimateIn(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    ingredients: str = Field(default="", max_length=1000)
    grams: float = Field(gt=0, le=5000)


class MealNutritionEstimate(BaseModel):
    name_az: str = Field(min_length=1, max_length=160)
    name_ru: str = Field(min_length=1, max_length=160)
    name_en: str = Field(min_length=1, max_length=160)
    kcal: float = Field(ge=0, le=10000)
    protein: float = Field(ge=0, le=500)
    carbs: float = Field(ge=0, le=1000)
    fat: float = Field(ge=0, le=500)
    fibre: float = Field(default=0, ge=0, le=500)
    confidence: float = Field(ge=0, le=1)
    note: str = Field(default="", max_length=240)


MEAL_ESTIMATE_PROMPT = """You estimate nutrition for a prepared meal using ingredient composition and standard nutrition references.
Estimate the TOTAL values for the user's full portion weight, not per 100 g. If exact ingredient weights are given, use them. If they are missing, make a reasonable typical recipe estimate and lower confidence. Account for cooking oil, sauces and dairy when mentioned. Never claim the estimate is exact.
Return ONLY JSON with keys: name_az, name_ru, name_en, kcal, protein, carbs, fat, fibre, confidence (0 to 1), note (short, in {lang}). Macros and calories refer to the complete {grams} g portion. Use natural localized food names in Azerbaijani Latin, Russian, and English."""


@api.post("/ai/estimate-meal")
async def ai_estimate_meal(body: MealEstimateIn, user: dict = Depends(current_user)):
    date = today_baku()
    used = await db.ai_estimates.count_documents({"user_id": user["user_id"], "date": date})
    if used >= 20:
        raise HTTPException(429, "Daily meal estimate limit reached")
    lang = LANG_NAME.get(user.get("language", "az"), "Azerbaijani")
    prompt = (f"Dish: {body.name.strip()}\n" f"Ingredients and preparation notes: {body.ingredients.strip() or 'not provided'}\n"
              f"Portion weight: {body.grams:g} g\n" f"Response language for note: {lang}\n" + LANG_INSTRUCTIONS[lang])
    try:
        raw = await llm(MEAL_ESTIMATE_PROMPT.format(lang=lang, grams=f"{body.grams:g}"), prompt, f"meal_estimate_{new_id()}")
        result = MealNutritionEstimate(**extract_json(raw)).model_dump()
    except (ValidationError, ValueError, json.JSONDecodeError) as e:
        logger.warning("meal estimate returned invalid data: %s", str(e)[:160])
        raise HTTPException(503, "Could not estimate meal. Please try again")
    except Exception:
        logger.warning("meal estimate service unavailable")
        raise HTTPException(503, "Meal estimate is temporarily unavailable")
    await db.ai_estimates.insert_one({"user_id": user["user_id"], "date": date, "created_at": now().isoformat()})
    return result


@api.get("/diary")
async def diary(date: Optional[str] = None, user: dict = Depends(current_user)):
    date = date or today_baku()
    uid = user["user_id"]
    meals = await db.meals.find({"user_id": uid, "date": date}, {"_id": 0}).sort("created_at", 1).to_list(200)
    food_ids = {m["food_id"] for m in meals if m.get("food_id")}
    names = {n for m in meals for n in (m.get("name"), m.get("name_az"), m.get("name_ru"), m.get("name_en")) if n}
    food_query = []
    if food_ids:
        food_query.append({"id": {"$in": list(food_ids)}})
    if names:
        food_query.extend({f"name_{language}": {"$in": list(names)}} for language in ("az", "ru", "en"))
    foods = [f async for f in db.foods.find({"$or": food_query}, {"_id": 0, "id": 1, "name_az": 1, "name_ru": 1, "name_en": 1, "category": 1})] if food_query else []
    food_names = {f["id"]: f for f in foods}
    recipe_query = []
    recipe_ids = {m["recipe_id"] for m in meals if m.get("recipe_id")}
    if recipe_ids:
        recipe_query.append({"id": {"$in": list(recipe_ids)}})
    if names:
        recipe_query.extend({f"title_{language}": {"$in": list(names)}} for language in ("az", "ru", "en"))
    recipes = [r async for r in db.recipes.find({"$or": recipe_query}, {"_id": 0, "id": 1, "title_az": 1, "title_ru": 1, "title_en": 1})] if recipe_query else []
    recipe_names = {r["id"]: r for r in recipes}
    for meal in meals:
        original_names = (meal.get("name"), meal.get("name_az"), meal.get("name_ru"), meal.get("name_en"))
        food = food_names.get(meal.get("food_id")) or next((f for f in foods if any(n and n in (f.get("name_az"), f.get("name_ru"), f.get("name_en")) for n in original_names)), None)
        if food:
            meal.setdefault("category", food.get("category"))
        localized = food
        localized = localized or recipe_names.get(meal.get("recipe_id")) or next((r for r in recipes if any(n and n in (r.get("title_az"), r.get("title_ru"), r.get("title_en")) for n in original_names)), None)
        matching_prefix = "name_" if localized and localized.get("name_az") else "title_"
        is_untranslated = len({n for n in original_names if n}) == 1
        for language in ("az", "ru", "en"):
            stored = meal.get(f"name_{language}")
            meal[f"name_{language}"] = (localized or {}).get(f"{matching_prefix}{language}") if is_untranslated and localized else stored or (localized or {}).get(f"{matching_prefix}{language}") or meal["name"]
    totals = {k: round(sum(m.get(k, 0) for m in meals), 1) for k in ("kcal", "protein", "carbs", "fat", "fibre")}
    water = sum([w["ml"] async for w in db.water_logs.find({"user_id": uid, "date": date})])
    acts = await db.activity_logs.find({"user_id": uid, "date": date}, {"_id": 0}).to_list(50)
    lw = await db.weight_logs.find_one({"user_id": uid}, {"_id": 0}, sort=[("date", -1), ("created_at", -1)])
    return {"date": date, "meals": meals, "totals": totals, "water_ml": water, "activities": acts,
            "current_weight": lw["weight_kg"] if lw else None, "targets": user.get("targets")}


@api.get("/nutrition-score")
async def nutrition_score(date: Optional[str] = None, user: dict = Depends(current_user)):
    """Return a deterministic nutrition score for the selected day.

    The score is intentionally calculated from logged data so the Home card is
    useful before an AI provider is configured, and remains explainable.
    """
    date = date or today_baku()
    uid = user["user_id"]
    meals = await db.meals.find({"user_id": uid, "date": date}, {"_id": 0}).to_list(500)
    totals = {key: round(sum(float(meal.get(key, 0) or 0) for meal in meals), 1)
              for key in ("kcal", "protein", "carbs", "fat", "fibre")}
    meal_text = " ".join(str(meal.get(key, "")) for meal in meals for key in ("name", "name_az", "name_ru", "name_en", "category")).lower()
    vegetables = sum(1 for word in ("vegetable", "vegetables", "овощ", "овощи", "tərəvəz", "broccoli", "salad") if word in meal_text)
    fruits = sum(1 for word in ("fruit", "fruits", "фрукт", "фрукты", "meyvə", "apple", "banana", "berry") if word in meal_text)
    processed = sum(1 for word in ("processed", "fast food", "чипс", "колбас", "сосиск", "фастфуд", "şirniyyat") if word in meal_text)
    targets = user.get("targets") or {}
    calorie_target = max(float(targets.get("calories") or 2000), 1)
    protein_target = max(float(targets.get("protein_g") or 120), 1)
    logged = len(meals) > 0
    kcal_score = min(100, (totals["kcal"] / calorie_target) * 100) if logged else 0
    protein_score = min(100, (totals["protein"] / protein_target) * 100) if logged else 0
    fibre_score = min(100, (totals["fibre"] / 25) * 100) if logged else 0
    meal_variety = min(100, len({str(meal.get("meal_type") or meal.get("name")) for meal in meals}) * 25)
    produce_score = min(100, (vegetables * 30 + fruits * 20))
    processed_penalty = min(35, processed * 12)
    score = round(kcal_score * 0.25 + protein_score * 0.25 + fibre_score * 0.15 + produce_score * 0.20 + meal_variety * 0.15 - processed_penalty)
    score = max(0, min(100, score))
    grade = "Excellent" if score >= 85 else "Good" if score >= 70 else "Needs attention" if score >= 45 else "Start logging"
    contributors = []
    if totals["protein"] >= protein_target * 0.8:
        contributors.append("Protein target is on track")
    else:
        contributors.append("Add a protein-rich food")
    if totals["fibre"] >= 20:
        contributors.append("Fibre target is helping your score")
    else:
        contributors.append("Add vegetables, fruit or whole grains")
    if processed:
        contributors.append("Processed foods reduced today's score")
    if len(meals) >= 3:
        contributors.append("Meals are spread across the day")
    elif logged:
        contributors.append("Log more meals for a clearer score")
    return {"date": date, "score": score, "grade": grade, "totals": totals,
            "breakdown": [
                {"key": "calories", "label": "Calories", "value": round(kcal_score), "target": 100},
                {"key": "protein", "label": "Protein", "value": round(protein_score), "target": 100},
                {"key": "fibre", "label": "Fibre", "value": round(fibre_score), "target": 100},
                {"key": "vegetables", "label": "Vegetables", "value": min(100, vegetables * 30), "target": 100},
                {"key": "fruits", "label": "Fruits", "value": min(100, fruits * 20), "target": 100},
                {"key": "processed", "label": "Processed food", "value": max(0, 100 - processed_penalty), "target": 100},
                {"key": "variety", "label": "Variety", "value": round(meal_variety), "target": 100},
            ], "contributors": contributors}


@api.get("/weekly")
async def weekly(user: dict = Depends(current_user)):
    end = datetime.strptime(today_baku(), "%Y-%m-%d")
    days = [(end - timedelta(days=i)).strftime("%Y-%m-%d") for i in range(6, -1, -1)]
    agg = db.meals.aggregate([{"$match": {"user_id": user["user_id"], "date": {"$in": days}}},
                              {"$group": {"_id": "$date", "kcal": {"$sum": "$kcal"}}}])
    m = {a["_id"]: round(a["kcal"]) async for a in agg}
    rows = await db.activity_logs.find({"user_id": user["user_id"], "date": {"$in": days}},
                                       {"_id": 0, "date": 1, "minutes": 1, "steps": 1, "kcal_estimate": 1, "distance_km": 1}).to_list(2000)
    activity = {d: {"activity_minutes": 0, "steps": 0, "activity_kcal": 0, "distance_km": 0.0} for d in days}
    for row in rows:
        day = activity[row["date"]]
        day["activity_minutes"] += row.get("minutes") or 0
        day["steps"] += row.get("steps") or 0
        day["activity_kcal"] += row.get("kcal_estimate") or 0
        day["distance_km"] += row.get("distance_km") or 0
    return [{"date": d, "kcal": m.get(d, 0), **{**activity[d], "distance_km": round(activity[d]["distance_km"], 1)}} for d in days]


@api.get("/streak")
async def activity_streak(user: dict = Depends(current_user)):
    uid = user["user_id"]
    sources = [db.meals, db.activity_logs, db.weight_logs, db.food_scans]
    dates: set[str] = set()
    for collection in sources:
        rows = await collection.find({"user_id": uid}, {"_id": 0, "date": 1}).to_list(400)
        dates.update(row["date"] for row in rows if row.get("date"))
    checkins = await db.daily_checkins.find({"user_id": uid}, {"_id": 0, "date": 1}).to_list(400)
    dates.update(row["date"] for row in checkins if row.get("date"))
    today = datetime.strptime(today_baku(), "%Y-%m-%d")
    current = 0
    cursor = today
    while cursor.strftime("%Y-%m-%d") in dates:
        current += 1
        cursor -= timedelta(days=1)
    longest = 0
    run = 0
    for i in range(365, -1, -1):
        if (today - timedelta(days=i)).strftime("%Y-%m-%d") in dates:
            run += 1
            longest = max(longest, run)
        else:
            run = 0
    recent = [(today - timedelta(days=i)).strftime("%Y-%m-%d") in dates for i in range(6, -1, -1)]
    return {"current": current, "longest": longest, "recent": recent}


@api.post("/checkin")
async def daily_checkin(user: dict = Depends(current_user)):
    date = today_baku()
    await db.daily_checkins.update_one({"user_id": user["user_id"], "date": date},
                                      {"$setOnInsert": {"user_id": user["user_id"], "date": date}}, upsert=True)
    return {"date": date, "ok": True}


@api.get("/weekly-report")
async def weekly_report(user: dict = Depends(current_user)):
    uid = user["user_id"]
    end = datetime.strptime(today_baku(), "%Y-%m-%d")
    start = end - timedelta(days=end.weekday())
    previous_start, previous_end = start - timedelta(days=7), end - timedelta(days=7)
    current_dates = [(start + timedelta(days=i)).strftime("%Y-%m-%d") for i in range((end - start).days + 1)]
    previous_dates = [(previous_start + timedelta(days=i)).strftime("%Y-%m-%d") for i in range((previous_end - previous_start).days + 1)]

    async def summarize(days: list[str]):
        meals = await db.meals.find({"user_id": uid, "date": {"$in": days}}, {"_id": 0, "date": 1, "kcal": 1, "protein": 1}).to_list(5000)
        water = await db.water_logs.find({"user_id": uid, "date": {"$in": days}}, {"_id": 0, "date": 1, "ml": 1}).to_list(5000)
        activity = await db.activity_logs.find({"user_id": uid, "date": {"$in": days}}, {"_id": 0, "date": 1, "steps": 1, "minutes": 1, "kcal_estimate": 1, "distance_km": 1}).to_list(5000)
        meal_days = {m["date"] for m in meals}
        return {"days": len(days), "meal_days": len(meal_days), "kcal": round(sum(float(m.get("kcal") or 0) for m in meals)),
                "protein": round(sum(float(m.get("protein") or 0) for m in meals)),
                "water_ml": round(sum(float(w.get("ml") or 0) for w in water)),
                "steps": round(sum(float(a.get("steps") or 0) for a in activity)), "activity_minutes": round(sum(float(a.get("minutes") or 0) for a in activity)),
                "activity_kcal": round(sum(float(a.get("kcal_estimate") or 0) for a in activity)),
                "distance_km": round(sum(float(a.get("distance_km") or 0) for a in activity), 1),
                "active_days": len({a["date"] for a in activity}), "active_sessions": len(activity)}

    current_summary, previous_summary = await summarize(current_dates), await summarize(previous_dates)
    latest_weight = await db.weight_logs.find_one({"user_id": uid}, {"_id": 0, "weight_kg": 1, "date": 1}, sort=[("date", -1)])
    elapsed = len(current_dates)
    current_summary["steps_avg"] = round(current_summary["steps"] / elapsed)
    previous_summary["steps_avg"] = round(previous_summary["steps"] / elapsed)
    current_summary["kcal_avg"] = round(current_summary["kcal"] / max(current_summary["meal_days"], 1))
    previous_summary["kcal_avg"] = round(previous_summary["kcal"] / max(previous_summary["meal_days"], 1))
    return {"start": current_dates[0], "end": current_dates[-1], "previous_start": previous_dates[0],
            "previous_end": previous_dates[-1], "elapsed": elapsed, "current": current_summary,
            "previous": previous_summary, "weight": latest_weight}


@api.get("/calendar")
async def calendar_stats(year: Optional[int] = None, month: Optional[int] = None, user: dict = Depends(current_user)):
    now_baku = datetime.strptime(today_baku(), "%Y-%m-%d")
    y, m = year or now_baku.year, month or now_baku.month
    start = datetime(y, m, 1)
    end = datetime(y + (m == 12), 1 if m == 12 else m + 1, 1)
    days = [(start + timedelta(days=i)).strftime("%Y-%m-%d") for i in range((end - start).days)]
    uid = user["user_id"]
    meal_rows = await db.meals.find({"user_id": uid, "date": {"$in": days}}, {"_id": 0, "date": 1, "kcal": 1}).to_list(2000)
    activity_rows = await db.activity_logs.find({"user_id": uid, "date": {"$in": days}}, {"_id": 0, "date": 1, "steps": 1, "minutes": 1}).to_list(2000)
    water_rows = await db.water_logs.find({"user_id": uid, "date": {"$in": days}}, {"_id": 0, "date": 1, "ml": 1}).to_list(2000)
    out = {d: {"kcal": 0, "steps": 0, "minutes": 0, "water_ml": 0, "logged": False} for d in days}
    for row in meal_rows:
        out[row["date"]]["kcal"] += row.get("kcal", 0)
        out[row["date"]]["logged"] = True
    for row in activity_rows:
        out[row["date"]]["steps"] += row.get("steps", 0)
        out[row["date"]]["minutes"] += row.get("minutes", 0)
        out[row["date"]]["logged"] = True
    for row in water_rows:
        out[row["date"]]["water_ml"] += row.get("ml", 0)
        out[row["date"]]["logged"] = True
    return [{"date": d, **out[d]} for d in days]


class WaterIn(BaseModel):
    ml: int = Field(ge=-2000, le=3000)
    date: Optional[str] = None


@api.post("/water")
async def add_water(body: WaterIn, user: dict = Depends(current_user)):
    await db.water_logs.insert_one({"id": new_id(), "user_id": user["user_id"], "date": body.date or today_baku(), "ml": body.ml, "created_at": now().isoformat()})
    return {"ok": True}


class ActivityIn(BaseModel):
    type: str
    minutes: int = Field(ge=0, le=1440)
    steps: int = Field(default=0, ge=0, le=100000)
    distance_km: Optional[float] = Field(default=None, ge=0, le=1000)
    speed_kmh: Optional[float] = Field(default=None, ge=0, le=100)
    incline_pct: Optional[float] = Field(default=None, ge=0, le=40)
    date: Optional[str] = None
    client_id: Optional[str] = Field(default=None, min_length=8, max_length=100)


MET = {"walking": 3.5, "running": 9.8, "cycling": 7.5, "swimming": 7.0, "gym": 5.0, "other": 4.0, "steps": 0}


@api.post("/activity")
async def add_activity(body: ActivityIn, user: dict = Depends(current_user)):
    w = (user.get("profile") or {}).get("weight_kg", 70)
    met = MET.get(body.type, 4)
    if body.type == "cycling" and body.distance_km and body.minutes:
        speed_kmh = body.distance_km * 60 / body.minutes
        met = 4 if speed_kmh < 16 else 6 if speed_kmh < 19 else 8 if speed_kmh < 22 else 10 if speed_kmh < 26 else 12
    elif body.type == "swimming" and body.distance_km and body.minutes:
        speed_m_min = body.distance_km * 1000 / body.minutes
        met = 6 if speed_m_min < 20 else 8 if speed_m_min < 30 else 10
    elif body.type == "running" and body.speed_kmh:
        met = 6 if body.speed_kmh < 8 else 8.3 if body.speed_kmh < 10 else 10.5 if body.speed_kmh < 13 else 12.8
        met += min(body.incline_pct or 0, 10) * 0.15
    kcal = round(met * w * body.minutes / 60 + body.steps * 0.04)
    doc = {**body.model_dump(exclude={"client_id"}), "date": body.date or today_baku(), "id": new_id(), "user_id": user["user_id"],
           "kcal_estimate": kcal, "created_at": now().isoformat()}
    if body.client_id:
        await db.activity_logs.update_one({"user_id": user["user_id"], "client_id": body.client_id},
                                          {"$setOnInsert": {**doc, "client_id": body.client_id}}, upsert=True)
        doc = await db.activity_logs.find_one({"user_id": user["user_id"], "client_id": body.client_id}, {"_id": 0})
    else:
        await db.activity_logs.insert_one(doc)
        doc.pop("_id", None)
    return doc


@api.delete("/activity/{aid}")
async def del_activity(aid: str, user: dict = Depends(current_user)):
    await db.activity_logs.delete_one({"id": aid, "user_id": user["user_id"]})
    return {"ok": True}


class WeightIn(BaseModel):
    weight_kg: float = Field(ge=30, le=300)
    date: Optional[str] = None
    waist_cm: Optional[float] = None
    hips_cm: Optional[float] = None
    chest_cm: Optional[float] = None


@api.post("/weight")
async def add_weight(body: WeightIn, user: dict = Depends(current_user)):
    date = body.date or today_baku()
    doc = {**body.model_dump(), "date": date, "user_id": user["user_id"], "created_at": now().isoformat()}
    await db.weight_logs.update_one({"user_id": user["user_id"], "date": date}, {"$set": doc, "$setOnInsert": {"id": new_id()}}, upsert=True)
    await db.users.update_one({"user_id": user["user_id"]}, {"$set": {"profile.weight_kg": body.weight_kg}})
    return {"ok": True}


@api.get("/weight")
async def weights(user: dict = Depends(current_user)):
    limit = 365
    logs = await db.weight_logs.find({"user_id": user["user_id"]}, {"_id": 0}).sort("date", -1).limit(limit).to_list(limit)
    logs.reverse()
    p = user.get("profile") or {}
    start = p.get("start_weight_kg") or (logs[0]["weight_kg"] if logs else p.get("weight_kg"))
    current = logs[-1]["weight_kg"] if logs else p.get("weight_kg")
    target = p.get("target_weight_kg")
    pct = 0
    if start and target and start != target:
        pct = max(0, min(100, round((start - current) / (start - target) * 100)))
    last7 = [l["weight_kg"] for l in logs[-7:]]
    return {"logs": logs, "start": start, "current": current, "target": target, "progress_pct": pct,
            "weekly_avg": round(sum(last7) / len(last7), 1) if last7 else None}


# ---------------- Subscription (MOCK purchase flow) ----------------
DEFAULT_SUB_CONFIG = {"key": "subscription", "free_daily_scans": 3, "premium_daily_scans": 30, "free_chat_daily": 5, "premium_chat_daily": 100}


async def sub_config() -> dict:
    return await db.config.find_one({"key": "subscription"}, {"_id": 0}) or DEFAULT_SUB_CONFIG


@api.get("/subscription")
async def get_subscription(user: dict = Depends(current_user)):
    # Paid status is verified client-side by RevenueCat entitlements; backend only reports usage + configurable free-tier limits.
    cfg = await sub_config()
    used = await db.food_scans.count_documents({"user_id": user["user_id"], "date": today_baku(), "status": "ok"})
    chats = await db.ai_messages.count_documents({"user_id": user["user_id"], "role": "user", "date": today_baku()})
    return {"config": cfg, "scans_used_today": used, "chats_used_today": chats, "boost_until": user.get("boost_until")}


# ---------------- AI ----------------
LANG_NAME = {"az": "Azerbaijani", "ru": "Russian", "en": "English", "es": "Spanish", "fr": "French", "de": "German", "it": "Italian", "tr": "Turkish", "ar": "Arabic", "pl": "Polish"}
LANG_INSTRUCTIONS = {
    "Azerbaijani": "Write in natural Azerbaijani using the Latin alphabet. Keep ə, ı, ö, ü, ş, ç, ğ correct. Do not switch to Turkish, Russian or English unless the user asks.",
    "Russian": "Write naturally in Russian.",
    "English": "Write naturally in English.",
    "Spanish": "Write naturally in Spanish.", "French": "Write naturally in French.", "German": "Write naturally in German.",
    "Italian": "Write naturally in Italian.", "Turkish": "Write naturally in Turkish.", "Arabic": "Write naturally in Arabic.", "Polish": "Write naturally in Polish.",
}


async def llm(system: str, text: str, session: str, image_b64: Optional[str] = None) -> str:
    if not NVIDIA_API_KEY:
        raise RuntimeError("NVIDIA_API_KEY is not configured")
    content: list[dict] = [{"type": "text", "text": text}]
    if image_b64:
        content.append({
            "type": "image_url",
            "image_url": {"url": f"data:image/jpeg;base64,{image_b64}"},
        })
    client = AsyncOpenAI(
        api_key=NVIDIA_API_KEY,
        base_url=NVIDIA_BASE_URL,
        timeout=NVIDIA_TIMEOUT_SECONDS,
        max_retries=1,
    )
    try:
        response = await client.chat.completions.create(
            model=NVIDIA_VISION_MODEL if image_b64 else NVIDIA_CHAT_MODEL,
            messages=[
                {"role": "system", "content": system},
                {"role": "user", "content": content},
            ],
            temperature=0.15,
            max_tokens=4096,
        )
        return response.choices[0].message.content or ""
    finally:
        await client.close()


def extract_json(text: str):
    m = re.search(r"```(?:json)?\s*(.*?)```", text, re.S)
    raw = m.group(1) if m else text
    start = min([i for i in (raw.find("{"), raw.find("[")) if i >= 0], default=0)
    return json.loads(raw[start:raw.rfind("}" if raw[start] == "{" else "]") + 1])


class ScanItem(BaseModel):
    name: str
    grams: float
    kcal: float


class ScanResult(BaseModel):
    food_name: str
    food_name_az: str
    food_name_ru: str
    food_name_en: str
    ingredients: List[ScanItem] = []
    cooking_method: str = ""
    estimated_weight_g: float = Field(ge=0, le=5000)
    calories_kcal: float = Field(ge=0, le=10000)
    protein_g: float = Field(ge=0)
    carbohydrates_g: float = Field(ge=0)
    fat_g: float = Field(ge=0)
    fibre_g: float = Field(default=0, ge=0)
    sugar_g: float = Field(default=0, ge=0)
    allergens: List[str] = []
    confidence_score: float = Field(ge=0, le=1)
    estimation_notes: str = ""
    clarification_question: str = ""
    is_food: bool = True


SCAN_PROMPT = """You are a nutrition estimation engine specialised in Azerbaijani cuisine (şah plov, toyuq plovu, səbzi plov, dolma, yarpaq dolması, badımcan dolması, düşbərə, qutab, piti, dovğa, bozbaş, lülə kabab, tikə kabab, çoban salatı, mərci şorbası, xaş, kükü, lavaş, paxlava, şəkərbura, qoğal) as well as international, fast food, desserts, fruits, vegetables, packaged foods and drinks.
Analyse the photo. Identify the dish and visible ingredients, estimate portion weight and cooking method, then estimate nutrition from ingredient composition (standard nutrient references such as USDA), not a fixed value. These are visual ESTIMATES, never exact.
Return ONLY JSON with keys: food_name, food_name_az, food_name_ru, food_name_en, ingredients (list of {name, grams, kcal}), cooking_method, estimated_weight_g, calories_kcal, protein_g, carbohydrates_g, fat_g, fibre_g, sugar_g, allergens (list from: nuts, dairy, eggs, gluten, fish, shellfish, soy, sesame), confidence_score (0-1), estimation_notes (short, in {lang}), clarification_question (in {lang}; non-empty only if confidence < 0.6), is_food (false if no food visible).
food_name and ingredient names in {lang}."""


class ScanIn(BaseModel):
    image_base64: str
    hint: str = ""


@api.post("/ai/scan")
async def ai_scan(body: ScanIn, user: dict = Depends(current_user)):
    cfg = await sub_config()
    limit = cfg["premium_daily_scans"]  # hard abuse cap; free-tier limit enforced in app via entitlement
    used = await db.food_scans.count_documents({"user_id": user["user_id"], "date": today_baku(), "status": "ok"})
    if used >= limit:
        raise HTTPException(429, "SCAN_LIMIT")
    b64 = body.image_base64.split(",", 1)[-1]
    if len(b64) > 8_000_000 or len(b64) < 1000:
        raise HTTPException(400, "Invalid image size")
    lang = LANG_NAME.get(user.get("language", "az"), "Azerbaijani")
    t0 = now()
    status, result, err = "ok", None, None
    try:
        text = await llm(SCAN_PROMPT.replace("{lang}", lang), f"Analyse this meal. User hint: {body.hint or 'none'}", f"scan_{new_id()}", b64)
        result = ScanResult(**extract_json(text)).model_dump()
    except (ValidationError, ValueError, json.JSONDecodeError) as e:
        status, err = "invalid_response", str(e)[:300]
    except Exception as e:
        status, err = "error", str(e)[:300]
    ms = int((now() - t0).total_seconds() * 1000)
    await db.food_scans.insert_one({"id": new_id(), "user_id": user["user_id"], "date": today_baku(), "status": status,
                                    "result": result, "error": err, "duration_ms": ms, "created_at": now().isoformat()})
    if status != "ok":
        logger.error("scan failed: %s", err)
        raise HTTPException(503, "AI analysis failed, please retry")
    return {**result, "needs_clarification": result["confidence_score"] < 0.6, "scans_left": limit - used - 1}


def diary_context(user: dict, d: dict) -> str:
    p = user.get("profile") or {}
    t = user.get("targets") or {}
    meals = "; ".join(f"{m['meal_type']}: {m['name']} {round(m['kcal'])}kcal" for m in d["meals"]) or "nothing logged yet"
    return (f"User: {p.get('name')}, {p.get('age')}y {p.get('gender')}, {p.get('height_cm')}cm, {p.get('weight_kg')}kg -> target {p.get('target_weight_kg')}kg, "
            f"goal {p.get('goal')}, activity {p.get('activity')}, diet {p.get('diet')}, allergies {p.get('allergies')}, cuisines {p.get('cuisines')}. "
            f"Daily targets: {t.get('calories')} kcal, P{t.get('protein_g')} C{t.get('carbs_g')} F{t.get('fat_g')}, water {t.get('water_ml')}ml. "
            f"Today ({d['date']}): eaten {d['totals']}, meals: {meals}, water {d['water_ml']}ml.")


class ChatIn(BaseModel):
    message: str = Field(min_length=1, max_length=2000)


@api.get("/ai/chat")
async def chat_history(user: dict = Depends(current_user)):
    return await db.ai_messages.find({"user_id": user["user_id"]}, {"_id": 0}).sort("created_at", 1).to_list(200)


@api.post("/ai/chat")
async def ai_chat(body: ChatIn, user: dict = Depends(current_user)):
    cfg = await sub_config()
    limit = cfg["premium_chat_daily"]
    used = await db.ai_messages.count_documents({"user_id": user["user_id"], "role": "user", "date": today_baku()})
    if used >= limit:
        raise HTTPException(429, "CHAT_LIMIT")
    d = await diary(None, user)
    hist = await db.ai_messages.find({"user_id": user["user_id"]}, {"_id": 0}).sort("created_at", -1).limit(10).to_list(10)
    hist_txt = "\n".join(f"{h['role']}: {h['content']}" for h in reversed(hist))
    lang = LANG_NAME.get(user.get("language", "az"), "Azerbaijani")
    system = (f"You are Nush, a friendly nutrition assistant for Azerbaijan. Reply in {lang}, concisely (max ~150 words), practical, using local foods/markets. "
              f"{LANG_INSTRUCTIONS[lang]} "
              "Give general nutrition education only — never medical diagnoses or treatment; suggest a doctor for medical issues. Never shame the user. "
              f"Context: {diary_context(user, d)}")
    try:
        reply = await llm(system, f"Conversation so far:\n{hist_txt}\n\nuser: {body.message}", f"chat_{user['user_id']}_{new_id()}")
    except Exception as e:
        logger.error("chat failed: %s", e)
        raise HTTPException(503, "AI assistant unavailable, please retry")
    ts = now()
    await db.ai_messages.insert_many([
        {"id": new_id(), "user_id": user["user_id"], "role": "user", "content": body.message, "date": today_baku(), "created_at": ts.isoformat()},
        {"id": new_id(), "user_id": user["user_id"], "role": "assistant", "content": reply, "date": today_baku(), "created_at": (ts + timedelta(milliseconds=1)).isoformat()}])
    return {"reply": reply}


@api.delete("/ai/chat")
async def clear_chat(user: dict = Depends(current_user)):
    await db.ai_messages.delete_many({"user_id": user["user_id"]})
    return {"ok": True}


WorkoutGroupName = Literal["full", "chest", "back", "shoulders", "arms", "legs", "core"]
WorkoutLevelName = Literal["beginner", "intermediate", "advanced"]


class WorkoutExerciseOut(BaseModel):
    exercise_id: Optional[str] = None
    has_photo: bool = False
    name: str = Field(min_length=1, max_length=120)
    group: WorkoutGroupName
    sets: int = Field(ge=1, le=5)
    reps: str = Field(min_length=1, max_length=40)
    set_type: Literal["straight", "superset", "drop"] = "straight"
    rest_seconds: int = Field(default=90, ge=0, le=600)
    weight_kg: float = Field(default=0, ge=0, le=1000)
    target_reps: Optional[int] = Field(default=None, ge=1, le=200)
    equipment: str = Field(default="Bodyweight", max_length=100)
    description: str = Field(default="", max_length=300)


class WorkoutProgramIn(BaseModel):
    level: WorkoutLevelName
    group: WorkoutGroupName
    days: int = Field(ge=2, le=5)
    name: str = Field(min_length=1, max_length=100)
    exercises: List[WorkoutExerciseOut] = Field(min_length=1, max_length=30)


class CustomExerciseIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    group: Literal["chest", "back", "shoulders", "arms", "legs", "core"]
    equipment: str = Field(default="", max_length=100)
    description: str = Field(default="", max_length=500)
    photo_data: Optional[str] = Field(default=None, max_length=2_500_000)


@api.get("/workouts/programs")
async def workout_programs(user: dict = Depends(current_user)):
    return await db.workout_programs.find({"user_id": user["user_id"]}, {"_id": 0}).sort("created_at", -1).to_list(100)


@api.post("/workouts/programs")
async def save_workout_program(body: WorkoutProgramIn, user: dict = Depends(current_user)):
    doc = {**body.model_dump(), "id": new_id(), "user_id": user["user_id"], "created_at": now().isoformat()}
    await db.workout_programs.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.delete("/workouts/programs/{program_id}")
async def delete_workout_program(program_id: str, user: dict = Depends(current_user)):
    result = await db.workout_programs.delete_one({"id": program_id, "user_id": user["user_id"]})
    if not result.deleted_count:
        raise HTTPException(404, "Workout program not found")
    return {"ok": True}


class WorkoutSetLogIn(BaseModel):
    program_id: str = Field(min_length=1, max_length=100)
    exercise_id: str = Field(min_length=1, max_length=100)
    exercise_name: str = Field(min_length=1, max_length=160)
    set_number: int = Field(ge=1, le=20)
    reps: int = Field(ge=0, le=500)
    weight_kg: float = Field(ge=0, le=1000)
    completed: bool = True


@api.post("/workouts/logs")
async def log_workout_set(body: WorkoutSetLogIn, user: dict = Depends(current_user)):
    doc = {**body.model_dump(), "id": new_id(), "user_id": user["user_id"], "date": today_baku(), "created_at": now().isoformat()}
    await db.workout_logs.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.get("/workouts/logs")
async def workout_logs(program_id: str = "", date: Optional[str] = None, user: dict = Depends(current_user)):
    query = {"user_id": user["user_id"]}
    if program_id:
        query["program_id"] = program_id
    if date:
        query["date"] = date
    return await db.workout_logs.find(query, {"_id": 0}).sort("created_at", 1).to_list(500)


@api.get("/workouts/exercises")
async def custom_workout_exercises(user: dict = Depends(current_user)):
    exercises = await db.workout_exercises.find({"user_id": user["user_id"]}, {"_id": 0}).sort("created_at", -1).to_list(200)
    photo_ids = {p["exercise_id"] async for p in db.exercise_photos.find({"user_id": user["user_id"], "exercise_id": {"$in": [e["id"] for e in exercises]}}, {"_id": 0, "exercise_id": 1})} if exercises else set()
    for exercise in exercises:
        exercise["has_photo"] = exercise["id"] in photo_ids
    return exercises


@api.post("/workouts/exercises")
async def save_custom_workout_exercise(body: CustomExerciseIn, user: dict = Depends(current_user)):
    data = body.model_dump()
    photo_data = data.pop("photo_data", None)
    doc = {**data, "id": new_id(), "user_id": user["user_id"], "created_at": now().isoformat()}
    await db.workout_exercises.insert_one(doc)
    if photo_data:
        await db.exercise_photos.insert_one({"exercise_id": doc["id"], "user_id": user["user_id"], "data_uri": f"data:image/jpeg;base64,{photo_data}"})
    doc.pop("_id", None)
    return doc


@api.get("/workouts/exercises/{exercise_id}/photo")
async def custom_workout_exercise_photo(exercise_id: str, user: dict = Depends(current_user)):
    photo = await db.exercise_photos.find_one({"exercise_id": exercise_id, "user_id": user["user_id"]}, {"_id": 0, "data_uri": 1})
    if not photo:
        raise HTTPException(404, "Workout exercise photo not found")
    return photo


@api.delete("/workouts/exercises/{exercise_id}")
async def delete_custom_workout_exercise(exercise_id: str, user: dict = Depends(current_user)):
    result = await db.workout_exercises.delete_one({"id": exercise_id, "user_id": user["user_id"]})
    if not result.deleted_count:
        raise HTTPException(404, "Workout exercise not found")
    await db.exercise_photos.delete_one({"exercise_id": exercise_id, "user_id": user["user_id"]})
    return {"ok": True}


class Ingredient(BaseModel):
    name: str
    qty: str
    category: str = "other"


class PlanMeal(BaseModel):
    meal_type: str
    title: str
    ingredients: List[Ingredient]
    instructions: str
    prep_min: int
    kcal: float
    protein: float
    carbs: float
    fat: float
    cost_azn: float = 0


PLAN_PROMPT = """Create ONE day of meals (breakfast, lunch, dinner, snack) for this user. Prioritise realistic Azerbaijani dishes and ingredients cheap and available in Azerbaijani supermarkets/bazaars (eggs, chicken, beef, fish, rice, buckwheat, bulgur, potatoes, lentils, beans, yoghurt, kefir, cottage cheese, seasonal vegetables, fruit). Respect allergies and diet strictly. Daily totals should be close to the calorie and macro targets.
Plan type: {ptype}. Budget: {budget}. Available ingredients: {avail}. Variety seed: day {day}.
All text in {lang}. Return ONLY JSON: {"meals":[{"meal_type":"breakfast|lunch|dinner|snack","title":"","ingredients":[{"name":"","qty":"120 g","category":"meat|dairy|vegetables|fruits|grains|other"}],"instructions":"short steps","prep_min":20,"kcal":0,"protein":0,"carbs":0,"fat":0,"cost_azn":0}]}"""


class PlanIn(BaseModel):
    plan_type: str = "balanced"
    days: int = Field(default=1, ge=1, le=7)
    budget: str = "moderate"
    available: str = ""     


async def gen_day(user: dict, body: PlanIn, day: int, only_type: Optional[str] = None) -> List[dict]:
    lang = LANG_NAME.get(user.get("language", "az"))
    prompt = PLAN_PROMPT.replace("{ptype}", body.plan_type).replace("{budget}", body.budget).replace("{avail}", body.available or "any").replace("{day}", str(day)).replace("{lang}", lang)
    if only_type:
        prompt += f"\nIMPORTANT: return only ONE meal of type {only_type} (about 1/4-1/3 of daily calories), different from usual."
    d = {"date": today_baku(), "totals": {}, "meals": [], "water_ml": 0}
    text = await llm(prompt, diary_context(user, d), f"plan_{new_id()}")
    data = extract_json(text)
    return [PlanMeal(**m).model_dump() for m in data["meals"]]


@api.post("/meal-plans")
async def create_plan(body: PlanIn, user: dict = Depends(current_user)):
    try:
        days = await asyncio.gather(*[gen_day(user, body, i + 1) for i in range(body.days)])
    except Exception as e:
        logger.error("plan failed: %s", e)
        raise HTTPException(503, "AI plan generation failed, please retry")
    doc = {"id": new_id(), "user_id": user["user_id"], **body.model_dump(),
        "plan": [{"day": i + 1, "meals": m} for i, m in enumerate(days)], "created_at": now().isoformat()}
    await db.meal_plans.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.get("/meal-plans/latest")
async def latest_plan(user: dict = Depends(current_user)):
    return await db.meal_plans.find_one({"user_id": user["user_id"]}, {"_id": 0}, sort=[("created_at", -1)])


class ReplaceIn(BaseModel):
    day_index: int
    meal_index: int


@api.post("/meal-plans/{plan_id}/replace")
async def replace_meal(plan_id: str, body: ReplaceIn, user: dict = Depends(current_user)):
    plan = await db.meal_plans.find_one({"id": plan_id, "user_id": user["user_id"]}, {"_id": 0})
    if not plan:
        raise HTTPException(404, "Plan not found")
    if body.day_index < 0 or body.meal_index < 0:
        raise HTTPException(400, "Invalid meal")
    try:
        old = plan["plan"][body.day_index]["meals"][body.meal_index]
    except (IndexError, KeyError):
        raise HTTPException(400, "Invalid meal")
    try:
        new = (await gen_day(user, PlanIn(**{k: plan[k] for k in ("plan_type", "budget", "available")}), body.day_index + 10, old["meal_type"]))[0]
    except Exception as e:
        logger.error("replace failed: %s", e)
        raise HTTPException(503, "AI generation failed, please retry")
    new["meal_type"] = old["meal_type"]
    plan["plan"][body.day_index]["meals"][body.meal_index] = new
    await db.meal_plans.update_one({"id": plan_id}, {"$set": {"plan": plan["plan"]}})
    return plan


@api.post("/shopping-lists/from-plan/{plan_id}")
async def shopping_from_plan(plan_id: str, user: dict = Depends(current_user)):
    plan = await db.meal_plans.find_one({"id": plan_id, "user_id": user["user_id"]}, {"_id": 0})
    if not plan:
        raise HTTPException(404, "Plan not found")
    items: dict = {}
    for day in plan["plan"]:
        for m in day["meals"]:
            for ing in m["ingredients"]:
                key = ing["name"].strip().lower()
                if key in items:
                    items[key]["qty"] += f" + {ing['qty']}"
                else:
                    items[key] = {"id": new_id(), "name": ing["name"].strip(), "qty": ing["qty"], "category": ing.get("category", "other"), "checked": False}
    doc = {"id": new_id(), "user_id": user["user_id"], "plan_id": plan_id, "items": list(items.values()), "created_at": now().isoformat()}
    await db.shopping_lists.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.get("/shopping-lists/latest")
async def latest_list(user: dict = Depends(current_user)):
    return await db.shopping_lists.find_one({"user_id": user["user_id"]}, {"_id": 0}, sort=[("created_at", -1)])


@api.post("/shopping-lists/{list_id}/toggle/{item_id}")
async def toggle_item(list_id: str, item_id: str, user: dict = Depends(current_user)):
    lst = await db.shopping_lists.find_one({"id": list_id, "user_id": user["user_id"]}, {"_id": 0})
    if not lst:
        raise HTTPException(404, "List not found")
    for it in lst["items"]:
        if it["id"] == item_id:
            it["checked"] = not it["checked"]
    await db.shopping_lists.update_one({"id": list_id}, {"$set": {"items": lst["items"]}})
    return lst


# ---------------- Account / privacy ----------------
USER_COLLECTIONS = ["referrals", "feedback_reports", "meals", "water_logs", "activity_logs", "weight_logs", "food_scans", "daily_checkins", "meal_plans", "shopping_lists", "ai_messages", "favourites", "user_sessions"]


@api.get("/account/export")
async def export_data(user: dict = Depends(current_user)):
    out = {"user": public_user(user)}
    for c in USER_COLLECTIONS[:-1]:
        out[c] = await db[c].find({"user_id": user["user_id"]}, {"_id": 0}).to_list(5000)
    await audit(user["user_id"], "export")
    return out


@api.delete("/account")
async def delete_account(user: dict = Depends(current_user)):
    for c in USER_COLLECTIONS:
        await db[c].delete_many({"user_id": user["user_id"]})
    await db.foods.delete_many({"owner_id": user["user_id"], "status": "private"})
    await db.users.delete_one({"user_id": user["user_id"]})
    await audit(user["user_id"], "account_deleted")
    return {"ok": True}


class FeedbackIn(BaseModel):
    message: str = Field(min_length=3, max_length=2000)
    food_id: Optional[str] = Field(default=None, max_length=160)
    photo_base64: Optional[str] = Field(default=None, max_length=5_500_000)


@api.post("/feedback")
async def feedback(body: FeedbackIn, user: dict = Depends(current_user)):
    report = {"id": new_id(), "user_id": user["user_id"], "message": body.message, "food_id": body.food_id,
              "photo_base64": body.photo_base64, "status": "open", "created_at": now().isoformat()}
    await db.feedback_reports.insert_one(report)
    return {"ok": True}


# ---------------- Referrals ----------------
# Reward = 7 days of boosted AI limits (scans & assistant). It does NOT grant the paid RevenueCat entitlement.
BOOST_DAYS = 7


def extend_boost(current: Optional[str]) -> str:
    base = max(now(), datetime.fromisoformat(current)) if current else now()
    return min(base + timedelta(days=BOOST_DAYS), now() + timedelta(days=30)).isoformat()  # cap stacking at 30 days ahead


@api.get("/referral")
async def referral_info(user: dict = Depends(current_user)):
    invited = await db.referrals.count_documents({"referrer_id": user["user_id"]})
    redeemed = await db.referrals.find_one({"user_id": user["user_id"]})
    return {"code": user.get("referral_code"), "invited": invited, "redeemed": bool(redeemed), "boost_until": user.get("boost_until"), "boost_days": BOOST_DAYS}


class RedeemIn(BaseModel):
    code: str = Field(min_length=4, max_length=12)


@api.post("/referral/redeem")
async def redeem(body: RedeemIn, user: dict = Depends(current_user)):
    code = body.code.strip().upper()
    if await db.referrals.find_one({"user_id": user["user_id"]}):
        raise HTTPException(400, "ALREADY_REDEEMED")
    ref = await db.users.find_one({"referral_code": code}, {"_id": 0, "user_id": 1, "boost_until": 1})
    if not ref:
        raise HTTPException(404, "INVALID_CODE")
    if ref["user_id"] == user["user_id"]:
        raise HTTPException(400, "OWN_CODE")
    if datetime.fromisoformat(user["created_at"]) < now() - timedelta(days=30):
        raise HTTPException(400, "NOT_NEW_USER")
    try:
        await db.referrals.insert_one({"user_id": user["user_id"], "referrer_id": ref["user_id"], "code": code, "created_at": now().isoformat()})
    except Exception:
        raise HTTPException(400, "ALREADY_REDEEMED")
    mine = extend_boost(user.get("boost_until"))
    await db.users.update_one({"user_id": user["user_id"]}, {"$set": {"boost_until": mine}})
    await db.users.update_one({"user_id": ref["user_id"]}, {"$set": {"boost_until": extend_boost(ref.get("boost_until"))}})
    await audit(user["user_id"], "referral_redeem", {"referrer": ref["user_id"]})
    return {"ok": True, "boost_until": mine}


# ---------------- Public website ----------------


class ContactIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    email: str = Field(min_length=5, max_length=200)
    message: str = Field(min_length=5, max_length=3000)
    topic: str = "general"


@api.post("/contact")
async def contact(body: ContactIn, request: Request):
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", body.email.strip()):
        raise HTTPException(400, "Invalid email")
    ip = request.client.host if request.client else "?"
    if await db.rate_limits.count_documents({"key": f"contact:{ip}"}) >= 5:
        raise HTTPException(429, "Too many messages, try later")
    await db.rate_limits.insert_one({"key": f"contact:{ip}", "created_at": now()})
    await db.feedback_reports.insert_one({"id": new_id(), "user_id": None, "email": body.email, "name": body.name, "topic": body.topic,
                                          "message": body.message, "source": "website", "status": "open", "created_at": now().isoformat()})
    return {"ok": True}


@api.post("/account/delete-by-credentials")
async def delete_by_credentials(body: LoginIn):
    u = await db.users.find_one({"email": body.email.strip().lower()}, {"_id": 0})
    if not u or not u.get("password_hash") or not bcrypt.checkpw(body.password.encode(), u["password_hash"].encode()):
        raise HTTPException(401, "Invalid email or password")
    if u.get("role") == "admin":
        raise HTTPException(403, "Admin accounts cannot be deleted here")
    return await delete_account(u)


@api.get("/site", include_in_schema=False)
async def site():
    return HTMLResponse((ROOT_DIR / "website.html").read_text(encoding="utf-8"))


@api.get("/site/robots.txt", include_in_schema=False)
async def robots():
    return PlainTextResponse("User-agent: *\nAllow: /\nDisallow: /api/admin-panel\nSitemap: https://nush.az/sitemap.xml\n")


@api.get("/site/sitemap.xml", include_in_schema=False)
async def sitemap():
    pages = ["", "features", "how", "foods", "pricing", "about", "faq", "contact", "privacy", "terms", "cookies", "delete-account"]
    urls = "".join(f"<url><loc>https://nush.az/{('#/' + p) if p else ''}</loc></url>" for p in pages)
    return Response(f'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{urls}</urlset>', media_type="application/xml")


@api.get("/site/foods", include_in_schema=False)
async def site_foods():
    return await db.foods.find({"status": "approved", "category": "azerbaijani"}, {"_id": 0, "name_az": 1, "name_ru": 1, "name_en": 1, "kcal": 1, "protein": 1, "carbs": 1, "fat": 1, "verified": 1}).to_list(100)


# ---------------- Recipes ----------------
@api.get("/recipes")
async def list_recipes(q: str = "", tag: str = "", category: str = "", meal_type: str = "", cuisine: str = "", min_kcal: int = 0, max_kcal: int = 0, nutrients: str = "", user: dict = Depends(current_user)):
    flt: dict = {"published": True}
    if tag == "favourites":
        ids = [f["food_id"] async for f in db.favourites.find({"user_id": user["user_id"], "food_id": {"$regex": "^rcp_"}})]
        flt["id"] = {"$in": ids}
    elif tag:
        flt["tags"] = tag
    for value in (category if category != "ordinary" else "", meal_type, cuisine, *[x for x in tag.split(",") if x and x != "favourites"]):
        if value:
            flt.setdefault("tags", {"$all": []})
            if isinstance(flt["tags"], dict):
                flt["tags"].setdefault("$all", []).append(value)
            elif flt["tags"] != value:
                flt["tags"] = {"$all": [flt["tags"], value]}
    if min_kcal:
        flt["kcal"] = {"$gte": min_kcal}
    if max_kcal:
        flt.setdefault("kcal", {})["$lte"] = max_kcal
    nutrient_tags = [x for x in nutrients.split(",") if x]
    if nutrient_tags:
        existing = flt.setdefault("tags", {"$all": []})
        if isinstance(existing, dict):
            existing.setdefault("$all", []).extend(nutrient_tags)
        else:
            flt["tags"] = {"$all": [existing, *nutrient_tags]}
    if q.strip():
        rx = {"$regex": re.escape(q.strip()), "$options": "i"}
        flt["$or"] = [{"title_az": rx}, {"title_ru": rx}, {"title_en": rx}]
    out = await db.recipes.find(flt, {"_id": 0}).sort("title_az", 1).to_list(200)
    favs = {f["food_id"] async for f in db.favourites.find({"user_id": user["user_id"], "food_id": {"$regex": "^rcp_"}})}
    for r in out:
        r["favourite"] = r["id"] in favs
    return out


@api.post("/recipes/{rid}/favourite")
async def fav_recipe(rid: str, user: dict = Depends(current_user)):
    if not await db.recipes.find_one({"id": rid}):
        raise HTTPException(404, "Recipe not found")
    return await toggle_fav(rid, user)


class RecipeReviewIn(BaseModel):
    rating: int = Field(ge=1, le=5)
    text: str = Field(default="", max_length=1000)


@api.get("/recipes/{rid}/reviews")
async def recipe_reviews(rid: str, user: dict = Depends(current_user)):
    if not await db.recipes.find_one({"id": rid}):
        raise HTTPException(404, "Recipe not found")
    items = await db.recipe_reviews.find({"recipe_id": rid}, {"_id": 0}).sort("created_at", -1).limit(100).to_list(100)
    ratings = [int(item.get("rating", 0)) for item in items if item.get("rating")]
    mine_item = next((item for item in items if item.get("user_id") == user["user_id"]), None)
    mine = {k: v for k, v in mine_item.items() if k != "user_id"} if mine_item else None
    public = [{k: v for k, v in item.items() if k != "user_id"} for item in items]
    return {"reviews": public, "count": len(ratings), "average": round(sum(ratings) / len(ratings), 1) if ratings else 0, "mine": mine}


@api.post("/recipes/{rid}/reviews")
async def add_recipe_review(rid: str, body: RecipeReviewIn, user: dict = Depends(current_user)):
    if not await db.recipes.find_one({"id": rid}):
        raise HTTPException(404, "Recipe not found")
    doc = {"id": f"review_{new_id()[:10]}", "recipe_id": rid, "user_id": user["user_id"],
           "rating": body.rating, "text": body.text.strip(), "created_at": now().isoformat()}
    await db.recipe_reviews.update_one({"recipe_id": rid, "user_id": user["user_id"]}, {"$set": doc}, upsert=True)
    return {k: v for k, v in doc.items() if k != "user_id"}


class RecipeImportIn(BaseModel):
    url: str = Field(min_length=8, max_length=2000)


@api.post("/recipes/import")
async def import_recipe(body: RecipeImportIn, user: dict = Depends(current_user)):
    parsed = urlparse(body.url)
    allowed_hosts = ("youtube.com", "youtu.be", "tiktok.com", "instagram.com")
    host = (parsed.hostname or "").lower().rstrip(".")
    if parsed.scheme not in {"http", "https"} or not host or not (host in allowed_hosts or host.endswith(tuple(f".{item}" for item in allowed_hosts))):
        raise HTTPException(400, "Use a supported public recipe link")
    try:
        async with httpx.AsyncClient(timeout=12, follow_redirects=False, headers={"User-Agent": "NushAI Recipe Import/1.0"}) as client:
            response = await client.get(body.url)
        response.raise_for_status()
    except Exception:
        raise HTTPException(422, "Could not read this recipe link")
    match = re.search(r'<script[^>]+type=["\']application/ld\+json["\'][^>]*>(.*?)</script>', response.text, re.I | re.S)
    if not match:
        raise HTTPException(422, "This page does not contain a readable recipe")
    try:
        payload = json.loads(match.group(1).strip())
        candidates = payload if isinstance(payload, list) else payload.get("@graph", [payload]) if isinstance(payload, dict) else []
        recipe = next((item for item in candidates if isinstance(item, dict) and (item.get("@type") == "Recipe" or "Recipe" in (item.get("@type") or []))), None)
    except (ValueError, TypeError):
        recipe = None
    if not recipe:
        raise HTTPException(422, "No Recipe data found on this page")
    title = str(recipe.get("name") or "Imported recipe")[:160]
    ingredients = [{"name": str(item)[:200], "grams": 0} for item in (recipe.get("recipeIngredient") or [])[:50]]
    instructions = recipe.get("recipeInstructions") or []
    steps = "\n".join(str(item.get("text") if isinstance(item, dict) else item) for item in instructions)[:5000]
    doc = {"id": f"rcp_{new_id()[:10]}", "title_az": title, "title_ru": title, "title_en": title,
           "tags": ["imported", "user"], "prep_min": 1, "kcal": 0, "protein": 0, "carbs": 0, "fat": 0,
           "cost_azn": 0, "servings": 1, "ingredients": ingredients, "steps_az": steps, "steps_ru": steps,
           "steps_en": steps, "published": False, "owner_id": user["user_id"], "source_url": body.url,
           "created_at": now().isoformat()}
    await db.recipes.insert_one(doc)
    doc.pop("_id", None)
    return doc


# ---------------- Admin ----------------
@api.get("/admin/stats")
async def admin_stats(_: dict = Depends(admin_user)):
    today = today_baku()
    d7 = (now() - timedelta(days=7)).isoformat()
    d30 = (now() + timedelta(hours=4) - timedelta(days=30)).strftime("%Y-%m-%d")
    scans = await db.food_scans.count_documents({})
    failed = await db.food_scans.count_documents({"status": {"$ne": "ok"}})
    dur = await db.food_scans.aggregate([{"$group": {"_id": None, "avg": {"$avg": "$duration_ms"}}}]).to_list(1)
    top = await db.food_scans.aggregate([{"$match": {"status": "ok"}}, {"$group": {"_id": "$result.food_name_en", "n": {"$sum": 1}}},
                                         {"$sort": {"n": -1}}, {"$limit": 8}]).to_list(8)
    dau = len(await db.meals.distinct("user_id", {"date": today}))
    mau = len(await db.meals.distinct("user_id", {"date": {"$gte": d30}}))
    cost_per_scan = 0.002  # USD, rough Gemini Flash estimate per image analysis
    return {"users": await db.users.count_documents({}), "new_7d": await db.users.count_documents({"created_at": {"$gte": d7}}),
            "dau": dau, "mau": mau, "scans": scans, "scans_today": await db.food_scans.count_documents({"date": today}),
            "failed_scans": failed, "avg_scan_ms": round(dur[0]["avg"]) if dur and dur[0]["avg"] else 0,
            "est_ai_cost_usd": round(scans * cost_per_scan, 4), "cost_per_scan_usd": cost_per_scan,
            "top_foods": [{"name": t["_id"], "count": t["n"]} for t in top],
            "pending_foods": await db.foods.count_documents({"status": "pending"}),
            "feedback_open": await db.feedback_reports.count_documents({"status": "open"}),
            "subscriptions_note": "Premium revenue & subscribers are tracked in the RevenueCat dashboard."}


@api.get("/admin/users")
async def admin_users(q: str = "", _: dict = Depends(admin_user)):
    flt = {"email": {"$regex": re.escape(q), "$options": "i"}} if q else {}
    # Minimum data only: no health/profile data exposed to admins
    return await db.users.find(flt, {"_id": 0, "user_id": 1, "email": 1, "role": 1, "status": 1, "created_at": 1}).sort("created_at", -1).limit(100).to_list(100)


class StatusIn(BaseModel):
    status: str = Field(pattern="^(active|suspended)$")


@api.put("/admin/users/{uid}/status")
async def admin_user_status(uid: str, body: StatusIn, admin: dict = Depends(admin_user)):
    if uid == admin["user_id"]:
        raise HTTPException(400, "Cannot change own status")
    r = await db.users.update_one({"user_id": uid}, {"$set": {"status": body.status}})
    if not r.matched_count:
        raise HTTPException(404, "User not found")
    await audit(admin["user_id"], "user_status", {"user_id": uid, "status": body.status})
    return {"ok": True}


@api.get("/admin/config")
async def admin_get_config(_: dict = Depends(admin_user)):
    return await sub_config()


@api.put("/admin/subscription-config")
async def admin_sub_config(cfg: dict, admin: dict = Depends(admin_user)):
    try:
        allowed = {k: int(v) for k, v in cfg.items() if k in ("free_daily_scans", "premium_daily_scans", "free_chat_daily", "premium_chat_daily")}
    except (TypeError, ValueError):
        raise HTTPException(400, "Limits must be numbers")
    if any(v < 0 or v > 10000 for v in allowed.values()):
        raise HTTPException(400, "Limits must be between 0 and 10000")
    new = {**(await sub_config()), **allowed, "key": "subscription"}
    await db.config.update_one({"key": "subscription"}, {"$set": new}, upsert=True)
    await audit(admin["user_id"], "sub_config_update", allowed)
    return new


@api.get("/admin/foods")
async def admin_foods(status: str = "", q: str = "", _: dict = Depends(admin_user)):
    flt: dict = {"status": status} if status else {"status": {"$in": ["approved", "pending"]}}
    if q:
        rx = {"$regex": re.escape(q), "$options": "i"}
        flt["$or"] = [{"name_az": rx}, {"name_ru": rx}, {"name_en": rx}]
    return await db.foods.find(flt, {"_id": 0}).sort("created_at", -1).limit(200).to_list(200)


@api.post("/admin/foods")
async def admin_add_food(body: FoodIn, verified: bool = False, admin: dict = Depends(admin_user)):
    doc = {**body.model_dump(), "id": new_id(), "status": "approved", "source": "admin", "verified": verified, "created_at": now().isoformat()}
    await db.foods.insert_one(doc)
    await audit(admin["user_id"], "food_add", {"id": doc["id"]})
    return {"id": doc["id"]}


@api.put("/admin/foods/{food_id}")
async def admin_edit_food(food_id: str, body: FoodIn, verified: bool = False, admin: dict = Depends(admin_user)):
    r = await db.foods.update_one({"id": food_id}, {"$set": {**body.model_dump(), "verified": verified}})
    if not r.matched_count:
        raise HTTPException(404, "Food not found")
    await audit(admin["user_id"], "food_edit", {"id": food_id})
    return {"ok": True}


@api.post("/admin/foods/{food_id}/approve")
async def admin_approve(food_id: str, admin: dict = Depends(admin_user)):
    r = await db.foods.update_one({"id": food_id}, {"$set": {"status": "approved"}})
    if not r.matched_count:
        raise HTTPException(404, "Food not found")
    await audit(admin["user_id"], "food_approve", {"id": food_id})
    return {"ok": True}


@api.post("/admin/foods/{food_id}/reject")
async def admin_reject(food_id: str, admin: dict = Depends(admin_user)):
    r = await db.foods.update_one({"id": food_id}, {"$set": {"status": "rejected"}})
    if not r.matched_count:
        raise HTTPException(404, "Food not found")
    await audit(admin["user_id"], "food_reject", {"id": food_id})
    return {"ok": True}


@api.get("/admin/recipes")
async def admin_recipes(_: dict = Depends(admin_user)):
    return await db.recipes.find({}, {"_id": 0}).sort("title_az", 1).to_list(500)


class RecipeIn(BaseModel):
    title_az: str
    title_ru: str = ""
    title_en: str = ""
    tags: List[str] = []
    prep_min: int = Field(ge=1, le=600)
    kcal: float = Field(ge=0)
    protein: float = Field(ge=0)
    carbs: float = Field(ge=0)
    fat: float = Field(ge=0)
    cost_azn: float = 0
    servings: int = 1
    ingredients: List[dict] = []
    steps_az: str = ""
    steps_ru: str = ""
    steps_en: str = ""
    published: bool = True


@api.post("/admin/recipes")
async def admin_add_recipe(body: RecipeIn, admin: dict = Depends(admin_user)):
    doc = {**body.model_dump(), "id": f"rcp_{new_id()[:10]}", "verified": False, "created_at": now().isoformat()}
    for k in ("title", "steps"):
        for l in ("ru", "en"):
            doc[f"{k}_{l}"] = doc[f"{k}_{l}"] or doc[f"{k}_az"]
    await db.recipes.insert_one(doc)
    await audit(admin["user_id"], "recipe_add", {"id": doc["id"]})
    return {"id": doc["id"]}


@api.post("/admin/recipes/{rid}/publish")
async def admin_publish_recipe(rid: str, admin: dict = Depends(admin_user)):
    r = await db.recipes.find_one({"id": rid})
    if not r:
        raise HTTPException(404, "Recipe not found")
    await db.recipes.update_one({"id": rid}, {"$set": {"published": not r.get("published", True)}})
    await audit(admin["user_id"], "recipe_publish_toggle", {"id": rid})
    return {"published": not r.get("published", True)}


@api.get("/admin/feedback")
async def admin_feedback(_: dict = Depends(admin_user)):
    items = await db.feedback_reports.find({}, {"_id": 0}).sort("created_at", -1).limit(100).to_list(100)
    emails = {u["user_id"]: u["email"] async for u in db.users.find({"user_id": {"$in": [i["user_id"] for i in items]}}, {"_id": 0, "user_id": 1, "email": 1})}
    for i in items:
        i["email"] = i.get("email") or emails.get(i["user_id"])
    return items


@api.post("/admin/feedback/{fid}/close")
async def admin_close_feedback(fid: str, _: dict = Depends(admin_user)):
    r = await db.feedback_reports.update_one({"id": fid}, {"$set": {"status": "closed"}})
    if not r.matched_count:
        raise HTTPException(404, "Feedback not found")
    return {"ok": True}


@api.get("/admin-panel", include_in_schema=False)
async def admin_panel():
    return HTMLResponse((ROOT_DIR / "admin_panel.html").read_text(encoding="utf-8"))


app.include_router(api)

# Keep the web app origins explicit. Safari can accept a wildcard preflight but
# reject the credentialed POST that carries the user's Authorization header.
_cors_origins = {
    origin.strip().rstrip("/")
    for origin in os.environ.get(
        "CORS_ORIGINS",
        "https://nush-ai-test-miniapp.onrender.com,http://localhost:8082,http://127.0.0.1:8082,http://localhost:8081,http://127.0.0.1:8081",
    ).split(",")
    if origin.strip()
}
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=sorted(_cors_origins),
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


async def ensure_indexes() -> None:
    for collection, models in INDEXES.items():
        for model in models:
            try:
                await db[collection].create_indexes([model])
            except Exception as exc:
                logger.error("ensure_indexes(%s.%s): %s", collection, model.document["name"], exc)


async def seed() -> None:
    for f in FOODS:
        await db.foods.update_one({"id": f["id"]}, {"$set": {**f, "status": "approved"}}, upsert=True)
    for r in RECIPES:
        await db.recipes.update_one({"id": r["id"]}, {"$set": r, "$setOnInsert": {"published": True}}, upsert=True)
    if not await db.config.find_one({"key": "subscription"}):
        await db.config.insert_one(dict(DEFAULT_SUB_CONFIG))
    async for u in db.users.find({"referral_code": {"$exists": False}}, {"_id": 0, "user_id": 1}):
        await db.users.update_one({"user_id": u["user_id"]}, {"$set": {"referral_code": ref_code()}})
    admin = await db.users.find_one({"email": ADMIN_EMAIL})
    pw = bcrypt.hashpw(ADMIN_PASSWORD.encode(), bcrypt.gensalt()).decode()
    if not admin:
        await db.users.insert_one(new_user_doc(ADMIN_EMAIL, "Admin", role="admin", password_hash=pw))
    elif not bcrypt.checkpw(ADMIN_PASSWORD.encode(), admin["password_hash"].encode()):
        await db.users.update_one({"email": ADMIN_EMAIL}, {"$set": {"password_hash": pw}})


async def register_telegram_webhook() -> None:
    if not TELEGRAM_BOT_TOKEN:
        logger.warning("Telegram webhook is not configured")
        return
    try:
        async with httpx.AsyncClient(timeout=10) as telegram:
            menu_response = await telegram.post(
                f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/setChatMenuButton",
                json={"menu_button": {"type": "web_app", "text": "Open Nush AI", "web_app": {"url": telegram_web_app_url()}}},
            )
            if not menu_response.is_success or not menu_response.json().get("ok"):
                logger.warning("Telegram menu button update failed (HTTP %s)", menu_response.status_code)
            response = await telegram.post(
                f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/setWebhook",
                json={
                    "url": TELEGRAM_WEBHOOK_URL,
                    "secret_token": telegram_webhook_secret(),
                    "allowed_updates": ["message"],
                },
            )
            result = response.json()
        if response.is_success and result.get("ok"):
            logger.info("Telegram /start webhook registered")
        else:
            logger.error("Telegram webhook registration failed (HTTP %s)", response.status_code)
    except (httpx.RequestError, ValueError):
        logger.error("Telegram webhook registration failed")


@app.on_event("startup")
async def startup():
    app.state.index_task = asyncio.create_task(ensure_indexes())
    app.state.telegram_webhook_task = asyncio.create_task(register_telegram_webhook())
    await seed()


@app.on_event("shutdown")
async def shutdown_db_client():
    app.state.index_task.cancel()
    app.state.telegram_webhook_task.cancel()
    with suppress(asyncio.CancelledError):
        await app.state.index_task
        await app.state.telegram_webhook_task
    client.close()

