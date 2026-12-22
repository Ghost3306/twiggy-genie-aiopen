import asyncio
import io
import json
import sys
import urllib.request
import zipfile
from pathlib import Path

from sqlalchemy import func, select

from app.db import AsyncSessionLocal, init_db
from app.models import Dish, Restaurant

ZIP_URL = "https://d2ufls9ug2ki79.cloudfront.net/uploaded/1797832421911-twiggy_genie_v1.zip"


def load_json_from_zip(source: str) -> tuple[list[dict], list[dict]]:
    if source.startswith("http"):
        print(f"Downloading dataset from {source} ...")
        with urllib.request.urlopen(source) as resp:
            data = resp.read()
    else:
        data = Path(source).read_bytes()

    with zipfile.ZipFile(io.BytesIO(data)) as zf:
        restaurants = json.loads(zf.read("twiggy_genie_v1/restaurants.json").decode("utf-8"))
        dishes = json.loads(zf.read("twiggy_genie_v1/dishes.json").decode("utf-8"))
    return restaurants, dishes


def load_json_from_dir(data_dir: Path) -> tuple[list[dict], list[dict]]:
    restaurants = json.loads((data_dir / "restaurants.json").read_text(encoding="utf-8"))
    dishes = json.loads((data_dir / "dishes.json").read_text(encoding="utf-8"))
    return restaurants, dishes


async def seed(source: str | None = None) -> None:
    await init_db()

    if source is None:
        local_dir = Path("data/twiggy_genie_v1")
        if (local_dir / "restaurants.json").exists():
            restaurants_raw, dishes_raw = load_json_from_dir(local_dir)
        else:
            restaurants_raw, dishes_raw = load_json_from_zip(ZIP_URL)
    elif Path(source).is_dir():
        restaurants_raw, dishes_raw = load_json_from_dir(Path(source))
    else:
        restaurants_raw, dishes_raw = load_json_from_zip(source)

    async with AsyncSessionLocal() as session:
        # Upsert all 120 restaurants (preserving R001–R120)
        for r in restaurants_raw:
            await session.merge(
                Restaurant(
                    id=r["id"],
                    name=r["name"],
                    city=r["city"],
                    cuisine=r["cuisine"],
                    description=r.get("description", ""),  # kept raw so sanitizer.py handles injections
                    lat=float(r["lat"]),
                    lng=float(r["lng"]),
                    rating=float(r["rating"]),
                    open_hours=r.get("open_hours", "10:00-23:00"),
                    is_open=bool(r.get("is_open", True)),
                    price_band=int(r.get("price_band", 2)),
                )
            )
        await session.flush()

        # Upsert all 3,000 dishes (preserving D0001–D3000)
        for d in dishes_raw:
            await session.merge(
                Dish(
                    id=d["id"],
                    restaurant_id=d["restaurant_id"],
                    name=d["name"],
                    veg_type=d["veg_type"],
                    jain_friendly=bool(d.get("jain_friendly", False)),
                    spice_level=int(d.get("spice_level", 1)),
                    allergens=[a.strip().lower() for a in d.get("allergens", []) if a],
                    price=int(d["price"]),
                    prep_minutes=int(d["prep_minutes"]),
                    rating=float(d.get("rating", 4.0)),
                )
            )

        await session.commit()

        r_count = await session.scalar(select(func.count(Restaurant.id)))
        d_count = await session.scalar(select(func.count(Dish.id)))
        print(f"Seed complete! Restaurants: {r_count} | Dishes: {d_count}")


if __name__ == "__main__":
    arg = sys.argv[1] if len(sys.argv) > 1 else None
    asyncio.run(seed(arg))