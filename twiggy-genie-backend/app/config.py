import os
from dotenv import load_dotenv

load_dotenv()

# Local default: SQLite file inside backend/
# Production (Neon): postgresql+asyncpg://user:pass@host/db?ssl=require
DATABASE_URL = os.getenv("DATABASE_URL", "postgresql+asyncpg://neondb_owner:npg_Me7dzHF6tGbB@ep-broad-lab-bsosln10-pooler.c-7.ap-southeast-1.aws.neon.tech/neondb?ssl=require")
SECRET_KEY = os.getenv("SECRET_KEY", "dev-secret-change-in-prod")

ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "ALLOWED_ORIGINS", "https://twiggy-genie-site.vercel.app"
    ).split(",")
    if origin.strip()
]

MAX_AUTO_ORDER_BUDGET = int(os.getenv("MAX_AUTO_ORDER_BUDGET", "2000"))
CONFIRMATION_TTL_SECONDS = int(os.getenv("CONFIRMATION_TTL_SECONDS", "300"))