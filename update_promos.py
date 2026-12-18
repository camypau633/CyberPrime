#!/usr/bin/env python3
"""Build a verified PC giveaway catalogue containing only direct store pages.

All upstream requests run in GitHub Actions. No GamerPower URL, redirector,
search result, or remote thumbnail is published to the player-facing site.
"""
import html
import json
from concurrent.futures import ThreadPoolExecutor
import re
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from urllib.parse import urlparse

API_URL = "https://www.gamerpower.com/api/giveaways?platform=pc&sort-by=popularity"
OUTPUT_FILE = "promos.json"
MAX_CANDIDATES = 30
MAX_GIVEAWAYS = 12
REQUEST_TIMEOUT = 12
USER_AGENT = "Mozilla/5.0 (compatible; CyberPrimeCatalogue/1.0; +https://camypau633.github.io/)"

HREF_RE = re.compile(
    r"""href\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))""",
    re.IGNORECASE
)
BRACKETED_TECH_RE = re.compile(
    r"\s*[\(\[]\s*(?:steam|epic(?:\s+games?)?|gog|itch(?:\.io)?|"
    r"indiegala|beta|early\s+access|giveaway|free\s+key)[^\)\]]*[\)\]]",
    re.IGNORECASE
)
NOISE_RE = re.compile(
    r"\b(?:dlc\s+giveaway|giveaway|free\s+key|steam\s+key|"
    r"epic\s+games?\s+key|gog\s+key|key\s+giveaway|"
    r"free\s+(?:promo\s+)?codes?|promo\s+codes?)\b",
    re.IGNORECASE
)

# Recognized PC storefronts and first-party game/publisher redemption pages.
# Aggregators and giveaway portals are intentionally not included.
OFFICIAL_HOSTS = (
    "steampowered.com", "steamcommunity.com",
    "epicgames.com", "gog.com", "itch.io",
    "humblebundle.com", "fanatical.com", "indiegala.com",
    "greenmangaming.com", "gamesplanet.com",
    "microsoft.com", "xbox.com", "ea.com", "ubisoft.com",
    "battle.net", "blizzard.com", "primegaming.amazon.com",
)


def host_matches(host, domain):
    return host == domain or host.endswith("." + domain)


def is_gamerpower_url(value):
    try:
        host = (urlparse(value).hostname or "").lower().rstrip(".")
        return host_matches(host, "gamerpower.com")
    except Exception:
        return True


def is_official_store_url(value):
    """Accept only HTTPS product/redeem pages on known official platforms."""
    try:
        parsed = urlparse(value)
        if parsed.scheme != "https" or not parsed.hostname:
            return False
        host = parsed.hostname.lower().rstrip(".")
        if is_gamerpower_url(value):
            return False
        if not any(host_matches(host, domain) for domain in OFFICIAL_HOSTS):
            return False

        path = (parsed.path or "/").lower()
        # Reject storefront landing pages, search pages and generic homepages.
        if host_matches(host, "steampowered.com"):
            return bool(re.match(r"^/(?:app|sub|bundle|account)/\d+", path))
        if host_matches(host, "steamcommunity.com"):
            return bool(re.match(r"^/(?:gid|sharedfiles|market)/", path))
        if host_matches(host, "epicgames.com"):
            return bool(re.match(r"^/(?:[a-z]{2}(?:-[a-z]{2})?/)?(?:p|product|store/p)/[^/?]+", path))
        if host_matches(host, "gog.com"):
            return bool(re.match(r"^/(?:[a-z]{2}(?:-[a-z]{2})?/)?game/[^/?]+", path))
        if host_matches(host, "itch.io"):
            return path not in ("/", "/games")
        if host_matches(host, "humblebundle.com"):
            return bool(re.match(r"^/(?:store|games)/[^/?]+", path))
        if host_matches(host, "fanatical.com"):
            return path not in ("/", "/en/", "/en")
        if host_matches(host, "indiegala.com"):
            return path not in ("/", "/store")
        if host_matches(host, "greenmangaming.com") or host_matches(host, "gamesplanet.com"):
            return path not in ("/", "/en/", "/us/")
        if host_matches(host, "microsoft.com"):
            return "/store/" in path or "/p/" in path
        if host_matches(host, "xbox.com"):
            return "/games/" in path
        if host_matches(host, "ea.com"):
            return "/games/" in path
        if host_matches(host, "ubisoft.com"):
            return "/game/" in path or "/games/" in path
        if host_matches(host, "battle.net") or host_matches(host, "blizzard.com"):
            return "/game/" in path or "/games/" in path
        if host_matches(host, "primegaming.amazon.com"):
            return path not in ("/", "/home")
        return False
    except Exception:
        return False


def direct_instruction_urls(instructions):
    """Extract absolute hrefs from HTML instructions in their original order."""
    source = html.unescape(str(instructions or ""))
    found = []
    for match in HREF_RE.finditer(source):
        candidate = next((part for part in match.groups() if part), "").strip().strip("\\\"'()")
        candidate = html.unescape(candidate)
        if candidate.startswith("//"):
            candidate = "https:" + candidate
        parsed = urlparse(candidate)
        if parsed.scheme not in ("http", "https") or not parsed.netloc:
            continue
        if is_gamerpower_url(candidate):
            continue
        if candidate not in found:
            found.append(candidate)
    return found


