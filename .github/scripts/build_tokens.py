#!/usr/bin/env python3
"""Generate tokens.css from tokens.json, the one style guide shared with the Ryve app.

Usage: build_tokens.py [path/to/tokens.json]   (default: ./tokens.json)
Never edit tokens.css by hand: change tokens.json in the app repo, copy it here, rebuild.

Names: --t-ROLE (font shorthand) plus --t-ROLE-size/-lh/-weight/-track/-case/-num/-family,
--font-FAMILY, --c-ROLE, --c-shout, --c-on-shout, --s-STEP, --layout-NAME, --rule-NAME,
--size-NAME, --dur-NAME, --ease-NAME, --bp-NAME.
"""
import json, re, sys, pathlib

root = pathlib.Path(__file__).resolve().parents[2]
src = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else root / "tokens.json"
t = json.loads(src.read_text())

WEIGHT = {"black": 900, "heavy": 800, "bold": 700, "semibold": 600, "medium": 500, "regular": 400, "light": 300}
# SwiftUI curve names -> CSS easing. Agreed with the app thread; change here only with them.
CURVE = {"easeOut": "ease-out", "easeIn": "ease-in", "easeInOut": "ease-in-out", "linear": "linear",
         "snappy": "cubic-bezier(.2,.9,.1,1)"}

def kebab(s): return re.sub(r"(?<=[a-z0-9])([A-Z])", r"-\1", s).lower()
def px(v): return "0" if v == 0 else (f"{v}px" if isinstance(v, (int, float)) else str(v))

def lum(hex_):
    h = hex_.lstrip("#")[:6]
    c = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    c = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
def contrast(a, b):
    la, lb = sorted((lum(a), lum(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)

light, dark = [], []
def add(k, v, into=light): into.append(f"  --{k}:{v};")

fam = t["type"]["families"]
for name, f in fam.items():
    add(f"font-{name}", f["web"])

for role, r in t["type"]["roles"].items():
    if r.get("platform") == "app" or "web" not in r:
        continue
    k = kebab(role)
    size = r["web"]
    lh = r.get("webLineHeight", r.get("lineHeight", 1.4))
    w = WEIGHT[r["weight"]] if isinstance(r["weight"], str) else r["weight"]
    add(f"t-{k}-size", size)
    add(f"t-{k}-lh", lh)
    add(f"t-{k}-weight", w)
    add(f"t-{k}-track", r.get("trackingEm", "0"))
    add(f"t-{k}-case", "uppercase" if r.get("caps") else "none")
    add(f"t-{k}-num", "tabular-nums" if r.get("tabular") else "normal")
    add(f"t-{k}-family", f"var(--font-{r['family']})")
    add(f"t-{k}", f"{w} {size}/{lh} var(--font-{r['family']})")
    m = re.search(r"(\d+ch)\s*web", r.get("measure", ""))
    if m:
        add(f"t-{k}-measure", m.group(1))

roles = t["color"]["roles"]
for role, v in roles.items():
    add(f"c-{kebab(role)}", v["light"].lower(), light)
    add(f"c-{kebab(role)}", v["dark"].lower(), dark)
shout = t["color"]["shout"]["default"].lower()
add("c-shout", shout)
need = t["color"].get("onShoutMinContrast", 4.5)
if "onShout" not in roles:
    # Rule: on-shout text picks ink or paper automatically. Same in both modes.
    cands = [roles["ink"]["light"], roles["paper"]["light"], roles["ink"]["dark"], roles["paper"]["dark"]]
    best = max(cands, key=lambda c: contrast(c, shout))
    assert contrast(best, shout) >= need, "no on-shout colour reaches the minimum contrast"
    add("c-on-shout", best.lower())

for k, v in t["space"].items():
    add(f"s-{k}", px(v))
for k, v in t["layout"].items():
    if k.startswith("web") and k != "rules":
        add(f"layout-{kebab(k[3:])}", px(v))
for k, v in t["rule"].items():
    if k != "note":
        add(f"rule-{k}", px(v))
for k, v in t["size"].items():
    add(f"size-{kebab(k)}", px(v))
for k, v in t["motion"].items():
    if isinstance(v, dict):
        add(f"dur-{k}", f"{round(v['duration'] * 1000)}ms")
        b = v.get("bezier")
        add(f"ease-{k}", f"cubic-bezier({','.join(str(x) for x in b)})" if b else CURVE[v["curve"]])
for k, v in (t.get("breakpoints") or {}).items():
    if isinstance(v, (int, float)):
        add(f"bp-{k}", px(v))

out = [f"/* Generated from tokens.json {t['version']} by .github/scripts/build_tokens.py. Do not edit. */",
       ":root{", *light, "}", "@media (prefers-color-scheme:dark){:root{", *dark, "}}"]
(root / "tokens.css").write_text("\n".join(out) + "\n")
print(f"tokens.css from tokens.json {t['version']}: {len(light) + len(dark)} variables")
