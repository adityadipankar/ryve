#!/usr/bin/env python3
"""Generate tokens.css from the shared tokens.json (schema 2.x).

Usage: build_tokens.py [tokens.json] [tokens.css]
The site uses the Poster theme on the web page paper (web.paper). Secondary,
disabled and hairline colours are derived from paper and ink exactly as the
style guide says, so a token change needs no hand-edited CSS.
"""
import json, math, sys, pathlib

root = pathlib.Path(__file__).resolve().parents[2]
src = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else root / "tokens.json"
out = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else root / "tokens.css"
t = json.loads(src.read_text())
web = t["web"]

def num(v):
    s = f"{v:.4f}".rstrip("0").rstrip(".")
    return s[1:] if s.startswith("0.") else ("-" + s[2:] if s.startswith("-0.") else s)

def key(v):
    s = f"{abs(v):.4f}".rstrip("0").rstrip(".").replace(".", "-")
    return s if v >= 0 else "n" + s

def rgb(h):
    h = h.lstrip("#"); return [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]

def hexc(c):
    return "#" + "".join(f"{round(max(0, min(1, x)) * 255):02x}" for x in c)

def lum(c):
    f = lambda x: x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4
    r, g, b = map(f, c); return 0.2126 * r + 0.7152 * g + 0.0722 * b

def contrast(a, b):
    la, lb = sorted((lum(a), lum(b)), reverse=True); return (la + 0.05) / (lb + 0.05)

def mix_to(paper, ink, target):
    """Least ink mixed into paper that reaches `target` contrast on paper."""
    p, i = rgb(paper), rgb(ink); lo, hi = 0.0, 1.0
    for _ in range(40):
        m = (lo + hi) / 2
        c = [p[k] * (1 - m) + i[k] * m for k in range(3)]
        lo, hi = (lo, m) if contrast(c, p) >= target else (m, hi)
    return hexc([p[k] * (1 - hi) + i[k] * hi for k in range(3)])

WEIGHTS = {"ultralight": 100, "thin": 200, "light": 300, "regular": 400, "medium": 500,
           "semibold": 600, "bold": 700, "heavy": 800, "black": 900}
STRETCH = {"condensed": "condensed", "compressed": "extra-condensed", "expanded": "expanded"}

v = {}
fam = t["type"]["families"]
for name, f in fam.items():
    v[f"font-{name}"] = f["web"]
    if "weight" in f: v[f"font-{name}-weight"] = str(WEIGHTS[f["weight"]])
    if "width" in f: v[f"font-{name}-stretch"] = STRETCH[f["width"]]
for name, w in t["type"]["monoWeight"].items():
    v[f"font-mono-{name}-weight"] = str(WEIGHTS[w["weight"]])
if "readingWeight" in web: v["font-reading-weight"] = str(web["readingWeight"])
used = {f["weight"] for f in fam.values() if "weight" in f} | {w["weight"] for w in t["type"]["monoWeight"].values()}
for name in sorted(used, key=WEIGHTS.get):
    v[f"fw-{name}"] = str(WEIGHTS[name])
if "readingWeight" in web: v["fw-reading"] = str(web["readingWeight"])

for s in t["type"]["scale"] + web.get("displayScale", []):
    v[f"fs-{key(s)}"] = f"{num(s)}px"
for tr in t["type"]["tracking"]:
    v[f"tr-{key(tr)}"] = f"{num(tr)}px"
for name in ("displayTracking", "wordmarkTracking"):
    if name in web: v["tr-" + name.replace("Tracking", "")] = web[name]
for name, lh in (web.get("lineHeight") or {}).items():
    v[f"lh-{name}"] = num(lh)

for s in t["space"] + web.get("extraSpace", []):
    v[f"sp-{key(s)}"] = f"{num(s)}px"
for name, r in t["rule"].items():
    if isinstance(r, (int, float)): v[f"rule-{name}"] = f"{num(r)}px"
