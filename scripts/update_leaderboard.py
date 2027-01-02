import json, time, urllib.request
from datetime import datetime, timezone, timedelta
from pathlib import Path

CLUB_SLUG = "exhibitc"
DEFAULT_BOSS = "puccithemachine"
BOSSES = {"puccithemachine", "pucci2quest"}
EXCLUDED_PLAYERS = {"pucci2quest"}
KNOWN_PLAYERS = ["puccithemachine","kidusyz","Robel2705","MATITOCOLD1","nimo_5","RPGamU","abenu082"]
PLACEMENT_POINTS = [10, 7, 5, 3, 2, 1]
EAT = timezone(timedelta(hours=3))
HEADERS = {"User-Agent": "exhibit-chess-club/5.0 (https://etpucci.github.io/exhibitC-chess-leaderboard/)"}
ALLOWED_TC = ("rapid", "blitz", "bullet")
MARKERS = ("exhibit-rapid", "exhibit-blitz", "exhibit-bullet")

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

def load_links_cfg():
    p = Path("links.json")
    if not p.exists(): return {}
    try:
        d = json.loads(p.read_text(encoding="utf-8"))
        return d if isinstance(d, dict) else {}
    except Exception:
        return {}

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

DRAW_RESULTS = {"agreed", "repetition", "stalemate", "insufficient", "50move", "timevsinsufficient"}

def underdog_award(g):
    white, black = g.get("white") or {}, g.get("black") or {}
    try:
        wr, br = float(white["rating"]), float(black["rating"])
    except (KeyError, TypeError, ValueError):
        return None, 0
    if wr == br:
        return None, 0
    low, high = (white, black) if wr < br else (black, white)
    name = (low.get("username") or "").strip()
    if not name:
        return None, 0
    diff = abs(wr - br)
    if low.get("result") == "win":
        return name, (5 if diff >= 400 else 3 if diff >= 200 else 1 if diff >= 100 else 0)
    if diff >= 400 and low.get("result") in DRAW_RESULTS and high.get("result") in DRAW_RESULTS:
        return name, 1
    return name, 0

