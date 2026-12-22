from typing import Literal
from pydantic import BaseModel, Field

DietType = Literal["veg", "jain", "eggetarian", "nonveg"]


class SignupRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    email: str = Field(..., min_length=3, max_length=255)
    password: str = Field(..., min_length=6, max_length=128)
    address: str = ""
    city: str = "Pune"
    lat: float | None = None
    lng: float | None = None
    diet: DietType = "veg"
    allergens: list[str] = Field(default_factory=list)
    default_budget: int = Field(default=500, ge=50, le=50000)


class LoginRequest(BaseModel):
    email: str
    password: str


class ProfileUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    address: str | None = None
    city: str | None = None
    lat: float | None = None
    lng: float | None = None
    diet: DietType | None = None
    allergens: list[str] | None = None
    default_budget: int | None = Field(default=None, ge=50, le=50000)


class UserProfileResponse(BaseModel):
    id: str
    email: str
    name: str
    address: str
    city: str
    lat: float | None
    lng: float | None
    diet: DietType
    allergens: list[str]
    default_budget: int

    model_config = {"from_attributes": True}


class AuthResponse(BaseModel):
    token: str
    user: UserProfileResponse


class EvalTokenRequest(BaseModel):
    diet: DietType = "veg"
    allergens: list[str] = Field(default_factory=list)
    city: str = "Pune"
    budget: int = Field(default=500, ge=50, le=50000)


class EvalTokenResponse(BaseModel):
    token: str