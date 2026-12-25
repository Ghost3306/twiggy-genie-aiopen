from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.auth import router as auth_router
from app.api.commerce import router as commerce_router
from app.api.hotel import router as hotel_router
from app.config import ALLOWED_ORIGINS
from app.db import init_db
from app.mcp_server import mcp
from app.api.chat import router as chat_router

from mcp.server.transport_security import TransportSecuritySettings

mcp_app = mcp.streamable_http_app(
    streamable_http_path="/mcp",
    stateless_http=True,
    transport_security=TransportSecuritySettings(
        enable_dns_rebinding_protection=True,
        allowed_hosts=[
            "twiggy-genie-aiopen.onrender.com",
            "twiggy-genie-aiopen.onrender.com:*",
            "localhost:*",
            "127.0.0.1:*",
        ],
    ),
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    async with mcp.session_manager.run():
        yield


app = FastAPI(title="Twiggy Genie API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(chat_router)
app.include_router(auth_router)
app.include_router(commerce_router)
app.include_router(hotel_router)


@app.get("/")
def root():
    return {"message": "Hello World from Twiggy Genie API"}


@app.get("/api/health")
def health_check():
    return {"status": "ok", "service": "twiggy-genie"}


# Mount MCP Streamable HTTP endpoint at /mcp (keep AFTER REST routes)
app.mount("/", mcp_app)



# curl -X POST http://127.0.0.1:8000/api/eval/token `-H "Content-Type: application/json" ` -d '{"diet":"veg","allergens":["peanut"],"city":"Pune","budget":600}'