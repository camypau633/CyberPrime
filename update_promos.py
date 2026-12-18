#!/usr/bin/env python3
"""Build the CyberPrime catalogue from live GamerPower giveaways.

Prices are deterministic: retail value + giveaway type + popularity.
No random pricing, external packages, or extra network requests are needed.
"""
import json
import re
import urllib.request

API_URL = "https://www.gamerpower.com/api/giveaways"
OUTPUT_FILE = "promos.json"
MAX_GIVEAWAYS = 12

BONUS_CARDS = [
    {
        "id": "bonus_mobile",
        "category": "МОБИЛЬНАЯ СВЯЗЬ",
        "title": "Скидка на мобильную связь",
        "description": "Бонусная карточка партнёра. Добавьте свой промокод и реферальную ссылку.",
        "price": 500,
        "code": "АКТИВАЦИЯ ПО ССЫЛКЕ",
        "url": "https://www.example.com/"
    },
    {
        "id": "bonus_auto",
        "category": "АВТО И СТРАХОВАНИЕ",
        "title": "Скидка на автозапчасти или страховку",
        "description": "Бонусная карточка партнёра. Добавьте свой промокод и реферальную ссылку.",
        "price": 600,
        "code": "АКТИВАЦИЯ ПО ССЫЛКЕ",
        "url": "https://www.example.com/"
    }
]


def calculate_price(worth, giveaway_type, users):
    """Return a stable in-game price in credits (КР.)."""
    match = re.search(r"([0-9]+(?:[.,][0-9]+)?)", str(worth or ""))
    usd_value = float(match.group(1).replace(",", ".")) if match else None

    # Approximate retail-value bands in USD.
    if usd_value is None:
        base = 180
    elif usd_value <= 3.99:
        base = 150
    elif usd_value <= 6.99:
        base = 200
    elif usd_value <= 9.99:
        base = 250
    elif usd_value <= 19.99:
        base = 350
    elif usd_value <= 39.99:
        base = 500
    else:
        base = 650

    kind = str(giveaway_type or "").lower()
    if any(token in kind for token in ("dlc", "loot", "item")):
        multiplier = 0.65
    elif any(token in kind for token in ("beta", "playtest", "early access")):
        multiplier = 0.55
    else:
        multiplier = 1.0

    # Popularity bonus based on GamerPower's users counter.
    count = int(users or 0)
    if count >= 100000:
        popularity_bonus = 100
    elif count >= 50000:
        popularity_bonus = 75
    elif count >= 20000:
        popularity_bonus = 50
    elif count >= 5000:
        popularity_bonus = 25
    else:
        popularity_bonus = 0

    raw_price = base * multiplier + popularity_bonus
    rounded = int((raw_price + 12.5) // 25) * 25
    return max(100, min(800, rounded))


def main():
    request = urllib.request.Request(
        API_URL,
        headers={"User-Agent": "Mozilla/5.0", "Accept": "application/json"}
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        payload = json.loads(response.read().decode("utf-8"))

    if not isinstance(payload, list):
        raise ValueError("GamerPower API did not return a JSON array")

    active = [
        item for item in payload
        if isinstance(item, dict)
        and str(item.get("status", "Active")).lower() == "active"
        and all(key in item for key in (
            "id", "title", "type", "platforms", "worth", "open_giveaway_url"
        ))
    ]
    giveaways = active[:MAX_GIVEAWAYS]
    if len(giveaways) != MAX_GIVEAWAYS:
        raise ValueError(
            "Expected " + str(MAX_GIVEAWAYS) +
            " active giveaways, received " + str(len(giveaways))
        )

    catalogue = []
    for index, item in enumerate(giveaways, start=1):
        giveaway_type = str(item["type"])
        platforms = str(item["platforms"])
        kind = giveaway_type.lower()
        category = (
            "ИГРОВОЙ ЛУТ / DLC"
            if any(token in kind for token in ("dlc", "loot", "item"))
            else "ИГРА (" + platforms + ")"
        )
        worth = str(item.get("worth", "N/A"))
        price = calculate_price(worth, giveaway_type, item.get("users", 0))
        catalogue.append({
            "id": "auto_" + str(item["id"]),
            "number": str(index).zfill(2),
            "category": category,
            "title": str(item["title"]),
            "description": (
                "Бесплатная раздача (" + worth +
                "). Забери ключ или доступ прямо сейчас."
            ),
            "price": price,
            "code": "АКТИВАЦИЯ ПО ССЫЛКЕ",
            "url": str(item["open_giveaway_url"])
        })

    for bonus in BONUS_CARDS:
        card = dict(bonus)
        card["number"] = str(len(catalogue) + 1).zfill(2)
        catalogue.append(card)

    with open(OUTPUT_FILE, "w", encoding="utf-8", newline="\\n") as output:
        json.dump(catalogue, output, ensure_ascii=False, indent=2)
        output.write("\\n")


if __name__ == "__main__":
    main()