v["radius-none"] = "0"
lay = web["layout"]
v["layout-max-width"] = f"{lay['maxWidth']}px"
v["layout-gutter"] = lay["gutter"]
v["layout-section-gap"] = f"{lay['sectionGap']}px"
v["layout-block-gap"] = f"{lay['blockGap']}px"
v["size-touch"] = f"{web['touch']}px"
if "docWidth" in web: v["layout-doc-width"] = f"{web['docWidth']}px"
logo = t.get("logo") or {}
if "wordmarkAspect" in logo: v["logo-aspect"] = logo["wordmarkAspect"].replace(":", " / ")
if "minWordmarkWidth" in logo: v["logo-min-width"] = f"{logo['minWordmarkWidth']}px"
for name, m in (web.get("measure") or {}).items():
    v[f"measure-{name}"] = m

EASE = {"easeOut": "cubic-bezier(0,0,.58,1)", "easeIn": "cubic-bezier(.42,0,1,1)",
        "easeInOut": "cubic-bezier(.42,0,.58,1)", "linear": "linear",
        "snappy": "cubic-bezier(.2,.9,.3,1)"}

def spring(response, damping, n=40):
    w0 = 2 * math.pi / response; z = damping
    wd = w0 * math.sqrt(max(1e-9, 1 - z * z))
    x = lambda s: 1 - math.exp(-z * w0 * s) * (math.cos(wd * s) + z * w0 / wd * math.sin(wd * s))
    dur = 0.0
    while True:  # settle within 0.1% of rest
        dur += 0.005
        if all(abs(1 - x(dur + k * 0.01)) < 0.001 for k in range(20)): break
    pts = ",".join(num(round(x(dur * i / n), 4)) for i in range(n + 1))
    return f"{round(dur, 2)}s", f"linear({pts})"

for name, m in t["motion"].items():
    k = "".join("-" + ch.lower() if ch.isupper() else ch for ch in name)
    if "spring" in m:
        d, e = spring(m["spring"]["response"], m["spring"]["dampingFraction"])
        v[f"dur-{k}"], v[f"ease-{k}"] = d, e
    else:
        v[f"dur-{k}"] = f"{num(m['duration'])}s"
        v[f"ease-{k}"] = EASE[m["curve"]]

theme = t["color"]["themes"]["poster"]
acc = t["color"]["accents"][t["color"]["defaultAccent"]]
d = t["color"]["derive"]

def colours(mode):
    paper, ink = web["paper"][mode], theme[mode]["ink"]
    ha = d["hairlineInkAlpha"]; ir = rgb(ink)
    ona = max((t["color"]["onAccent"]["dark"], t["color"]["onAccent"]["light"]), key=lambda c: contrast(rgb(c), rgb(acc)))
    c = {"paper": paper, "app-paper": theme[mode]["paper"], "ink": ink,
         "text2": mix_to(paper, ink, d["text2Contrast"]),
         "disabled": mix_to(paper, ink, d["disabledContrast"]),
         "hairline": f"rgb({' '.join(str(round(x * 255)) for x in ir)} / {num(ha)})",
         "accent": acc, "on-accent": ona, "shout-text": web["shoutText"][mode]}
    if "tintAlpha" in web:
        c["tint"] = f"rgb({' '.join(str(round(x * 255)) for x in ir)} / {num(web['tintAlpha'])})"
    if "accentTintAlpha" in web:
        c["accent-tint"] = f"rgb({' '.join(str(round(x * 255)) for x in rgb(acc))} / {num(web['accentTintAlpha'])})"
    for s, cs in web["status"].items(): c[s] = cs[mode]
    return c

light, dark = colours("light"), colours("dark")
bps = {k: b for k, b in web["breakpoints"].items() if isinstance(b, (int, float))}
lines = [f"/* Generated from tokens.json {t['version']} by .github/scripts/build_tokens.py. Do not edit. */",
         f"/* Breakpoints (use in @media): {', '.join(f'{k} {b}px' for k, b in bps.items())} */", ":root{"]
lines += [f"  --{k}:{val};" for k, val in v.items()]
lines += [f"  --c-{k}:{val};" for k, val in light.items()]
lines += ["}", "@media (prefers-color-scheme:dark){", "  :root{"]
lines += [f"    --c-{k}:{val};" for k, val in dark.items() if light.get(k) != val]
lines += ["  }", "}"]
out.write_text("\n".join(lines) + "\n")
print(f"{out.name} from tokens.json {t['version']}: {len(v) + len(light)} variables; text2 {light['text2']}/{dark['text2']}")
