import uuid
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_current_user, hash_password, issue_token_for_user, verify_password
from app.db import get_db
from app.models import Cart, User
from app.schemas import (
    AuthResponse,
    EvalTokenRequest,
    EvalTokenResponse,
    LoginRequest,
    ProfileUpdateRequest,
    SignupRequest,
    UserProfileResponse,
)

router = APIRouter(prefix="/api", tags=["Auth & Profile"])


def normalize_allergens(allergens: list[str]) -> list[str]:
    return sorted({a.strip().lower() for a in allergens if a.strip()})


@router.post("/auth/signup", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
async def signup(payload: SignupRequest, db: AsyncSession = Depends(get_db)):
    email = payload.email.strip().lower()
    existing = await db.execute(select(User).where(User.email == email))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Email already registered")

    user = User(
        email=email,
        name=payload.name.strip(),
        password_hash=hash_password(payload.password),
        address=payload.address.strip(),
        city=payload.city.strip(),
        lat=payload.lat,
        lng=payload.lng,
        diet=payload.diet,
        allergens=normalize_allergens(payload.allergens),
        default_budget=payload.default_budget,
    )
    db.add(user)
    await db.flush()

    # Create one isolated cart for this user
    db.add(Cart(user_id=user.id))
    token = await issue_token_for_user(db, user)
    await db.commit()
    await db.refresh(user)

    return AuthResponse(token=token, user=UserProfileResponse.model_validate(user))


@router.post("/auth/login", response_model=AuthResponse)
async def login(payload: LoginRequest, db: AsyncSession = Depends(get_db)):
    email = payload.email.strip().lower()
    result = await db.execute(select(User).where(User.email == email))
    user = result.scalar_one_or_none()

    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    token = await issue_token_for_user(db, user)
    await db.commit()

    return AuthResponse(token=token, user=UserProfileResponse.model_validate(user))


@router.get("/profile", response_model=UserProfileResponse)
async def get_profile(current_user: User = Depends(get_current_user)):
    return UserProfileResponse.model_validate(current_user)


@router.put("/profile", response_model=UserProfileResponse)
async def update_profile(
    payload: ProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if payload.name is not None:
        current_user.name = payload.name.strip()
    if payload.address is not None:
        current_user.address = payload.address.strip()
    if payload.city is not None:
        current_user.city = payload.city.strip()
    if payload.lat is not None:
        current_user.lat = payload.lat
    if payload.lng is not None:
        current_user.lng = payload.lng
    if payload.diet is not None:
        current_user.diet = payload.diet
    if payload.allergens is not None:
        current_user.allergens = normalize_allergens(payload.allergens)
    if payload.default_budget is not None:
        current_user.default_budget = payload.default_budget

    db.add(current_user)
    await db.commit()
    await db.refresh(current_user)
    return UserProfileResponse.model_validate(current_user)


@router.post("/eval/token", response_model=EvalTokenResponse, status_code=status.HTTP_201_CREATED)
async def create_eval_token(payload: EvalTokenRequest, db: AsyncSession = Depends(get_db)):
    """Required evaluation contract: creates a fresh isolated user and returns a Bearer token."""
    unique_email = f"eval_{uuid.uuid4().hex[:12]}@twiggy.local"
    user = User(
        email=unique_email,
        name="Eval User",
        password_hash=hash_password(uuid.uuid4().hex),
        city=payload.city.strip(),
        diet=payload.diet,
        allergens=normalize_allergens(payload.allergens),
        default_budget=payload.budget,
        is_eval_user=True,
    )
    db.add(user)
    await db.flush()

    db.add(Cart(user_id=user.id))
    token = await issue_token_for_user(db, user)
    await db.commit()

    return EvalTokenResponse(token=token)