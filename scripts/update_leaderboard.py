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
EXHIBIT_MARKERS = (
    "exhibit-rapid",
    "exhibit-blitz",
    "exhibit-bullet",
)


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
    canonical = {p.lower(): p for p in KNOWN_PLAYERS}

    for username in fetch_club_members() + load_previous_players():
        key = username.strip().lower()
        if key and key not in EXCLUDED_PLAYERS:
            canonical.setdefault(key, username.strip())

    return list(canonical.values())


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
    return any(marker in url for marker in EXHIBIT_MARKERS)


def tournament_format(game):
    url = (game.get("tournament") or "").lower()
    tc = (game.get("time_class") or "").lower()
    if "rapid" in url or tc == "rapid":
        return "rapid"
    if "blitz" in url or tc == "blitz":
        return "blitz"
    if "bullet" in url or tc == "bullet":
        return "bullet"
    return None


def score_result(res):
    if not isinstance(res, str):
        return 0.0
    r = res.strip().lower()
    if r in ("win", "bye"):
        return 1.0
    if r in (
        "agreed",
        "repetition",
        "stalemate",
        "insufficient",
        "50move",
        "timevsinsufficient",
    ):
        return 0.5
    return 0.0


def leg_placement(games, fmt, eligible):
    scores = {}
    played = set()

    for g in games:
        if tournament_format(g) != fmt:
            continue
        for side in ("white", "black"):
            raw = g.get(side, {}).get("username")
            u = (raw or "").strip().lower()
            if not u or u in EXCLUDED_PLAYERS or u not in eligible:
                continue
            res = g.get(side, {}).get("result")
            if res:
                played.add(u)
            scores[u] = scores.get(u, 0.0) + score_result(res)

    ranked = sorted(
        ((u, scores[u]) for u in played),
        key=lambda kv: kv[1],
        reverse=True,
    )
    return ranked, scores


def load_existing_games():
    path = Path("games.json")
    if not path.exists():
        return []
    with path.open("r", encoding="utf-8") as f:
        data = json.load(f)
    return data.get("games", []) if isinstance(data, dict) else []


def main():
    now_eat = datetime.now(EAT)
    year, month = now_eat.year, now_eat.month

    players = build_player_list()
    eligible = {p.lower() for p in players}
    display = {p.lower(): p for p in players}

    games_by_date = {}
    seen_games = set()
    game_log = []

    # Merge previously saved games so all-time history is preserved
    for old_g in load_existing_games():
        gid = old_g.get("url") or ""
        if gid and gid not in seen_games:
            seen_games.add(gid)
            game_log.append(old_g)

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
            fmt = tournament_format(g)
            if fmt not in ALLOWED_TIME_CLASSES:
                continue

            white_raw = (g.get("white", {}).get("username") or "").strip()
            black_raw = (g.get("black", {}).get("username") or "").strip()
            if not white_raw or not black_raw or white_raw.lower() == black_raw.lower():
                continue

            for raw in (white_raw, black_raw):
                key = raw.lower()
                if key not in EXCLUDED_PLAYERS and key not in eligible:
                    eligible.add(key)
                    display[key] = raw
                    players.append(raw)

            seen_games.add(gid)
            end_time = g.get("end_time") or 0
            date = (
                datetime.fromtimestamp(end_time, tz=EAT).strftime("%Y-%m-%d")
                if end_time
                else now_eat.strftime("%Y-%m-%d")
            )
            games_by_date.setdefault(date, []).append(g)

            game_log.append({
                "date": date,
                "format": fmt,
                "tournament": g.get("tournament"),
                "url": g.get("url"),
                "end_time": end_time,
                "time_class": g.get("time_class"),
                "white": {
                    "username": display.get(white_raw.lower(), white_raw),
                    "result": g.get("white", {}).get("result"),
                },
                "black": {
                    "username": display.get(black_raw.lower(), black_raw),
                    "result": g.get("black", {}).get("result"),
                },
            })

    nights = []
    for date in sorted(games_by_date):
        games = games_by_date[date]
        present_formats = {tournament_format(g) for g in games}

        night = {
            "date": date,
            "label": f"{date} Nightly",
            "rapidCanceled": "rapid" not in present_formats,
            "entries": {},
        }

        for fmt in ("rapid", "blitz", "bullet"):
            if fmt not in present_formats:
                continue

            ranked, scores = leg_placement(games, fmt, eligible)
            print(
                f"[{date}] {fmt}: {len(ranked)} ranked players -> "
                f"{[(display.get(u, u), pts) for u, pts in ranked]}"
            )

            for idx, (u, _) in enumerate(ranked):
                rank = idx + 1
                name = display.get(u, u)
                entry = night["entries"].setdefault(
                    name,
                    {
                        "rapid": "DNP",
                        "blitz": "DNP",
                        "bullet": "DNP",
                        "tbGamePts": 0.0,
                        "bountyPts": 0,
                    },
                )
                entry[fmt] = rank
                entry["tbGamePts"] = round(
                    entry["tbGamePts"] + scores.get(u, 0.0), 2
                )

        for entry in night["entries"].values():
            for fmt in ("rapid", "blitz", "bullet"):
                entry.setdefault(fmt, "DNP")

        nights.append(night)

    payload = {
        "updated_at": now_eat.strftime("%Y-%m-%d %H:%M EAT"),
        "nights": nights,
    }

    game_log.sort(key=lambda x: x.get("end_time") or 0, reverse=True)

    with open("leaderboard.json", "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2)

    with open("games.json", "w", encoding="utf-8") as f:
        json.dump(
            {"updated_at": payload["updated_at"], "games": game_log},
            f,
            indent=2,
        )


if __name__ == "__main__":
    main()
