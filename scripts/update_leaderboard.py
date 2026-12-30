import json
import time
import urllib.request
from datetime import datetime, timezone, timedelta
from pathlib import Path

CLUB_SLUG = "exhibitc"
EXCLUDED_PLAYERS = {"pucci2quest"}

KNOWN_PLAYERS = [
    "puccithemachine",
    "kidusyz",
    "Robel2705",
    "MATITOCOLD1",
    "nimo_5",
    "RPGamU",
    "abenu082",
]

PLACEMENT_POINTS = [10, 7, 5, 3, 2, 1]
EAT = timezone(timedelta(hours=3))
HEADERS = {
    "User-Agent": (
        "exhibit-chess-club/1.0 "
        "(https://etpucci.github.io/exhibitC-chess-leaderboard/)"
    )
}
ALLOWED_TIME_CLASSES = ("rapid", "blitz", "bullet")


def fetch_json(url):
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read().decode("utf-8"))


def fetch_club_members():
    """Return deduplicated usernames from all Chess.com membership buckets."""
    url = f"https://api.chess.com/pub/club/{CLUB_SLUG}/members"
    data = fetch_json(url)

    players_by_lower = {}
    for bucket in ("weekly", "monthly", "all_time"):
        members = data.get(bucket)
        if not isinstance(members, list):
            raise ValueError(f"Unexpected Chess.com club-members response: {bucket}")

        for member in members:
            username = member.get("username") if isinstance(member, dict) else None
            if isinstance(username, str) and username.strip():
                players_by_lower.setdefault(username.strip().lower(), username.strip())

    if not players_by_lower:
        raise RuntimeError(
            "Chess.com returned no club members. Refusing to overwrite leaderboard.json."
        )

    return list(players_by_lower.values())


def load_previous_players():
    path = Path("leaderboard.json")
    if not path.exists():
        return []
    with path.open("r", encoding="utf-8") as f:
        old_data = json.load(f)

    players = []
    # New shape: nights[] -> entries{}
    for night in old_data.get("nights", []) or []:
        entries = night.get("entries", {}) if isinstance(night, dict) else {}
        if isinstance(entries, dict):
            players.extend(entries.keys())
    # Backwards compat: old standings[]
    for row in old_data.get("standings", []) or []:
        if isinstance(row, dict):
            username = row.get("player")
            if isinstance(username, str) and username.strip():
                players.append(username.strip())
    return players


def build_player_list():
    combined = fetch_club_members() + KNOWN_PLAYERS + load_previous_players()
    players_by_lower = {}
    for username in combined:
        key = username.strip().lower()
        if key and key not in EXCLUDED_PLAYERS:
            players_by_lower.setdefault(key, username.strip())
    return list(players_by_lower.values())


def fetch_club_matches():
    """Finished club matches, newest first."""
    url = f"https://api.chess.com/pub/club/{CLUB_SLUG}/matches"
    data = fetch_json(url)
    finished = data.get("finished", [])
    return sorted(finished, key=lambda m: m.get("end_time", 0), reverse=True)


def fetch_match_games(match_url):
    """All games (all boards) for one club match."""
    return fetch_json(match_url.rstrip("/") + "/games").get("games", [])


def score_result(res):
    if res == "win":
        return 1.0
    if res in (
        "agreed",
        "repetition",
        "stalemate",
        "insufficient",
        "50move",
        "timevsinsufficient",
    ):
        return 0.5
    return 0.0


def normalize_username(name):
    return name.strip().lower() if isinstance(name, str) else ""


def leg_placement(leg_games, time_class, eligible):
    """
    Placement points for ONE leg (one club match, one time_class).
    Only participants in that leg get points; non-participants are DNP=0.
    """
    scores = {}
    for g in leg_games:
        if g.get("time_class") != time_class:
            continue
        for side in ("white", "black"):
            u = normalize_username(g.get(side, {}).get("username"))
            if not u or u in EXCLUDED_PLAYERS or u not in eligible:
                continue
            scores[u] = scores.get(u, 0.0) + score_result(
                g.get(side, {}).get("result")
            )

    ranked = sorted(scores.items(), key=lambda kv: kv[1], reverse=True)
    out = {}
    for idx, (u, _) in enumerate(ranked):
        out[u] = PLACEMENT_POINTS[idx] if idx < len(PLACEMENT_POINTS) else 0.5
    return out, scores


def main():
    now_eat = datetime.now(EAT)

    players = build_player_list()
    eligible = {p.lower() for p in players}
    display_name = {p.lower(): p for p in players}

    matches = fetch_club_matches()
    nights_by_date = {}  # date -> night dict

    for match in matches:
        end_time = datetime.fromtimestamp(match.get("end_time", 0), tz=EAT)
        date = end_time.strftime("%Y-%m-%d")
        match_url = match.get("url")
        if not match_url:
            continue

        try:
            games = fetch_match_games(match_url)
        except Exception as e:
            print(f"WARN: failed to fetch match {match_url}: {e}")
            continue
        time.sleep(0.5)

        # Add any match participants not yet known.
        for g in games:
            for side in ("white", "black"):
                raw = g.get(side, {}).get("username")
                key = normalize_username(raw)
                if key and key not in EXCLUDED_PLAYERS and key not in eligible:
                    eligible.add(key)
                    display_name[key] = raw.strip()
                    players.append(raw.strip())

        # Group by time_class within this match/leg.
        leg_games = [g for g in games if g.get("time_class") in ALLOWED_TIME_CLASSES]
        if not leg_games:
            continue

        # A leg is one time_class block inside this match.
        present_classes = {g.get("time_class") for g in leg_games}

        night = nights_by_date.setdefault(date, {
            "date": date,
            "label": f"{date} Nightly",
            "rapidCanceled": True,
            "entries": {},
        })

        for tc in ("rapid", "blitz", "bullet"):
            if tc not in present_classes:
                if tc == "rapid":
                    night["rapidCanceled"] = True
                continue

            if tc == "rapid":
                night["rapidCanceled"] = False

            pts_map, game_pts = leg_placement(leg_games, tc, eligible)

            for key, place_pts in pts_map.items():
                name = display_name.get(key, key)
                entry = night["entries"].setdefault(name, {
                    "rapid": "DNP", "blitz": "DNP", "bullet": "DNP",
                    "tbGamePts": 0.0, "bountyPts": 0,
                })
                # store rank label, not raw points, so the page can render it
                ranked_keys = sorted(game_pts, key=lambda k: game_pts[k], reverse=True)
                rank = ranked_keys.index(key) + 1
                entry[tc] = rank
                entry["tbGamePts"] = round(entry["tbGamePts"] + game_pts.get(key, 0.0), 2)

    # Fill missing formats as DNP
    for night in nights_by_date.values():
        for entry in night["entries"].values():
            for tc in ("rapid", "blitz", "bullet"):
                entry.setdefault(tc, "DNP")
            entry.setdefault("tbGamePts", 0.0)
            entry.setdefault("bountyPts", 0)

    nights = sorted(nights_by_date.values(), key=lambda n: n["date"])

    payload = {
        "updated_at": now_eat.strftime("%Y-%m-%d %H:%M EAT"),
        "nights": nights,
    }

    with open("leaderboard.json", "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2)


if __name__ == "__main__":
    main()
