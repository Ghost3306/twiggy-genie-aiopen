import os
from dotenv import load_dotenv

load_dotenv()

# Local default: SQLite file inside backend/
# Production (Neon): postgresql+asyncpg://user:pass@host/db?ssl=require
DATABASE_URL = os.getenv("DATABASE_URL", "sqlite+aiosqlite:///./twiggy.db")
SECRET_KEY = os.getenv("SECRET_KEY", "dev-secret-change-in-prod")

ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
    ).split(",")
    if origin.strip()
]