import json, time, urllib.request
from datetime import datetime, timezone, timedelta
from pathlib import Path

CLUB_SLUG = "exhibitc"
BOSS_USER = "puccithemachine"
BOSSES = {"puccithemachine", "pucci2quest"}
EXCLUDED_PLAYERS = {"pucci2quest"}
KNOWN_PLAYERS = ["puccithemachine","kidusyz","Robel2705","MATITOCOLD1","nimo_5","RPGamU","abenu082"]
PLACEMENT_POINTS = [10, 7, 5, 3, 2, 1]
EAT = timezone(timedelta(hours=3))
HEADERS = {"User-Agent": "exhibit-chess-club/3.0 (https://etpucci.github.io/exhibitC-chess-leaderboard/)"}
ALLOWED_TC = ("rapid", "blitz", "bullet")
MARKERS = ("exhibit-rapid", "exhibit-blitz", "exhibit-bullet")
HUNT_OVR = {"2026-12-28": "2027-01-02"}

def fetch_json(url, retries=3):
    last = None
    for i in range(retries):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=20) as r:
                return json.loads(r.read().decode("utf-8"))
        except Exception as e:
            last = e
            time.sleep(1.2 * (i + 1))
    raise last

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

def add_days(d, n):
    return (datetime.strptime(d, "%Y-%m-%d") + timedelta(days=n)).strftime("%Y-%m-%d")

def monday_of(d):
    dt = datetime.strptime(d, "%Y-%m-%d")
    return add_days(d, -dt.weekday())

def hunt_date(monday):
    if monday in HUNT_OVR: return HUNT_OVR[monday]
    h = 7
    for c in monday: h = (h * 31 + ord(c)) & 0xFFFFFFFF
    return add_days(monday, h % 7)

def rank_pts(rank, canceled=False):
    if canceled or rank in ("DNP", None): return 0.0
    i = int(rank) - 1
    return PLACEMENT_POINTS[i] if 0 <= i < len(PLACEMENT_POINTS) else 0.5

def leg_rank(games, fmt, eligible):
    sc, played, opps = {}, set(), {}
    for g in games:
        if g.get("format") != fmt: continue
        w = (g.get("white", {}).get("username") or "").strip().lower()
        b = (g.get("black", {}).get("username") or "").strip().lower()
        for u, o in ((w, b), (b, w)):
            if not u or u in EXCLUDED_PLAYERS or u not in eligible: continue
            r = g.get("white" if u == w else "black", {}).get("result")
            if r: played.add(u)
            sc[u] = sc.get(u, 0.0) + score_res(r)
            if o and o not in EXCLUDED_PLAYERS: opps.setdefault(u, []).append(o)
    def buchholz(u): return sum(sc.get(o, 0.0) for o in opps.get(u, []))
    ranked = sorted(((u, sc[u], buchholz(u)) for u in played), key=lambda t: (t[1], t[2]), reverse=True)
    return [(u, p) for u, p, _ in ranked], sc

def non_boss_players(nights):
    ps = set()
    for n in nights:
        for p in n["entries"]:
            if p.lower() not in {b.lower() for b in BOSSES}: ps.add(p)
    return sorted(ps)

def compute_weekly_target(prev_nights, all_players):
    """Best avg placement from prev week among NON-BOSS players (min 3 legs), else season leader non-boss."""
    avgs = []
    for p in all_players:
        if p.lower() in {b.lower() for b in BOSSES}: continue
        pl = []
        for n in prev_nights:
            e = n["entries"].get(p, {})
            for f in ALLOWED_TC:
                if f == "rapid" and n.get("rapidCanceled"): continue
                v = e.get(f)
                if isinstance(v, (int, float)) and v > 0: pl.append(v)
        if len(pl) >= 3:
            avgs.append((sum(pl) / len(pl), -len(pl), p))
    if avgs:
        avgs.sort()
        return avgs[0][2]
    scores = {}
    for p in all_players:
        if p.lower() in {b.lower() for b in BOSSES}: continue
        for n in prev_nights:
            e = n["entries"].get(p, {})
            scores[p] = scores.get(p, 0.0) + rank_pts(e.get("rapid"), n.get("rapidCanceled")) + rank_pts(e.get("blitz")) + rank_pts(e.get("bullet"))
    return max(scores, key=scores.get) if scores else None

def compute_daily_target(date_str, present_names):
    """Rotate daily +2 mini-bounty target among non-boss players present that night."""
    pool = sorted(p for p in present_names if p.lower() not in {b.lower() for b in BOSSES})
    if not pool: return None
    h = 11
    for c in date_str: h = (h * 31 + ord(c)) & 0xFFFFFFFF
    return pool[h % len(pool)]

