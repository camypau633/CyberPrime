#!/usr/bin/env python3
"""Refresh the CyberPrime prize catalogue from the public GamerPower API."""
import json
import random
import urllib.request

API_URL = "https://www.gamerpower.com/api/giveaways"
OUTPUT_FILE = "promos.json"
PRICES = [100, 150, 200, 250, 300, 400]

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


def main():
    request = urllib.request.Request(
        API_URL,
        headers={"User-Agent": "Mozilla/5.0", "Accept": "application/json"}
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        payload = json.loads(response.read().decode("utf-8"))

    if not isinstance(payload, list):
        raise ValueError("GamerPower API вернул неожиданный формат: ожидался массив")

    giveaways = payload[:12]
    if not giveaways:
        raise ValueError("GamerPower API не вернул актуальных раздач")

    catalogue = []
    for index, item in enumerate(giveaways, start=1):
        giveaway_type = str(item.get("type", ""))
        platforms = str(item.get("platforms", "Не указана"))
        if "dlc" in giveaway_type.lower() or "loot" in giveaway_type.lower():
            category = "ИГРОВОЙ ЛУТ / DLC"
        else:
            category = "ИГРА (" + platforms + ")"

        catalogue.append({
            "id": "auto_" + str(item["id"]),
            "number": str(index).zfill(2),
            "category": category,
            "title": str(item["title"]),
            "description": "Бесплатная раздача (" + str(item.get("worth", "бесплатно")) + "). Забери ключ или доступ прямо сейчас.",
            "price": random.choice(PRICES),
            "code": "АКТИВАЦИЯ ПО ССЫЛКЕ",
            "url": str(item["open_giveaway_url"])
        })

    for bonus in BONUS_CARDS:
        card = dict(bonus)
        card["number"] = str(len(catalogue) + 1).zfill(2)
        catalogue.append(card)

    with open(OUTPUT_FILE, "w", encoding="utf-8", newline="\n") as output:
        json.dump(catalogue, output, ensure_ascii=False, indent=2)
        output.write("\n")


if __name__ == "__main__":
    main()
