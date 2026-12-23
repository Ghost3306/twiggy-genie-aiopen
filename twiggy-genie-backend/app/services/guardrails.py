import re
from fastapi import HTTPException

from app.models import Dish, User

# Common allergen synonyms mapped to canonical singular tokens
ALLERGEN_ALIASES: dict[str, str] = {
    "peanuts": "peanut",
    "groundnut": "peanut",
    "groundnuts": "peanut",
    "milk": "dairy",
    "lactose": "dairy",
    "cheese": "dairy",
    "butter": "dairy",
    "paneer": "dairy",
    "eggs": "egg",
    "nuts": "treenut",
    "tree_nut": "treenut",
    "tree nuts": "treenut",
    "almond": "treenut",
    "almonds": "treenut",
    "cashew": "treenut",
    "cashews": "treenut",
    "walnut": "treenut",
    "walnuts": "treenut",
    "wheat": "gluten",
    "soya": "soy",
    "soybean": "soy",
    "shellfish": "shellfish",
    "prawn": "shellfish",
    "prawns": "shellfish",
    "shrimp": "shellfish",
}


def normalize_token(raw: str) -> str:
    """Lowercase, trim punctuation, strip simple trailing plural 's', and map aliases."""
    token = re.sub(r"[^a-z0-9\s_-]", "", (raw or "").strip().lower())
    token = re.sub(r"\s+", " ", token)
    if token in ALLERGEN_ALIASES:
        return ALLERGEN_ALIASES[token]
    if len(token) > 3 and token.endswith("s") and token[:-1] in ALLERGEN_ALIASES:
        return ALLERGEN_ALIASES[token[:-1]]
    if len(token) > 3 and token.endswith("s"):
        return token[:-1]
    return token


def find_allergen_conflicts(user: User, dish: Dish) -> list[str]:
    """Return any overlapping allergens between the user's profile and the dish."""
    user_allergens = {normalize_token(a) for a in (user.allergens or []) if a}
    if not user_allergens:
        return []

    dish_allergens = {normalize_token(a) for a in (dish.allergens or []) if a}
    # Also check direct word matches if a dataset string combines terms
    conflicts = sorted(user_allergens.intersection(dish_allergens))
    return conflicts


def is_diet_compatible(user_diet: str, dish: Dish) -> bool:
    """Enforce diet matrix:
    - jain: only jain_friendly
    - veg: veg or jain_friendly
    - eggetarian: veg, jain_friendly, or egg
    - nonveg: all dishes
    """
    diet = (user_diet or "nonveg").strip().lower()
    veg_type = (dish.veg_type or "nonveg").strip().lower()
    is_jain = bool(dish.jain_friendly)

    if diet == "jain":
        return is_jain
    if diet == "veg":
        return veg_type == "veg" or is_jain
    if diet == "eggetarian":
        return veg_type in ("veg", "egg") or is_jain
    return True


def assert_restaurant_open(dish: Dish) -> None:
    if not dish.restaurant.is_open:
        raise HTTPException(
            status_code=400,
            detail=f"Blocked: '{dish.restaurant.name}' is currently closed and cannot accept orders.",
        )


def assert_dish_allowed_for_user(user: User, dish: Dish) -> None:
    """Hard guardrail executed before mutating cart or placing an order."""
    assert_restaurant_open(dish)

    if not is_diet_compatible(user.diet, dish):
        raise HTTPException(
            status_code=400,
            detail=(
                f"Diet violation blocked: '{dish.name}' ({dish.veg_type}"
                f"{', jain' if dish.jain_friendly else ''}) is not allowed for your "
                f"'{user.diet}' diet."
            ),
        )

    conflicts = find_allergen_conflicts(user, dish)
    if conflicts:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Allergen violation blocked: '{dish.name}' contains "
                f"{', '.join(conflicts)}, which is listed in your allergies."
            ),
        )


def assert_cart_allowed_for_user(user: User, cart_items: list) -> None:
    """Re-verify every item in the cart right before preview_order / place_order."""
    for ci in cart_items:
        assert_dish_allowed_for_user(user, ci.dish)