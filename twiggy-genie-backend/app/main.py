from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.auth import router as auth_router
from app.api.commerce import router as commerce_router
from app.config import ALLOWED_ORIGINS
from app.db import init_db

from app.api.hotel import router as hotel_router

# ... after app.include_router(commerce_router)

@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    yield


app = FastAPI(title="Twiggy Genie API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(hotel_router)
app.include_router(auth_router)
app.include_router(commerce_router)


@app.get("/")
def root():
    return {"message": "Hello World from Twiggy Genie API"}


@app.get("/api/health")
def health_check():
    return {"status": "ok", "service": "twiggy-genie"}