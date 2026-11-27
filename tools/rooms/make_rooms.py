#!/usr/bin/env python3
"""Writes the new room templates into game/data/rooms/ and appends them to index.json.
Run: python3 make_rooms.py <rooms dir>"""
import json, sys, os

D = sys.argv[1]

def P(t, a, x, w, h, art=None, **kw):
    d = {"t": t, "a": a, "x": x, "w": w, "h": h}
    if art: d["art"] = art
    d.update(kw)
    return d

def S(a, x, **kw):
    d = {"a": a, "x": x}; d.update(kw); return d

T = []

# ---------------------------------------------------------------- zone 1: Penthouse
T.append({
 "id": "corner-office", "kind": "office", "zones": [1], "weight": 3, "w": [160, 224],
 "vent": True, "glass": True,
 "props": [P("desk", "l", 16, 36, 22, "zone1/executive-desk"),
           P("bookshelf", "r", 10, 33, 40, "zone1/bookshelf"),
           P("coatrack", "c", 6, 14, 30, "zone1/coat-rack", decor=True)],
 "grates": [S("l", 34)],
 "spawns": [S("c", -22), S("r", 56)],
 "loot": [S("r", 26, k="crate")],
 "drums": [S("c", 28)],
})
T.append({
 "id": "penthouse-kitchen", "kind": "break", "zones": [1], "weight": 2, "w": [128, 176],
 "glass": True,
 "props": [P("table", "c", 0, 32, 18, "zone1/snack-table"),
           P("champagne", "l", 14, 14, 20, "zone1/champagne-tower", decor=True),
           P("palm", "r", 8, 25, 30, "zone1/potted-palm", decor=True)],
 "spawns": [S("c", -30), S("r", 40)],
 "loot": [S("c", 0, k="snack"), S("l", 40, k="snack")],
 "drums": [S("c", 26)],
})
T.append({
 "id": "glass-walkway", "kind": "hallway", "zones": [1, 2], "weight": 2, "w": [208, 240],
 "glass": True,
 "props": [P("palm", "l", 14, 25, 30, "zone1/potted-palm", decor=True),
           P("sofa", "r", 20, 36, 14, "zone1/party-sofa")],
 "glassShards": [S("c", -40, w=24), S("c", 38, w=16)],
 "spawns": [S("c", -8), S("c", 66), S("l", 64)],
 "drums": [S("c", 14)],
})
T.append({
 "id": "wine-cellar", "kind": "cellar", "rare": True, "zones": [1], "weight": 0.6, "w": [128, 176],
 "props": [P("winerack", "l", 10, 24, 32, "zone1/wine-rack"),
           P("winerack", "r", 10, 24, 32, "zone1/wine-rack"),
           P("crates", "c", 0, 26, 20, "common/crate")],
 "spawns": [S("c", -30), S("c", 30)],
 "loot": [S("c", -22, k="snack", heal=4), S("c", 22, k="snack", heal=4), S("c", 0, k="snack", heal=4, always=True)],
 "drums": [S("l", 42)],
})

