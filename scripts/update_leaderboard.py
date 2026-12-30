import json
import time
import urllib.request
from datetime import datetime, timezone, timedelta

# Your club members' Chess.com usernames
PLAYERS = [
    "puccithemachine",
    "kidusyz",
    "Robel2705",
    "MATITOCOLD1",
    "nimo_5",
    "RPGamU",
    "abenu082",
]

# Grand Prix placement points
PLACEMENT_POINTS = [10, 7, 5, 3, 2, 1]
EAT = timezone(timedelta(hours=3))
HEADERS = {"User-Agent": "exhibit-chess-club/1.0 (https://etpucci.github.io/exhibitC-chess-leaderboard/)"}

def fetch_games(username, year, month):
    url = f"https://api.chess.com/pub/player/{username.lower()}/games/{year}/{month:02d}"
    req = urllib.request.Request(url, headers=HEADERS)
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            return json.loads(resp.read().decode()).get("games", [])
    except Exception:
        return []

def score_result(res):
    if res == "win":
        return 1.0
    if res in ("agreed", "repetition", "stalemate", "insufficient", "50move", "timevsinsufficient"):
        return 0.5
    return 0.0

def main():
    now_eat = datetime.now(EAT)
    year, month = now_eat.year, now_eat.month
    player_set = {p.lower() for p in PLAYERS}

    # Track game points per format for the most recent night
    stats = {p: {"rapid": 0.0, "blitz": 0.0, "bullet": 0.0} for p in PLAYERS}
    seen_games = set()

    for p in PLAYERS:
        games = fetch_games(p, year, month)
        for g in games:
            gid = g.get("url", "")
            if gid in seen_games:
                continue
            tc = g.get("time_class")
            if tc not in ("rapid", "blitz", "bullet"):
                continue

            white = g.get("white", {})
            black = g.get("black", {})
            w_user = white.get("username", "").lower()
            b_user = black.get("username", "").lower()

            # Only count games played between club members
            if w_user not in player_set or b_user not in player_set:
                continue

            end_time = datetime.fromtimestamp(g.get("end_time", 0), tz=EAT)
            # Only include games from the same calendar date (EAT)
            if end_time.date() != now_eat.date():
                continue

            seen_games.add(gid)
            for orig in PLAYERS:
                if orig.lower() == w_user:
                    stats[orig][tc] += score_result(white.get("result"))
                elif orig.lower() == b_user:
                    stats[orig][tc] += score_result(black.get("result"))

        time.sleep(0.5)  # Be polite to Chess.com API

    def assign_placement(tc):
        ranked = sorted(PLAYERS, key=lambda p: stats[p][tc], reverse=True)
        out = {}
        for i, p in enumerate(ranked):
            gp = stats[p][tc]
            if gp == 0:
                out[p] = (0.0, "DNP (0)")
            else:
                pts = PLACEMENT_POINTS[i] if i < len(PLACEMENT_POINTS) else 0.5
                label = ["1st", "2nd", "3rd", "4th", "5th", "6th"][i] if i < 6 else f"{i+1}th"
                out[p] = (pts, f"{label} ({pts})")
        return out

    blitz_map = assign_placement("blitz")
    bullet_map = assign_placement("bullet")
    rapid_map = assign_placement("rapid")

    standings = []
    for p in PLAYERS:
        pts = rapid_map[p][0] + blitz_map[p][0] + bullet_map[p][0]
        tb = round(stats[p]["rapid"] + stats[p]["blitz"] + stats[p]["bullet"], 2)
        standings.append({
            "player": p,
            "rapid": rapid_map[p][1],
            "blitz": blitz_map[p][1],
            "bullet": bullet_map[p][1],
            "pts": pts,
            "tb": tb,
        })

    standings.sort(key=lambda r: (r["pts"], r["tb"]), reverse=True)
    for idx, row in enumerate(standings, start=1):
        row["rank"] = idx

    payload = {
        "updated_at": now_eat.strftime("%Y-%m-%d %H:%M EAT"),
        "standings": standings,
    }
    with open("leaderboard.json", "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2)

if __name__ == "__main__":
    main()
