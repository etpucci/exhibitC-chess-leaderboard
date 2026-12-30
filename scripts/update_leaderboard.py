import json, time, urllib.request
from datetime import datetime, timezone, timedelta
from pathlib import Path

CLUB_SLUG = "exhibitc"
EXCLUDED_PLAYERS = {"pucci2quest"}
KNOWN_PLAYERS = ["puccithemachine","kidusyz","Robel2705","MATITOCOLD1","nimo_5","RPGamU","abenu082"]
PLACEMENT_POINTS = [10, 7, 5, 3, 2, 1]
EAT = timezone(timedelta(hours=3))
HEADERS = {"User-Agent": "exhibit-chess-club/1.0 (https://etpucci.github.io/exhibitC-chess-leaderboard/)"}
ALLOWED_TC = ("rapid", "blitz", "bullet")
MARKERS = ("exhibit-rapid", "exhibit-blitz", "exhibit-bullet")

def fetch_json(url):
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode("utf-8"))

def fetch_club_members():
    data = fetch_json(f"https://api.chess.com/pub/club/{CLUB_SLUG}/members")
    out = {}
    for b in ("weekly", "monthly", "all_time"):
        for m in data.get(b, []):
            u = (m.get("username") or "").strip() if isinstance(m, dict) else ""
            if u: out.setdefault(u.lower(), u)
    if not out: raise RuntimeError("No club members returned; refusing to overwrite.")
    return list(out.values())

def load_prev_players():
    p = Path("leaderboard.json")
    if not p.exists(): return []
    d = json.loads(p.read_text(encoding="utf-8"))
    res = []
    for n in d.get("nights", []) or []:
        if isinstance(n, dict) and isinstance(n.get("entries"), dict):
            res.extend(n["entries"].keys())
    return res

def build_players(extra=()):
    canon = {p.lower(): p for p in KNOWN_PLAYERS}
    for u in fetch_club_members() + load_prev_players() + list(extra):
        k = (u or "").strip().lower()
        if k and k not in EXCLUDED_PLAYERS: canon.setdefault(k, u.strip())
    return list(canon.values())

def is_exhibit(g):
    u = (g.get("tournament") or "").lower()
    return bool(u) and any(m in u for m in MARKERS)

def fmt_of(g):
    u = (g.get("tournament") or "").lower()
    tc = (g.get("time_class") or "").lower()
    if "rapid" in u or tc == "rapid": return "rapid"
    if "blitz" in u or tc == "blitz": return "blitz"
    if "bullet" in u or tc == "bullet": return "bullet"
    return None

def score_res(r):
    if not isinstance(r, str): return 0.0
    r = r.strip().lower()
    if r in ("win", "bye"): return 1.0
    if r in ("agreed","repetition","stalemate","insufficient","50move","timevsinsufficient"): return 0.5
    return 0.0

def leg_rank(games, fmt, eligible):
    sc, played = {}, set()
    for g in games:
        if g.get("format") != fmt: continue
        for s in ("white", "black"):
            u = (g.get(s, {}).get("username") or "").strip().lower()
            if not u or u in EXCLUDED_PLAYERS or u not in eligible: continue
            r = g.get(s, {}).get("result")
            if r: played.add(u)
            sc[u] = sc.get(u, 0.0) + score_res(r)
    return sorted(((u, sc[u]) for u in played), key=lambda kv: kv[1], reverse=True), sc

def main():
    now = datetime.now(EAT)
    yr, mo = now.year, now.month

    existing_games = []
    gp = Path("games.json")
    if gp.exists():
        try: existing_games = json.loads(gp.read_text(encoding="utf-8")).get("games", [])
        except Exception: existing_games = []

    extra_users = []
    for g in existing_games:
        for s in ("white", "black"):
            u = (g.get(s, {}).get("username") or "").strip()
            if u: extra_users.append(u)

    players = build_players(extra_users)
    eligible = {p.lower() for p in players}
    disp = {p.lower(): p for p in players}

    seen = {g.get("url") for g in existing_games if g.get("url")}
    game_log = list(existing_games)

    # Fetch current month and previous month (handles month rollover)
    months = [(yr, mo)]
    if mo == 1: months.append((yr - 1, 12))
    else: months.append((yr, mo - 1))

    for y, m in months:
        for pl in list(players):
            try:
                games = fetch_json(f"https://api.chess.com/pub/player/{pl.lower()}/games/{y}/{m:02d}").get("games", [])
            except Exception as e:
                print(f"WARN {pl} {y}-{m:02d}: {e}"); continue
            time.sleep(0.3)
            for g in games:
                gid = g.get("url") or g.get("uuid") or ""
                if not gid or gid in seen or not is_exhibit(g): continue
                fmt = fmt_of(g)
                if fmt not in ALLOWED_TC: continue
                w = (g.get("white", {}).get("username") or "").strip()
                b = (g.get("black", {}).get("username") or "").strip()
                if not w or not b or w.lower() == b.lower(): continue
                for raw in (w, b):
                    k = raw.lower()
                    if k not in EXCLUDED_PLAYERS and k not in eligible:
                        eligible.add(k); disp[k] = raw; players.append(raw)
                seen.add(gid)
                ts = g.get("end_time") or 0
                date = datetime.fromtimestamp(ts, tz=EAT).strftime("%Y-%m-%d") if ts else now.strftime("%Y-%m-%d")
                game_log.append({
                    "date": date, "format": fmt, "tournament": g.get("tournament"),
                    "url": g.get("url"), "end_time": ts, "time_class": g.get("time_class"),
                    "white": {"username": disp.get(w.lower(), w), "result": g.get("white", {}).get("result")},
                    "black": {"username": disp.get(b.lower(), b), "result": g.get("black", {}).get("result")},
                })

    by_date = {}
    for g in game_log:
        d = g.get("date")
        if d: by_date.setdefault(d, []).append(g)

    nights = []
    for date in sorted(by_date):
        gs = by_date[date]
        present = {g.get("format") for g in gs}
        night = {"date": date, "label": f"{date} Nightly", "rapidCanceled": "rapid" not in present, "entries": {}}
        for fmt in ALLOWED_TC:
            if fmt not in present: continue
            ranked, sc = leg_rank(gs, fmt, eligible)
            print(f"[{date}] {fmt}: {len(ranked)} ranked -> {[(disp.get(u,u), p) for u,p in ranked]}")
            for i, (u, _) in enumerate(ranked):
                name = disp.get(u, u)
                e = night["entries"].setdefault(name, {"rapid":"DNP","blitz":"DNP","bullet":"DNP","tbGamePts":0.0,"bountyPts":0})
                e[fmt] = i + 1
                e["tbGamePts"] = round(e["tbGamePts"] + sc.get(u, 0.0), 2)
        for e in night["entries"].values():
            for fmt in ALLOWED_TC: e.setdefault(fmt, "DNP")
        nights.append(night)

    payload = {"updated_at": now.strftime("%Y-%m-%d %H:%M EAT"), "nights": nights}
    game_log.sort(key=lambda x: x.get("end_time") or 0, reverse=True)

    Path("leaderboard.json").write_text(json.dumps(payload, indent=2), encoding="utf-8")
    Path("games.json").write_text(json.dumps({"updated_at": payload["updated_at"], "games": game_log}, indent=2), encoding="utf-8")
    print(f"Wrote leaderboard.json ({len(nights)} night(s)) and games.json ({len(game_log)} game(s)).")

if __name__ == "__main__":
    main()