# ---------------------------------------------------------------- zone 2: Offices
T.append({
 "id": "open-plan", "kind": "office", "zones": [2], "weight": 3, "w": [192, 240],
 "vent": True,
 "props": [P("desk", "l", 18, 32, 25, "zone2/office-desk"),
           P("desk", "c", 16, 32, 25, "zone2/office-desk"),
           P("cooler", "r", 12, 8, 22, "zone2/water-cooler")],
 "grates": [S("l", 34)],
 "spawns": [S("c", -34), S("c", 54), S("r", 40)],
 "loot": [S("c", 16, k="crate")],
 "drums": [S("l", 62)],
})
T.append({
 "id": "mailroom", "kind": "mailroom", "rare": True, "zones": [2], "weight": 0.95, "w": [144, 192],
 "props": [P("sorter", "l", 12, 24, 24, "zone2/mail-sorter"),
           P("shelf", "r", 10, 31, 36, "common/shelves"),
           P("crates", "c", 0, 26, 20, "common/crate")],
 "spawns": [S("c", -26), S("c", 30)],
 "loot": [S("l", 46, k="crate", always=True), S("c", 0, k="crate", always=True), S("r", 52, k="crate")],
 "drums": [S("c", 22)],
})
T.append({
 "id": "secure-corridor", "kind": "hallway", "zones": [2, 5], "weight": 1.5, "w": [208, 240],
 "props": [P("planter", "l", 16, 20, 24, "zone5/planter", decor=True),
           P("planter", "r", 16, 20, 24, "zone5/planter", decor=True)],
 "split": S("c", 0), "regions": ["a", "b"],
 "edges": [["a", "b", "std,u9", "two"]],
 "lockdowns": [{"a": "c", "x": 0, "art": "common/lockdown-door",
                "switches": [S("c", -22), S("c", 22)]}],
 "lasers": [S("c", -56, beam="low"), S("c", 56, beam="high")],
 "spawns": [S("c", -80), S("c", 80), S("l", 54)],
 "drums": [S("r", 52)],
})
T.append({
 "id": "security-office", "kind": "security", "zones": [2, 3, 4, 5], "weight": 1.2, "w": [160, 208],
 "vent": True,
 "props": [P("desk", "l", 14, 32, 25, "zone2/office-desk"),
           P("monitors", "r", 10, 40, 23, "common/monitor-bank"),
           P("locker", "l", 58, 17, 36, "common/gun-locker", decor=True)],
 "grates": [S("l", 30)],
 "cameras": {"a": "r", "x": 30, "floors": 3},
 "gunLocker": {"a": "l", "x": 66, "pool": ["flamethrower", "rocket"], "chance": 0.5},
 "uvLamps": [{"a": "c", "x": 6, "cone": 40, "zones": [3, 4, 5],
              "switches": [S("l", 6), S("r", 6)]}],
 "spawns": [S("c", 14), S("r", 62)],
 "loot": [S("l", 44, k="crate")],
 "drums": [S("r", 58)],
})
T.append({
 "id": "server-lasers", "kind": "server", "zones": [2, 3], "weight": 1.5, "w": [176, 224],
 "props": [P("rack", "l", 14, 21, 36, "zone2/server-rack"),
           P("rack", "c", 0, 21, 36, "zone2/server-rack"),
           P("rack", "r", 14, 21, 36, "zone2/server-rack")],
 "lasers": [S("c", -38, beam="low"), S("c", 38, beam="high")],
 "spawns": [S("c", -54), S("c", 54)],
 "drums": [S("l", 48)],
})
T.append({
 "id": "records-room", "kind": "records", "zones": [1, 2, 3, 4, 5], "weight": 1, "w": [144, 192],
 "vent": True,
 "pinFor": ["vaultKey"],
 "props": [P("shelf", "l", 10, 31, 36, "common/shelves"),
           P("blueprints", "c", 4, 32, 25, "common/blueprint-table"),
           P("cabinet", "r", 12, 11, 20, "zone2/filing-cabinet")],
 "grates": [S("c", 4)],
 "blueprints": {"a": "c", "x": 4},
 "keySpot": {"a": "r", "x": 36, "k": "vaultKey"},
 "spawns": [S("c", -34), S("r", 44)],
 "loot": [S("r", 30, k="crate")],
 "drums": [S("c", 40)],
})
T.append({
 "id": "turret-hall", "kind": "hallway", "zones": [2, 3, 4, 5], "weight": 1.5, "w": [208, 240],
 "vent": True,
 "props": [P("bench", "l", 22, 32, 20), P("bench", "r", 22, 32, 20)],
 "grates": [S("l", 38), S("r", 38)],
 "turrets": [{"a": "c", "x": 0, "y": 18, "art": "common/turret", "box": S("l", 64)}],
 "spawns": [S("c", -36), S("c", 40), S("r", 64)],
 "drums": [S("c", -10)],
})