def main():
    now = datetime.now(EAT)
    yr, mo = now.year, now.month
    links_cfg = load_links_cfg()
    bounty_cfg = links_cfg.get("_bounty") or {}
    overrides = links_cfg.get("_overrides") or {}

    ov_canceled = overrides.get("canceled") or {}
    ov_bounty = overrides.get("bounty") or {}
    ov_bonus = overrides.get("bonus") or {}

    site = links_cfg.get("_site") or {}
    boss_win, boss_draw = site.get("bossWin", 5), site.get("bossDraw", 2)
    completer = site.get("completer", 1)
    EXCLUDED_PLAYERS.update(str(p).lower() for p in (site.get("removed", []) or []) + (site.get("hidden", []) or []))
    prev = {}
    if Path("leaderboard.json").exists():
        prev = {n["date"]: n for n in json.loads(Path("leaderboard.json").read_text(encoding="utf-8")).get("nights", [])}
    # Nights before the current one are locked (12h grace for runs after midnight)
    current = (now - timedelta(hours=12)).strftime("%Y-%m-%d")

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

    # Derive bonuses from the full recorded game log, not from rankings.
    # Recomputed from scratch each run, so no double awards.
    underdog_by_date = {}
    missing_rating_games = 0
    for date, gs in by_date.items():
        for g in gs:
            if g.get("white", {}).get("rating") is None or g.get("black", {}).get("rating") is None:
                missing_rating_games += 1
            name, pts = underdog_award(g)
            if name and pts:
                key = name.lower()
                underdog_by_date.setdefault(date, {})[key] = underdog_by_date.setdefault(date, {}).get(key, 0) + pts
    nights = []
    for date in sorted(by_date):
        gs = by_date[date]
        present = {g.get("format") for g in gs}
        rapid_canceled = "rapid" not in present
        if date in ov_canceled:
            rapid_canceled = bool(ov_canceled[date])
        night = {"date": date, "label": f"{date} Nightly", "rapidCanceled": rapid_canceled, "entries": {}}

        for fmt in ALLOWED_TC:
            if fmt not in present: continue
            ranked, sc = leg_rank(gs, fmt, eligible)
            for i, (u, _) in enumerate(ranked):
                name = disp.get(u, u)
                e = night["entries"].setdefault(name, {
                    "rapid":"DNP","blitz":"DNP","bullet":"DNP",
                    "tbGamePts":0.0,"bountyPts":0,"weeklyPts":0,"dailyPts":0,"bossPts":0,"completerPts":0
                })
                e[fmt] = i + 1
                e["tbGamePts"] = round(e["tbGamePts"] + sc.get(u, 0.0), 2)

        # Gauntlet Completer +1
        for e in night["entries"].values():
            for fmt in ALLOWED_TC: e.setdefault(fmt, "DNP")
            req = 2 if rapid_canceled else 3
            played_legs = sum(1 for f in ALLOWED_TC if e.get(f) != "DNP")
            if played_legs >= req and played_legs > 0:
                e["completerPts"] = completer
                e["bountyPts"] = e.get("bountyPts", 0) + completer

        # Manual bounties from _bounty
        boss = (bounty_cfg.get("bossUser") or DEFAULT_BOSS).strip()
        boss_l = boss.lower()
        weekly_en = bounty_cfg.get("weeklyEnabled", False)
        weekly_date = bounty_cfg.get("weeklyDate") or ""
        weekly_target = (bounty_cfg.get("weeklyTarget") or "").strip()
        weekly_pot = int(bounty_cfg.get("weeklyPot") or 5)
        daily_en = bounty_cfg.get("dailyEnabled", False)
        daily_pot = int(bounty_cfg.get("dailyPot") or 2)
        daily_targets = bounty_cfg.get("dailyTargets") or {}
        daily_target = (daily_targets.get(date) or "").strip() if isinstance(daily_targets, dict) else ""

        night["weeklyTarget"] = weekly_target if (weekly_en and date == weekly_date) else ""
        night["dailyTarget"] = daily_target if daily_en else ""
        night["bossUser"] = boss

        awarded_week, awarded_daily, awarded_boss = set(), set(), set()
        for g in by_date.get(date, []):
            w_name, b_name = g["white"]["username"], g["black"]["username"]
            wl, bl = w_name.lower(), b_name.lower()
            wr = g["white"]["result"] == "win"
            br = g["black"]["result"] == "win"
            dr = (not wr) and (not br)

            # Boss bounty
            if wl == boss_l and bl not in {x.lower() for x in BOSSES}:
                wn = disp.get(bl, b_name)
                if br and bl not in awarded_boss:
                    awarded_boss.add(bl)
                    e = night["entries"].setdefault(wn, {"rapid":"DNP","blitz":"DNP","bullet":"DNP","tbGamePts":0,"bountyPts":0,"weeklyPts":0,"dailyPts":0,"bossPts":0,"completerPts":0})
                    e["bossPts"] = e.get("bossPts", 0) + boss_win; e["bountyPts"] = e.get("bountyPts", 0) + boss_win
                elif dr and bl not in awarded_boss:
                    awarded_boss.add(bl)
                    e = night["entries"].setdefault(wn, {"rapid":"DNP","blitz":"DNP","bullet":"DNP","tbGamePts":0,"bountyPts":0,"weeklyPts":0,"dailyPts":0,"bossPts":0,"completerPts":0})
                    e["bossPts"] = e.get("bossPts", 0) + boss_draw; e["bountyPts"] = e.get("bountyPts", 0) + boss_draw
            elif bl == boss_l and wl not in {x.lower() for x in BOSSES}:
                wn = disp.get(wl, w_name)
                if wr and wl not in awarded_boss:
                    awarded_boss.add(wl)
                    e = night["entries"].setdefault(wn, {"rapid":"DNP","blitz":"DNP","bullet":"DNP","tbGamePts":0,"bountyPts":0,"weeklyPts":0,"dailyPts":0,"bossPts":0,"completerPts":0})
                    e["bossPts"] = e.get("bossPts", 0) + boss_win; e["bountyPts"] = e.get("bountyPts", 0) + boss_win
                elif dr and wl not in awarded_boss:
                    awarded_boss.add(wl)
                    e = night["entries"].setdefault(wn, {"rapid":"DNP","blitz":"DNP","bullet":"DNP","tbGamePts":0,"bountyPts":0,"weeklyPts":0,"dailyPts":0,"bossPts":0,"completerPts":0})
                    e["bossPts"] = e.get("bossPts", 0) + boss_draw; e["bountyPts"] = e.get("bountyPts", 0) + boss_draw

            # Weekly target
            if weekly_en and date == weekly_date and weekly_target:
                tl = weekly_target.lower()
                if wl == tl and br:
                    wn = disp.get(bl, b_name)
                    if bl not in awarded_week:
                        awarded_week.add(bl)
                        e = night["entries"].setdefault(wn, {"rapid":"DNP","blitz":"DNP","bullet":"DNP","tbGamePts":0,"bountyPts":0,"weeklyPts":0,"dailyPts":0,"bossPts":0,"completerPts":0})
                        e["weeklyPts"] = e.get("weeklyPts", 0) + weekly_pot; e["bountyPts"] = e.get("bountyPts", 0) + weekly_pot
                elif bl == tl and wr:
                    wn = disp.get(wl, w_name)
                    if wl not in awarded_week:
                        awarded_week.add(wl)
                        e = night["entries"].setdefault(wn, {"rapid":"DNP","blitz":"DNP","bullet":"DNP","tbGamePts":0,"bountyPts":0,"weeklyPts":0,"dailyPts":0,"bossPts":0,"completerPts":0})
                        e["weeklyPts"] = e.get("weeklyPts", 0) + weekly_pot; e["bountyPts"] = e.get("bountyPts", 0) + weekly_pot

            # Daily target
            if daily_en and daily_target:
                dl = daily_target.lower()
                if wl == dl and br:
                    wn = disp.get(bl, b_name)
                    if bl not in awarded_daily:
                        awarded_daily.add(bl)
                        e = night["entries"].setdefault(wn, {"rapid":"DNP","blitz":"DNP","bullet":"DNP","tbGamePts":0,"bountyPts":0,"weeklyPts":0,"dailyPts":0,"bossPts":0,"completerPts":0})
                        e["dailyPts"] = e.get("dailyPts", 0) + daily_pot; e["bountyPts"] = e.get("bountyPts", 0) + daily_pot
                elif bl == dl and wr:
                    wn = disp.get(wl, w_name)
                    if wl not in awarded_daily:
                        awarded_daily.add(wl)
                        e = night["entries"].setdefault(wn, {"rapid":"DNP","blitz":"DNP","bullet":"DNP","tbGamePts":0,"bountyPts":0,"weeklyPts":0,"dailyPts":0,"bossPts":0,"completerPts":0})
                        e["dailyPts"] = e.get("dailyPts", 0) + daily_pot; e["bountyPts"] = e.get("bountyPts", 0) + daily_pot

        # Apply manual overrides from links.json _overrides
        for player, add_b in (ov_bounty.get(date) or {}).items():
            e = night["entries"].setdefault(player, {"rapid":"DNP","blitz":"DNP","bullet":"DNP","tbGamePts":0,"bountyPts":0,"weeklyPts":0,"dailyPts":0,"bossPts":0,"completerPts":0})
            e["bountyPts"] = round((e.get("bountyPts") or 0) + float(add_b), 2)
            e["manualPts"] = float(add_b)
        for player, tb_val in (ov_bonus.get(date) or {}).items():
            e = night["entries"].setdefault(player, {"rapid":"DNP","blitz":"DNP","bullet":"DNP","tbGamePts":0,"bountyPts":0,"weeklyPts":0,"dailyPts":0,"bossPts":0,"completerPts":0})
            e["tbGamePts"] = float(tb_val)

        nights.append(night)

    built = {n["date"]: n for n in nights}
    nights, run = [], {}
    for date in sorted(set(built) | set(prev)):
        locked = date in prev and date < current
        night = prev[date] if locked else built.get(date, prev.get(date))
        entries = night["entries"]
        # Update only the underdog field on locked nights. Existing ranks,
        # bounties and streak points remain untouched.
        ud = underdog_by_date.get(date, {})
        for name, pts in ud.items():
            display = next((p for p in entries if p.lower() == name), disp.get(name, name))
            entries.setdefault(display, {"rapid":"DNP", "blitz":"DNP", "bullet":"DNP", "tbGamePts":0, "bountyPts":0})
        for p, e in entries.items():
            e["underdogPts"] = ud.get(p.lower(), 0)
        if not locked:
            night["pts"] = site.get("points", [10, 7, 5, 3, 2, 1, 0.5])
        else:
            if date in ov_canceled:
                night["rapidCanceled"] = bool(ov_canceled[date])
            add = ov_bounty.get(date) or {}
            for p in add:
                entries.setdefault(p, {"rapid": "DNP", "blitz": "DNP", "bullet": "DNP", "tbGamePts": 0, "bountyPts": 0})
            for p, e in entries.items():
                want = float(add.get(p, 0))
                e["bountyPts"] = e.get("bountyPts", 0) + want - e.get("manualPts", 0)
                e["manualPts"] = want
        now_run = {}
        for p, e in entries.items():
            if all(e.get(f, "DNP") == "DNP" for f in ALLOWED_TC):
                continue
            now_run[p] = run.get(p, 0) + 1
            if not locked:
                bonus = site.get("streakPts", 3) if now_run[p] >= site.get("streakNights", 3) else 0
                e["streak"], e["streakPts"] = now_run[p], bonus
                e["bountyPts"] = e.get("bountyPts", 0) + bonus
        run = now_run
        nights.append(night)

    payload = {"updated_at": now.strftime("%Y-%m-%d %H:%M EAT"), "nights": nights}
    game_log.sort(key=lambda x: x.get("end_time") or 0, reverse=True)
    Path("leaderboard.json").write_text(json.dumps(payload, indent=2), encoding="utf-8")
    Path("games.json").write_text(json.dumps({"updated_at": payload["updated_at"], "games": game_log}, indent=2), encoding="utf-8")
    print(f"Wrote leaderboard.json ({len(nights)} nights) and games.json ({len(game_log)} games).")
    print(f"Underdog audit: {missing_rating_games} game(s) missing ratings; no bonuses invented for them.")

if __name__ == "__main__":
    main()
