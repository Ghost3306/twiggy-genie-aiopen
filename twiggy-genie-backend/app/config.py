import os
from dotenv import load_dotenv

load_dotenv()

# Local default: SQLite file inside backend/
# Production (Neon): postgresql+asyncpg://user:pass@host/db?ssl=require
DATABASE_URL = os.getenv("DATABASE_URL", "sqlite+aiosqlite:///./twiggy_genie.db")
SECRET_KEY = os.getenv("SECRET_KEY", "dev-secret-change-in-prod")

ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "ALLOWED_ORIGINS",
        "http://localhost:5173,https://twiggy-genie-site.vercel.app",
    ).split(",")
    if origin.strip()
]

MCP_SERVER_URL = os.getenv(
    "MCP_SERVER_URL",
    "https://twiggy-genie-aiopen.onrender.com/mcp",
)

MAX_AUTO_ORDER_BUDGET = int(os.getenv("MAX_AUTO_ORDER_BUDGET", "2000"))
CONFIRMATION_TTL_SECONDS = int(os.getenv("CONFIRMATION_TTL_SECONDS", "300"))