# ---------------------------------------------------------------- zone 3: Research Labs
T.append({
 "id": "uv-lab", "kind": "lab", "zones": [3], "weight": 2.5, "w": [176, 240],
 "vent": True,
 "props": [P("bench", "l", 16, 40, 24, "zone3/lab-bench"),
           P("fridge", "r", 12, 19, 34, "zone3/specimen-fridge"),
           P("centrifuge", "c", 22, 13, 16, "zone3/centrifuge", decor=True)],
 "grates": [S("l", 36)],
 "uvLamps": [{"a": "c", "x": -12, "cone": 40, "switches": [S("l", 6), S("r", 6)]}],
 "spawns": [S("c", -26), S("c", 44), S("r", 46)],
 "loot": [S("r", 40, k="crate")],
 "drums": [S("c", 54)],
})
T.append({
 "id": "chem-store", "kind": "storage", "zones": [3], "weight": 2, "w": [128, 176],
 "props": [P("chemshelf", "l", 10, 26, 32, "zone3/chemical-shelf"),
           P("fridge", "r", 10, 19, 34, "zone3/specimen-fridge"),
           P("crates", "c", 0, 26, 20, "common/crate")],
 "spawns": [S("c", 28)],
 "loot": [S("l", 44, k="crate"), S("r", 38, k="crate"), S("c", 0, k="crate")],
 "drums": [S("c", -26)],
})
T.append({
 "id": "decon-hall", "kind": "hallway", "zones": [3], "weight": 2, "w": [208, 240],
 "vent": True,
 "props": [P("labdesk", "l", 20, 30, 24, "zone3/lab-desk"),
           P("decon", "c", 6, 24, 40, "zone3/decon-shower", decor=True),
           P("chemshelf", "r", 18, 26, 32, "zone3/chemical-shelf")],
 "grates": [S("l", 35)],
 "uvLamps": [{"a": "c", "x": 52, "cone": 40, "switches": [S("l", 6), S("r", 6)]}],
 "spawns": [S("c", -36), S("c", 40), S("r", 62)],
 "drums": [S("c", -60)],
})
T.append({
 "id": "lab-office", "kind": "office", "zones": [3], "weight": 2.5, "w": [144, 208],
 "vent": True,
 "pinFor": ["keycard"],
 "props": [P("labdesk", "l", 16, 30, 24, "zone3/lab-desk"),
           P("rack", "r", 12, 27, 28, "zone3/server-rack-lab")],
 "grates": [S("l", 31)],
 "keySpot": {"a": "l", "x": 31, "k": "keycard"},
 "spawns": [S("c", 6), S("r", 54)],
 "loot": [S("r", 50, k="crate")],
 "drums": [S("c", -14)],
})
T.append({
 "id": "armory-lab", "kind": "armory", "rare": True, "zones": [3], "weight": 0.85, "w": [176, 224],
 "props": [P("locker", "l", 12, 17, 36, "common/gun-locker", decor=True),
           P("workbench", "c", 0, 48, 31, "common/workbench"),
           P("locker", "r", 12, 17, 36, "common/gun-locker", decor=True)],
 "heavy": {"a": "c", "x": 0, "pool": ["flamethrower", "rocket"], "always": True},
 "turrets": [{"a": "l", "x": 42, "y": 18, "art": "common/turret", "box": S("r", 40)}],
 "spawns": [S("c", -50), S("c", 50)],
 "drums": [S("r", 52)],
})

