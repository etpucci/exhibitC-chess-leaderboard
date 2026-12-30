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

# Tournament URL substrings that count as official Exhibit C events.
# Add one entry per tournament ID you run (or use the slug pattern).
# Example: "exhibit-bullet-31370382" matches the URL you sent.
EXHIBIT_TOURNAMENT_MARKERS = [
    "exhibit-bullet-",
    "exhibit-blitz-",
    "exhibit-rapid-",
    "exhibit-gauntlet-",
    # add more exact IDs here if the slug pattern changes
]


def fetch_json(url):
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read().decode("utf-8"))


def fetch_club_members():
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
    for night in old_data.get("nights", []) or []:
        entries = night.get("entries", {}) if isinstance(night, dict) else {}
        if isinstance(entries, dict):
            players.extend(entries.keys())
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


def fetch_player_games(username, year, month):
    url = (
        f"https://api.chess.com/pub/player/{username.lower()}"
        f"/games/{year}/{month:02d}"
    )
    return fetch_json(url).get("games", [])


def is_exhibit_tournament(game):
    url = (game.get("tournament") or "").lower()
    if not url:
        return False
    return any(marker in url for marker in EXHIBIT_TOURNAMENT_MARKERS)


def tournament_key(game):
    """Stable key for grouping games into one tournament night."""
    url = game.get("tournament") or ""
    # e.g. https://www.chess.com/tournament/live/exhibit-bullet-31370382
    return url.rstrip("/").split("/")[-1] or url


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


def leg_placement(games, time_class, eligible):
    """Placement points for one leg (one tournament, one time_class)."""
    scores = {}
    for g in games:
        if g.get("time_class") != time_class:
            continue
        for side in ("white", "black"):
            u = (g.get(side, {}).get("username") or "").lower()
            if not u or u in EXCLUDED_PLAYERS or u not in eligible:
                continue
            scores[u] = scores.get(u, 0.0) + score_result(
                g.get(side, {}).get("result")
            )
    ranked = sorted(scores.items(), key=lambda kv: kv[1], reverse=True)
    return ranked, scores


def main():
    now_eat = datetime.now(EAT)
    year, month = now_eat.year, now_eat.month

    players = build_player_list()
    eligible = {p.lower() for p in players}
    display = {p.lower(): p for p in players}

    # Collect all official tournament games across members.
    tournaments = {}  # key -> {"url": ..., "games": {...}}
    seen_games = set()

    for player in players:
        try:
            games = fetch_player_games(player, year, month)
        except Exception as e:
            print(f"WARN: failed to fetch games for {player}: {e}")
            continue
        time.sleep(0.4)

        for g in games:
            gid = g.get("url") or g.get("uuid") or ""
            if not gid or gid in seen_games:
                continue
            if not is_exhibit_tournament(g):
                continue
            tc = g.get("time_class")
            if tc not in ALLOWED_TIME_CLASSES:
                continue

            # ensure every participant is known
            for side in ("white", "black"):
                raw = g.get(side, {}).get("username")
                key = (raw or "").strip().lower()
                if key and key not in EXCLUDED_PLAYERS and key not in eligible:
                    eligible.add(key)
                    display[key] = raw.strip()
                    players.append(raw.strip())

            seen_games.add(gid)
            tkey = tournament_key(g)
            t = tournaments.setdefault(tkey, {"url": g.get("tournament"), "games": []})
            t["games"].append(g)

    # Build one night per tournament.
    nights = []
    for tkey, t in tournaments.items():
        games = t["games"]
        present_classes = {g.get("time_class") for g in games}

        # Determine night date: use latest end_time among games (EAT).
        end_times = [g.get("end_time", 0) for g in games if g.get("end_time")]
        if end_times:
            date = datetime.fromtimestamp(max(end_times), tz=EAT).strftime("%Y-%m-%d")
        else:
            date = now_eat.strftime("%Y-%m-%d")

        night = {
            "date": date,
            "label": f"{date} · {tkey}",
            "rapidCanceled": "rapid" not in present_classes,
            "entries": {},
        }

        for tc in ("rapid", "blitz", "bullet"):
            if tc not in present_classes:
                continue

            ranked, scores = leg_placement(games, tc, eligible)
            for idx, (u, _) in enumerate(ranked):
                rank = idx + 1
                place_pts = (
                    PLACEMENT_POINTS[idx]
                    if idx < len(PLACEMENT_POINTS)
                    else 0.5
                )
                name = display.get(u, u)
                entry = night["entries"].setdefault(name, {
                    "rapid": "DNP", "blitz": "DNP", "bullet": "DNP",
                    "tbGamePts": 0.0, "bountyPts": 0,
                })
                entry[tc] = rank
                entry["tbGamePts"] = round(
                    entry["tbGamePts"] + scores.get(u, 0.0), 2
                )

        # anyone who played no leg gets DNP
        for entry in night["entries"].values():
            for tc in ("rapid", "blitz", "bullet"):
                entry.setdefault(tc, "DNP")

        nights.append(night)

    # If multiple tournaments share the same date (e.g. Rapid + Blitz + Bullet
    # as separate URLs), merge them into one night.
    merged = {}
    for n in nights:
        d = n["date"]
        if d not in merged:
            merged[d] = {
                "date": d,
                "label": f"{d} Nightly",
                "rapidCanceled": True,
                "entries": {},
            }
        m = merged[d]
        if not n["rapidCanceled"]:
            m["rapidCanceled"] = False
        for name, e in n["entries"].items():
            tgt = m["entries"].setdefault(name, {
                "rapid": "DNP", "blitz": "DNP", "bullet": "DNP",
                "tbGamePts": 0.0, "bountyPts": 0,
            })
            for tc in ("rapid", "blitz", "bullet"):
                if e.get(tc) != "DNP":
                    tgt[tc] = e[tc]
            tgt["tbGamePts"] = round(tgt["tbGamePts"] + e.get("tbGamePts", 0.0), 2)

    nights = sorted(merged.values(), key=lambda n: n["date"])

    payload = {
        "updated_at": now_eat.strftime("%Y-%m-%d %H:%M EAT"),
        "nights": nights,
    }

    with open("leaderboard.json", "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2)


if __name__ == "__main__":
    main()
    