def request_final_url(url, method="GET", allow_gamerpower=False):
    """Follow HTTP redirects and return response.geturl(); never publish redirects."""
    if not url or (is_gamerpower_url(url) and not allow_gamerpower):
        return ""
    headers = {
        "User-Agent": USER_AGENT,
        "Accept": "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
    }
    request = urllib.request.Request(url, headers=headers, method=method)
    try:
        with urllib.request.urlopen(request, timeout=REQUEST_TIMEOUT) as response:
            final_url = response.geturl()
        return final_url if is_official_store_url(final_url) else ""
    except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError, ValueError):
        return ""


def verified_destination(item):
    # First preference: the first valid official destination embedded in instructions.
    for candidate in direct_instruction_urls(item.get("instructions")):
        if is_official_store_url(candidate):
            return candidate
        # Some instruction links are short redirectors. Resolve them on the Actions runner.
        resolved = request_final_url(candidate, "GET")
        if resolved:
            return resolved

    # Otherwise resolve GamerPower's own giveaway URL, but publish only the final
    # official store URL. The player never receives or opens the GamerPower URL.
    giveaway_url = str(item.get("open_giveaway_url") or "").strip()
    if giveaway_url and is_gamerpower_url(giveaway_url):
        resolved = request_final_url(giveaway_url, "GET", allow_gamerpower=True)
        if resolved:
            return resolved
        # Retry with HEAD for endpoints that reject GET; request_final_url follows redirects.
        resolved = request_final_url(giveaway_url, "HEAD", allow_gamerpower=True)
        if resolved:
            return resolved
    return ""


def clean_title(value):
    title = html.unescape(str(value or ""))
    # Remove common technical qualifiers, including platform/provider labels in brackets.
    previous = None
    while title != previous:
        previous = title
        title = BRACKETED_TECH_RE.sub(" ", title)
    title = NOISE_RE.sub(" ", title)
    title = re.sub(r"\s+(?:steam|epic(?:\s+games?)?|gog|itch(?:\.io)?)\s*$", "", title, flags=re.IGNORECASE)
    title = re.sub(r"\s*[-–—:|]+\s*$", "", title)
    title = re.sub(r"\s+", " ", title).strip(" \t\r\n-–—:|")
    return title or "Игровое предложение"


def is_active_pc_giveaway(item, now):
    if not isinstance(item, dict):
        return False
    if str(item.get("status", "")).strip().lower() != "active":
        return False
    if not item.get("id") or not item.get("title"):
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


def category_for(platforms, giveaway_type, destination):
    kind = str(giveaway_type or "").lower()
    host = (urlparse(destination).hostname or "").lower()
    if any(token in kind for token in ("dlc", "loot", "item")):
        return "ИГРОВОЙ ЛУТ / DLC"
    if host_matches(host, "steampowered.com"):
        return "STEAM • ИГРА"
    if host_matches(host, "epicgames.com"):
        return "EPIC GAMES • ИГРА"
    if host_matches(host, "gog.com"):
        return "GOG • ИГРА"
    if host_matches(host, "itch.io"):
        return "ITCH.IO • ИГРА"
    stores = str(platforms or "").lower()
    if "steam" in stores:
        return "STEAM • ИГРА"
    if "epic" in stores:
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
        headers={"User-Agent": USER_AGENT, "Accept": "application/json"}
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        payload = json.loads(response.read().decode("utf-8"))
    if not isinstance(payload, list):
        raise ValueError("GamerPower API did not return a JSON array")

    now = datetime.now(timezone.utc)
    # Inspect exactly the first 30 API results, then retain up to 12 verified offers.
    candidates = payload[:MAX_CANDIDATES]
    active_candidates = [item for item in candidates if is_active_pc_giveaway(item, now)]
    catalogue = []
    checked = len(active_candidates)

    # Resolve candidates concurrently to avoid serial waits on slow redirectors.
    # executor.map preserves API order, so popularity order remains deterministic.
    with ThreadPoolExecutor(max_workers=8) as executor:
        destinations = executor.map(verified_destination, active_candidates)
        for item, destination in zip(active_candidates, destinations):
            if not destination or not is_official_store_url(destination) or is_gamerpower_url(destination):
                continue

            title = clean_title(item.get("title"))
            if not title or title.lower() in ("giveaway", "free key", "dlc"):
                continue
            platforms = str(item.get("platforms") or "PC")
            giveaway_type = str(item.get("type") or "Game")
            worth = str(item.get("worth") or "N/A")
            catalogue.append({
                "id": "auto_" + str(item["id"]),
                "number": str(len(catalogue) + 1).zfill(2),
                "category": category_for(platforms, giveaway_type, destination),
                "title": title,
                "description": "Проверенная раздача. Открой официальную страницу магазина для получения игры или контента.",
                "price": calculate_price(worth, giveaway_type),
                "code": "АКТИВАЦИЯ ПО ССЫЛКЕ",
                "url": destination
            })
            if len(catalogue) >= MAX_GIVEAWAYS:
                break

    if not catalogue:
        raise RuntimeError(
            "No verified official store links found among the first "
            + str(MAX_CANDIDATES) + " API results; previous promos.json was preserved."
        )

    # Final output guard: no upstream links, redirectors, thumbnails or search URLs.
    for entry in catalogue:
        if is_gamerpower_url(entry["url"]) or not is_official_store_url(entry["url"]):
            raise ValueError("Unsafe/non-store URL reached output validation")
    with open(OUTPUT_FILE, "w", encoding="utf-8", newline="\n") as output:
        json.dump(catalogue, output, ensure_ascii=False, indent=2)
        output.write("\n")

    print("Verified " + str(len(catalogue)) + " offers from first "
          + str(MAX_CANDIDATES) + " API results; active PC entries checked: "
          + str(checked) + ".")


if __name__ == "__main__":
    main()