# ---------------------------------------------------------------- zone 4: Hotel & Mall
T.append({
 "id": "hotel-suite", "kind": "suite", "rare": True, "zones": [4], "weight": 0.75, "w": [176, 224],
 "props": [P("bed", "l", 14, 44, 27, "zone4/hotel-bed"),
           P("dresser", "r", 14, 24, 26),
           P("luggage", "c", 18, 20, 30, "zone4/luggage-cart", decor=True)],
 "survivor": {"a": "c", "x": -14},
 "spawns": [S("c", 46), S("r", 56)],
 "loot": [S("r", 26, k="medkit", always=True), S("l", 36, k="snack")],
 "drums": [S("l", 70)],
})
T.append({
 "id": "fountain-court", "kind": "court", "zones": [4, 5], "weight": 2, "w": [208, 240],
 "glass": True,
 "props": [P("fountain", "c", 0, 44, 36, "zone4/fountain"),
           P("planter", "l", 16, 20, 24, "zone5/planter"),
           P("planter", "r", 16, 20, 24, "zone5/planter")],
 "spawns": [S("c", -50), S("c", 50), S("l", 52), S("r", 52)],
 "loot": [S("c", 0, k="snack")],
 "drums": [S("c", -70)],
})
T.append({
 "id": "vending-nook", "kind": "break", "zones": [4, 5], "weight": 2, "w": [112, 160],
 "props": [P("vending", "l", 10, 23, 34, "zone4/vending-machine"),
           P("vending", "r", 10, 23, 34, "zone4/vending-machine", decor=True)],
 "spawns": [S("c", 6)],
 "loot": [S("l", 40, k="snack"), S("r", 40, k="snack")],
 "drums": [S("c", -8)],
})
T.append({
 "id": "luggage-room", "kind": "storage", "zones": [4], "weight": 2, "w": [128, 176],
 "vent": True,
 "props": [P("shelf", "l", 10, 31, 36, "common/shelves"),
           P("luggage", "c", 4, 20, 30, "zone4/luggage-cart"),
           P("crates", "r", 10, 26, 20, "common/crate")],
 "grates": [S("l", 25)],
 "spawns": [S("c", 30)],
 "loot": [S("l", 48, k="crate"), S("r", 44, k="crate")],
 "drums": [S("c", -22)],
})
T.append({
 "id": "restroom-crawlers", "kind": "restroom", "zones": [4, 5], "weight": 1, "w": [112, 144],
 "props": [P("stalls", "l", 6, 48, 38, "common/restroom-stalls", decor=True),
           P("sink", "r", 8, 16, 18)],
 "spawns": [S("c", 8, k="crawler"), S("l", 24, k="crawler")],
})

# ---------------------------------------------------------------- zone 5: Lobby
T.append({
 "id": "security-hq", "kind": "securityHQ", "rare": True, "zones": [5], "weight": 1.1, "w": [208, 240],
 "vent": True,
 "props": [P("desk", "l", 14, 48, 26, "zone5/lobby-desk"),
           P("monitorwall", "c", 8, 64, 50, "zone5/monitor-wall", decor=True),
           P("locker", "r", 12, 17, 36, "common/gun-locker", decor=True)],
 "grates": [S("l", 38)],
 "cameras": {"a": "c", "x": 8, "floors": 10},
 "gunLocker": {"a": "r", "x": 20, "pool": ["flamethrower", "rocket"], "chance": 1},
 "turrets": [{"a": "r", "x": 50, "y": 18, "art": "common/turret", "box": S("l", 72)}],
 "spawns": [S("c", -40), S("c", 56), S("r", 48)],
 "loot": [S("r", 40, k="crate")],
 "drums": [S("c", -60)],
})
T.append({
 "id": "elevator-bank", "kind": "lobby", "zones": [5], "weight": 2, "w": [192, 240],
 "props": [P("sofa", "l", 24, 40, 17, "zone5/lobby-sofa"),
           P("planter", "r", 18, 20, 24, "zone5/planter"),
           P("liftsign", "c", 0, 24, 16, "zone5/elevator-sign", decor=True, y=40)],
 "uvLamps": [{"a": "c", "x": -30, "cone": 40, "switches": [S("l", 6), S("r", 6)]}],
 "spawns": [S("c", -38), S("c", 40), S("r", 60)],
 "drums": [S("c", 22)],
})
T.append({
 "id": "lobby-cafe", "kind": "break", "zones": [5], "weight": 2, "w": [144, 192],
 "props": [P("table", "l", 14, 32, 18, "zone1/snack-table"),
           P("table", "r", 14, 32, 18, "zone1/snack-table"),
           P("vending", "c", 0, 23, 34, "zone4/vending-machine", decor=True)],
 "spawns": [S("c", -28), S("c", 30)],
 "loot": [S("l", 30, k="snack"), S("r", 30, k="snack")],
 "drums": [S("c", 24)],
})
T.append({
 "id": "loading-dock", "kind": "storage", "zones": [5], "weight": 2, "w": [160, 224],
 "vent": True,
 "props": [P("crates", "l", 10, 26, 20, "common/crate"),
           P("luggage", "c", -6, 20, 30, "zone4/luggage-cart"),
           P("shelf", "r", 10, 31, 36, "common/shelves")],
 "grates": [S("r", 26)],
 "spawns": [S("c", 22), S("l", 56)],
 "loot": [S("l", 40, k="crate"), S("r", 52, k="crate")],
 "drums": [S("c", 36)],
})

