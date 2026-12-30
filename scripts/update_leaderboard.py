import json
import time
import urllib.request
from datetime import datetime, timezone, timedelta
from pathlib import Path

CLUB_SLUG = "exhibitc"
EXCLUDED_PLAYERS = {"pucci2quest"}

# Keep these known players as a safety net while membership discovery is introduced.
# New members are discovered automatically from Chess.com's club-members endpoint.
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


def fetch_json(url):
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read().decode("utf-8"))


def fetch_club_players():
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
    """Keep previously listed players visible if they later leave the active buckets."""
    path = Path("leaderboard.json")
    if not path.exists():
        return []

    with path.open("r", encoding="utf-8") as f:
        old_data = json.load(f)

    standings = old_data.get("standings", [])
    if not isinstance(standings, list):
        raise ValueError("Existing leaderboard.json has an invalid standings field.")

    players = []
    for row in standings:
        if isinstance(row, dict):
            username = row.get("player")
            if isinstance(username, str) and username.strip():
                players.append(username.strip())
    return players


def build_player_list():
    # Merge current club members, known original members, and previously listed players.
    # This keeps old leaderboard names while discovering future members.
    combined = fetch_club_players() + KNOWN_PLAYERS + load_previous_players()

    players_by_lower = {}
    for username in combined:
        key = username.lower()
        if key not in EXCLUDED_PLAYERS:
            players_by_lower.setdefault(key, username)

    return list(players_by_lower.values())


def fetch_games(username, year, month):
    url = (
        f"https://api.chess.com/pub/player/{username.lower()}"
        f"/games/{year}/{month:02d}"
    )
    # Let errors propagate: a failed request must not be mistaken for DNP.
    return fetch_json(url).get("games", [])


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


def main():
    now_eat = datetime.now(EAT)
    year, month = now_eat.year, now_eat.month

    # Resolve membership before calculating anything.
    players = build_player_list()
    player_set = {p.lower() for p in players}

    stats = {
        p: {"rapid": 0.0, "blitz": 0.0, "bullet": 0.0}
        for p in players
    }
    seen_games = set()

    for player in players:
        games = fetch_games(player, year, month)

        for game in games:
            game_id = game.get("url", "")
            if not game_id or game_id in seen_games:
                continue

            time_class = game.get("time_class")
            if time_class not in ("rapid", "blitz", "bullet"):
                continue

            white = game.get("white", {})
            black = game.get("black", {})
            white_user = white.get("username", "").lower()
            black_user = black.get("username", "").lower()

            # Only count games played between included club members.
            if white_user not in player_set or black_user not in player_set:
                continue

            end_time = datetime.fromtimestamp(game.get("end_time", 0), tz=EAT)
            if end_time.date() != now_eat.date():
                continue

            seen_games.add(game_id)
            for original_name in players:
                if original_name.lower() == white_user:
                    stats[original_name][time_class] += score_result(
                        white.get("result")
                    )
                elif original_name.lower() == black_user:
                    stats[original_name][time_class] += score_result(
                        black.get("result")
                    )

        time.sleep(0.5)

    def assign_placement(time_class):
        ranked = sorted(
            players,
            key=lambda player: stats[player][time_class],
            reverse=True,
        )
        output = {}
        for index, player in enumerate(ranked):
            game_points = stats[player][time_class]
            if game_points == 0:
                output[player] = (0.0, "DNP (0)")
            else:
                points = (
                    PLACEMENT_POINTS[index]
                    if index < len(PLACEMENT_POINTS)
                    else 0.5
                )
                labels = ["1st", "2nd", "3rd", "4th", "5th", "6th"]
                label = labels[index] if index < len(labels) else f"{index + 1}th"
                output[player] = (points, f"{label} ({points})")
        return output

    blitz_map = assign_placement("blitz")
    bullet_map = assign_placement("bullet")
    rapid_map = assign_placement("rapid")

    standings = []
    for player in players:
        points = (
            rapid_map[player][0]
            + blitz_map[player][0]
            + bullet_map[player][0]
        )
        tie_break = round(
            stats[player]["rapid"]
            + stats[player]["blitz"]
            + stats[player]["bullet"],
            2,
        )
        standings.append(
            {
                "player": player,
                "rapid": rapid_map[player][1],
                "blitz": blitz_map[player][1],
                "bullet": bullet_map[player][1],
                "pts": points,
                "tb": tie_break,
            }
        )

    standings.sort(
        key=lambda row: (row["pts"], row["tb"]),
        reverse=True,
    )
    for rank, row in enumerate(standings, start=1):
        row["rank"] = rank

    payload = {
        "updated_at": now_eat.strftime("%Y-%m-%d %H:%M EAT"),
        "standings": standings,
    }

    # Write only after all API calls and calculations have succeeded.
    with open("leaderboard.json", "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2)


if __name__ == "__main__":
    main()