def main():
    now = datetime.now(EAT)
    yr, mo = now.year, now.month
    existing_games = []
    gp = Path("games.json")
    if gp.exists():
        try: existing_games = json.loads(gp.read_text(encoding="utf-8")).get("games", [])
        except Exception: existing_games = []

    extra = [u for g in existing_games for s in ("white","black") if (u := (g.get(s, {}).get("username") or "").strip())]
    players = build_players(extra)
    eligible = {p.lower() for p in players}
    disp = {p.lower(): p for p in players}
    seen = {g.get("url") for g in existing_games if g.get("url")}
    game_log = list(existing_games)

    months = [(yr, mo)]
    if mo == 1: months.append((yr - 1, 12))
    else: months.append((yr, mo - 1))

    for y, m in months:
        for pl in list(players):
            try:
                games = fetch_json(f"https://api.chess.com/pub/player/{pl.lower()}/games/{y}/{m:02d}").get("games", [])
            except Exception as e:
                print(f"WARN {pl} {y}-{m:02d}: {e}"); continue
            time.sleep(0.25)
            for g in games:
                gid = g.get("url") or g.get("uuid") or ""
                if not gid or gid in seen or not is_exhibit(g): continue
                fmt = fmt_of(g)
                if fmt not in ALLOWED_TC: continue
                w_obj, b_obj = g.get("white", {}), g.get("black", {})
                w = (w_obj.get("username") or "").strip()
                b = (b_obj.get("username") or "").strip()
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
                    "white": {"username": disp.get(w.lower(), w), "result": w_obj.get("result"), "rating": w_obj.get("rating")},
                    "black": {"username": disp.get(b.lower(), b), "result": b_obj.get("result"), "rating": b_obj.get("rating")},
                })

    game_log.sort(key=lambda x: x.get("end_time") or 0)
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
            for i, (u, _) in enumerate(ranked):
                name = disp.get(u, u)
                e = night["entries"].setdefault(name, {"rapid":"DNP","blitz":"DNP","bullet":"DNP","tbGamePts":0.0,"bountyPts":0,"completerPts":0,"bossPts":0,"dailyPts":0,"weeklyPts":0})
                e[fmt] = i + 1
                e["tbGamePts"] = round(e["tbGamePts"] + sc.get(u, 0.0), 2)
        for e in night["entries"].values():
            for fmt in ALLOWED_TC: e.setdefault(fmt, "DNP")
            # Gauntlet Completer +1 (all non-canceled legs played: 3 if rapid ran, else 2)
            req = 2 if night["rapidCanceled"] else 3
            played_legs = sum(1 for f in ALLOWED_TC if e.get(f) != "DNP")
            if played_legs >= req and played_legs > 0:
                e["completerPts"] = 1
                e["bountyPts"] = e.get("bountyPts", 0) + 1
        nights.append(night)

    # Compute Weekly rollover & Daily mini-bounty + Boss bounty
    # Group nights by Monday
    by_week = {}
    for n in nights:
        by_week.setdefault(monday_of(n["date"]), []).append(n)

    sorted_mondays = sorted(by_week.keys())
    unclaimed_streak = 0
    for m in sorted_mondays:
        wn = by_week[m]
        hdate = hunt_date(m)
        target = compute_weekly_target([x for mm in sorted_mondays if mm < m for x in by_week[mm]], players)
        pot = 5 + 2 * min(unclaimed_streak, 2)
        claimed = False
        for n in wn:
            d = n["date"]
            # Daily target rotation
            present_names = list(n["entries"].keys())
            d_target = compute_daily_target(d, present_names)
            n["dailyTarget"] = d_target
            n["weeklyTarget"] = target if d == hdate else None
            n["weeklyPot"] = pot if d == hdate else None
            n["bossUser"] = BOSS_USER

            tl = (target or "").lower()
            dl = (d_target or "").lower()
            boss_l = BOSS_USER.lower()
            awarded_week = set()
            awarded_daily = set()
            awarded_boss = set()

            for g in by_date.get(d, []):
                w_name = g["white"]["username"]; b_name = g["black"]["username"]
                wl, bl = w_name.lower(), b_name.lower()
                wr = g["white"]["result"] == "win"
                br = g["black"]["result"] == "win"
                dr = not wr and not br

                # Boss bounty: beat boss +5, draw boss +2 (for non-boss player)
                if d == hdate or True:
                    if wl == boss_l and bl not in {x.lower() for x in BOSSES}:
                        if br and bl not in awarded_boss:
                            awarded_boss.add(bl)
                            wn_name = disp.get(bl, b_name)
                            e = n["entries"].setdefault(wn_name, {"rapid":"DNP","blitz":"DNP","bullet":"DNP","tbGamePts":0.0,"bountyPts":0,"completerPts":0,"bossPts":0,"dailyPts":0,"weeklyPts":0})
                            e["bossPts"] = e.get("bossPts", 0) + 5
                            e["bountyPts"] = e.get("bountyPts", 0) + 5
                        elif dr and bl not in awarded_boss:
                            awarded_boss.add(bl)
                            wn_name = disp.get(bl, b_name)
                            e = n["entries"].setdefault(wn_name, {"rapid":"DNP","blitz":"DNP","bullet":"DNP","tbGamePts":0.0,"bountyPts":0,"completerPts":0,"bossPts":0,"dailyPts":0,"weeklyPts":0})
                            e["bossPts"] = e.get("bossPts", 0) + 2
                            e["bountyPts"] = e.get("bountyPts", 0) + 2
                    elif bl == boss_l and wl not in {x.lower() for x in BOSSES}:
                        if wr and wl not in awarded_boss:
                            awarded_boss.add(wl)
                            wn_name = disp.get(wl, w_name)
                            e = n["entries"].setdefault(wn_name, {"rapid":"DNP","blitz":"DNP","bullet":"DNP","tbGamePts":0.0,"bountyPts":0,"completerPts":0,"bossPts":0,"dailyPts":0,"weeklyPts":0})
                            e["bossPts"] = e.get("bossPts", 0) + 5
                            e["bountyPts"] = e.get("bountyPts", 0) + 5
                        elif dr and wl not in awarded_boss:
                            awarded_boss.add(wl)
                            wn_name = disp.get(wl, w_name)
                            e = n["entries"].setdefault(wn_name, {"rapid":"DNP","blitz":"DNP","bullet":"DNP","tbGamePts":0.0,"bountyPts":0,"completerPts":0,"bossPts":0,"dailyPts":0,"weeklyPts":0})
                            e["bossPts"] = e.get("bossPts", 0) + 2
                            e["bountyPts"] = e.get("bountyPts", 0) + 2

                # Weekly target (on hunt date)
                if d == hdate and tl:
                    if wl == tl and br:
                        wn_name = disp.get(bl, b_name)
                        if bl not in awarded_week:
                            awarded_week.add(bl); claimed = True
                            e = n["entries"].setdefault(wn_name, {"rapid":"DNP","blitz":"DNP","bullet":"DNP","tbGamePts":0.0,"bountyPts":0,"completerPts":0,"bossPts":0,"dailyPts":0,"weeklyPts":0})
                            e["weeklyPts"] = e.get("weeklyPts", 0) + pot
                            e["bountyPts"] = e.get("bountyPts", 0) + pot
                    elif bl == tl and wr:
                        wn_name = disp.get(wl, w_name)
                        if wl not in awarded_week:
                            awarded_week.add(wl); claimed = True
                            e = n["entries"].setdefault(wn_name, {"rapid":"DNP","blitz":"DNP","bullet":"DNP","tbGamePts":0.0,"bountyPts":0,"completerPts":0,"bossPts":0,"dailyPts":0,"weeklyPts":0})
                            e["weeklyPts"] = e.get("weeklyPts", 0) + pot
                            e["bountyPts"] = e.get("bountyPts", 0) + pot

                # Daily target (+2)
                if dl:
                    if wl == dl and br:
                        wn_name = disp.get(bl, b_name)
                        if bl not in awarded_daily:
                            awarded_daily.add(bl)
                            e = n["entries"].setdefault(wn_name, {"rapid":"DNP","blitz":"DNP","bullet":"DNP","tbGamePts":0.0,"bountyPts":0,"completerPts":0,"bossPts":0,"dailyPts":0,"weeklyPts":0})
                            e["dailyPts"] = e.get("dailyPts", 0) + 2
                            e["bountyPts"] = e.get("bountyPts", 0) + 2
                    elif bl == dl and wr:
                        wn_name = disp.get(wl, w_name)
                        if wl not in awarded_daily:
                            awarded_daily.add(wl)
                            e = n["entries"].setdefault(wn_name, {"rapid":"DNP","blitz":"DNP","bullet":"DNP","tbGamePts":0.0,"bountyPts":0,"completerPts":0,"bossPts":0,"dailyPts":0,"weeklyPts":0})
                            e["dailyPts"] = e.get("dailyPts", 0) + 2
                            e["bountyPts"] = e.get("bountyPts", 0) + 2

            if d == hdate:
                if claimed: unclaimed_streak = 0
                else: unclaimed_streak += 1

    payload = {"updated_at": now.strftime("%Y-%m-%d %H:%M EAT"), "nights": nights}
    game_log.sort(key=lambda x: x.get("end_time") or 0, reverse=True)
    Path("leaderboard.json").write_text(json.dumps(payload, indent=2), encoding="utf-8")
    Path("games.json").write_text(json.dumps({"updated_at": payload["updated_at"], "games": game_log}, indent=2), encoding="utf-8")
    print(f"Wrote leaderboard.json ({len(nights)} nights) and games.json ({len(game_log)} games).")

if __name__ == "__main__":
    main()