# ---------------------------------------------------------------- pinned (special) rooms
T.append({
 "id": "trap-room", "kind": "trap", "special": True, "pinFor": ["rescue", "nick"],
 "zones": [1, 2, 3, 4, 5], "w": [96, 144], "noFeatures": True, "noSpawns": True,
 "floorEnd": "prefer", "door": "lockdown",
 "props": [P("shelf", "l", 8, 31, 36, "common/shelves"), P("crates", "r", 8, 26, 20, "common/crate")],
 "trap": {"survivor": {"a": "c", "x": 4}, "switchOutside": 20, "art": "common/lockdown-door",
          "switchArt": "common/wall-switch"},
 "loot": [S("r", 30, k="snack")],
})
T.append({
 "id": "robot-lab", "kind": "robotLab", "special": True, "pinFor": ["robotLab"],
 "zones": [3], "w": [208, 240], "vent": True,
 "props": [P("workbench", "l", 14, 48, 31, "common/workbench"),
           P("bay", "c", 20, 39, 44, "zone3/charging-bay", decor=True),
           P("rack", "r", 12, 27, 28, "zone3/server-rack-lab")],
 "grates": [S("l", 38)],
 "chargingBay": {"a": "c", "x": 20, "needs": "keycard", "hero": "unit9",
                 "art": "zone3/charging-bay", "artOn": "zone3/charging-bay-powered"},
 "spawns": [S("c", -40), S("r", 56)],
 "drums": [S("c", 70)],
})
T.append({
 "id": "vampire-vault", "kind": "vault", "special": True, "pinFor": ["vault"],
 "zones": [4], "w": [144, 192], "noFeatures": True, "noSpawns": True,
 "floorEnd": "require", "door": "vault",
 "props": [P("coffin", "c", 12, 36, 17, "zone4/coffin"),
           P("winerack", "l", 10, 24, 32, "zone1/wine-rack", decor=True)],
 "vault": {"door": "inner", "needs": "vaultKey", "art": "common/vault-door", "artOpen": "common/vault-door-open"},
 "coffin": {"a": "c", "x": 12, "hero": "vesper", "art": "zone4/coffin", "artOpen": "zone4/coffin-open"},
 "loot": [S("l", 44, k="medkit", always=True)],
})
T.append({
 "id": "atrium-upper", "kind": "atrium", "special": True, "pinFor": ["atriumPair"],
 "zones": [4], "w": [240, 240], "noFeatures": True, "glass": True,
 "props": [P("rail", "l", 8, 48, 18, "zone4/balcony-rail", decor=True),
           P("rail", "r", 8, 48, 18, "zone4/balcony-rail", decor=True)],
 "atrium": {"part": "upper", "pair": "atrium-lower",
            "balcony": {"a": "c", "x": 0, "w": 112},
            "escalator": {"a": "r", "x": 20, "end": "top"}},
 "spawns": [S("l", 40), S("r", 70)],
 "drums": [S("l", 70)],
})
T.append({
 "id": "atrium-lower", "kind": "atrium", "special": True, "pinFor": ["atriumPair"],
 "zones": [4], "w": [240, 240], "noFeatures": True, "glass": True,
 "props": [P("fountain", "c", -20, 44, 36, "zone4/fountain"),
           P("escalator", "r", 4, 129, 100, "zone4/escalator", decor=True, spansAbove=True)],
 "atrium": {"part": "lower", "pair": "atrium-upper",
            "landing": {"a": "c", "x": 0, "w": 112},
            "escalator": {"a": "r", "x": 20, "end": "bottom"}},
 "spawns": [S("c", -60), S("c", -10), S("c", 30), S("l", 30)],
 "loot": [S("c", -20, k="snack")],
 "drums": [S("l", 60)],
})

