#!/usr/bin/env python3
"""Build a PC-only CyberPrime catalogue with direct store destinations.

The GitHub Actions runner contacts the upstream giveaway API. The player-facing
site only receives direct store URLs and self-contained text metadata.
"""
import html
import json
import re
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from html.parser import HTMLParser
from urllib.parse import urlparse

API_URL = "https://www.gamerpower.com/api/giveaways?platform=pc&sort-by=popularity"
OUTPUT_FILE = "promos.json"
MAX_GIVEAWAYS = 15
HREF_RE = re.compile(r"""href\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))""", re.IGNORECASE)


def is_gamerpower_url(value):
    try:
        host = (urlparse(value).hostname or "").lower().rstrip(".")
        return host == "gamerpower.com" or host.endswith(".gamerpower.com")
    except Exception:
        return True


def direct_instruction_url(instructions):
    """Return the first absolute external href in instructions, excluding GamerPower."""
    text = html.unescape(str(instructions or ""))
    for match in HREF_RE.finditer(text):
        candidate = next((part for part in match.groups() if part), "").strip().strip("\\\"'()")
        candidate = html.unescape(candidate)
        if not candidate:
            continue
        if candidate.startswith("//"):
            candidate = "https:" + candidate
        parsed = urlparse(candidate)
        if parsed.scheme not in ("http", "https") or not parsed.netloc:
            continue
        if is_gamerpower_url(candidate):
            continue
        return candidate
    return ""


def fallback_store_url(title, platforms):
    stores = str(platforms or "").lower()
    encoded = urllib.parse.quote_plus(str(title or "").strip())
    if "epic" in stores:
        return "https://store.epicgames.com/en-US/browse?q=" + encoded
    if "gog" in stores:
        return "https://www.gog.com/en/games?query=" + encoded
    return "https://store.steampowered.com/search/?term=" + encoded


def is_active_pc_giveaway(item, now):
    if not isinstance(item, dict):
        return False
    if str(item.get("status", "")).strip().lower() != "active":
        return False
    required = ("id", "title", "type", "platforms", "worth")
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
    if "epic games" in stores or "epic-games-store" in stores or "epic" in stores:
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
    catalogue = []
    for item in active:
        title = str(item["title"])
        platforms = str(item.get("platforms") or "PC")
        giveaway_type = str(item.get("type") or "Game")
        destination = direct_instruction_url(item.get("instructions"))
        if not destination:
            destination = fallback_store_url(title, platforms)
        # Last line of defence: never publish an upstream-domain destination.
        if is_gamerpower_url(destination):
            destination = fallback_store_url(title, platforms)

        worth = str(item.get("worth") or "N/A")
        catalogue.append({
            "id": "auto_" + str(item["id"]),
            "number": str(len(catalogue) + 1).zfill(2),
            "category": category_for(platforms, giveaway_type),
            "title": title,
            "description": "Официальное игровое предложение (обычная цена: " + worth + "). Открой магазин по прямой ссылке.",
            "price": calculate_price(worth, giveaway_type),
            "code": "АКТИВАЦИЯ ПО ССЫЛКЕ",
            "url": destination
        })
        if len(catalogue) >= MAX_GIVEAWAYS:
            break

    if not catalogue:
        raise RuntimeError("The API returned no active PC giveaways; preserving the previous catalogue")
    with open(OUTPUT_FILE, "w", encoding="utf-8", newline="\n") as output:
        json.dump(catalogue, output, ensure_ascii=False, indent=2)
        output.write("\n")


if __name__ == "__main__":
    main()
