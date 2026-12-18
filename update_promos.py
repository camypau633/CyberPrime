#!/usr/bin/env python3
"""Build a PC-only CyberPrime catalogue from live GamerPower giveaways."""
import json
import re
import urllib.request
from datetime import datetime, timezone

API_URL = "https://www.gamerpower.com/api/giveaways?platform=pc&sort-by=popularity"
OUTPUT_FILE = "promos.json"
MAX_GIVEAWAYS = 15


def is_active_pc_giveaway(item, now):
    if not isinstance(item, dict):
        return False
    if str(item.get("status", "")).strip().lower() != "active":
        return False
    required = ("id", "title", "type", "platforms", "worth", "open_giveaway_url")
    if not all(key in item for key in required):
        return False
    if "pc" not in str(item.get("platforms", "")).lower():
        return False
    end_date = str(item.get("end_date", "")).strip()
    if end_date and end_date.lower() not in ("n/a", "na", "none", "null"):
        try:
            expiry = datetime.strptime(end_date, "%Y-%m-%d %H:%M:%S").replace(tzinfo=timezone.utc)
            if expiry <= now:
                return False
        except ValueError:
            pass
    return True


def category_for(platforms, giveaway_type):
    kind = str(giveaway_type or "").lower()
    if any(token in kind for token in ("dlc", "loot", "item")):
        return "ИГРОВОЙ ЛУТ / DLC"
    stores = str(platforms or "").lower()
    if "steam" in stores:
        return "STEAM • ИГРА"
    if "epic games" in stores or "epic-games-store" in stores:
        return "EPIC GAMES • ИГРА"
    if "gog" in stores:
        return "GOG • ИГРА"
    if "itch" in stores:
        return "ITCH.IO • ИГРА"
    return "PC • ИГРА"


def calculate_price(worth, giveaway_type):
    """DLC/loot: 100-200; full games: 250-500 credits."""
    kind = str(giveaway_type or "").lower()
    match = re.search(r"([0-9]+(?:[.,][0-9]+)?)", str(worth or ""))
    value = float(match.group(1).replace(",", ".")) if match else None
    if any(token in kind for token in ("dlc", "loot", "item")):
        if value is not None and value >= 10:
            return 200
        if value is not None and value >= 5:
            return 150
        return 100
    if any(token in kind for token in ("beta", "playtest", "early access")):
        return 150
    if value is None:
        return 300
    if value <= 5:
        return 250
    if value <= 10:
        return 300
    if value <= 20:
        return 400
    return 500


def main():
    request = urllib.request.Request(
        API_URL,
        headers={"User-Agent": "CyberPrime/1.0 (+https://camypau633.github.io/)",
                 "Accept": "application/json"}
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        payload = json.loads(response.read().decode("utf-8"))
    if not isinstance(payload, list):
        raise ValueError("GamerPower API did not return a JSON array")

    now = datetime.now(timezone.utc)
    active = [item for item in payload if is_active_pc_giveaway(item, now)]
    giveaways = active[:MAX_GIVEAWAYS]
    catalogue = []
    for index, item in enumerate(giveaways, start=1):
        worth = str(item.get("worth") or "N/A")
        platforms = str(item.get("platforms") or "PC")
        giveaway_type = str(item.get("type") or "Game")
        catalogue.append({
            "id": "auto_" + str(item["id"]),
            "number": str(index).zfill(2),
            "category": category_for(platforms, giveaway_type),
            "title": str(item["title"]),
            "description": "Официальная раздача (обычная цена: " + worth + "). Забери ключ или активируй доступ на платформе.",
            "price": calculate_price(worth, giveaway_type),
            "code": "АКТИВАЦИЯ ПО ССЫЛКЕ",
            "url": str(item["open_giveaway_url"])
        })

    with open(OUTPUT_FILE, "w", encoding="utf-8", newline="\n") as output:
        json.dump(catalogue, output, ensure_ascii=False, indent=2)
        output.write("\n")


if __name__ == "__main__":
    main()