# ---------------------------------------------------------------- set pieces (pinned by fillFloor as set-<name>)
T.append({
 "id": "set-siege", "kind": "copy", "special": True, "setPiece": "siege",
 "w": [240, 240], "noFeatures": True,
 "props": [P("copier", "l", 20, 20, 20, "zone2/copy-machine"),
           P("copier", "c", 0, 20, 20, "zone2/copy-machine"),
           P("cabinet", "r", 16, 11, 20, "zone2/filing-cabinet"),
           P("desk", "r", 40, 32, 25, "zone2/office-desk")],
 "siege": {"seal": "both", "waves": [0, 15, 30], "perWave": 4, "liftAt": 45,
           "waveFrom": [S("l", 14), S("r", 14), S("c", 0)]},
 "spawns": [],
 "loot": [S("c", -40, k="crate", always=True), S("c", 40, k="crate", always=True)],
 "drums": [S("c", 22)],
})
T.append({
 "id": "set-breach", "kind": "lab", "special": True, "setPiece": "breach",
 "w": [240, 240], "noFeatures": True,
 "props": [P("tank", "l", 18, 22, 40, "zone3/lab-tank", decor=True),
           P("tank", "c", 0, 22, 40, "zone3/lab-tank", decor=True),
           P("tank", "r", 18, 22, 40, "zone3/lab-tank", decor=True),
           P("bench", "c", -56, 40, 24, "zone3/lab-bench")],
 "tanks": [S("l", 29), S("c", 0), S("r", 29)],
 "turrets": [{"a": "l", "x": 60, "y": 18, "art": "common/turret", "box": S("l", 8)},
             {"a": "r", "x": 60, "y": 18, "art": "common/turret", "box": S("r", 8)}],
 "spawns": [],
 "loot": [S("c", 56, k="crate")],
 "drums": [S("c", 36), S("c", -30)],
})
T.append({
 "id": "set-atrium", "kind": "concourse", "special": True, "setPiece": "atrium",
 "w": [240, 240], "noFeatures": True, "glass": True,
 "props": [P("fountain", "c", 0, 44, 36, "zone4/fountain"),
           P("rail", "l", 8, 48, 18, "zone4/balcony-rail"),
           P("counter", "r", 12, 36, 24, "zone4/shop-counter")],
 "horde": {"count": 10, "spawnAt": [S("c", -30), S("c", 30), S("c", 0)]},
 "atrium": {"part": "concourse", "balcony": {"a": "l", "x": 8, "w": 48},
            "escalator": {"a": "r", "x": 12, "end": "both"}},
 "spawns": [S("c", -40), S("c", 40)],
 "drums": [S("c", -60), S("r", 60)],
})

ids = json.load(open(os.path.join(D, "index.json")))
for t in T:
    path = os.path.join(D, t["id"] + ".json")
    with open(path, "w") as f:
        json.dump(t, f, indent=1)
        f.write("\n")
    if t["id"] not in ids:
        ids.append(t["id"])
with open(os.path.join(D, "index.json"), "w") as f:
    json.dump(ids, f, indent=1)
print(len(T), "templates written;", len(ids), "in index")
