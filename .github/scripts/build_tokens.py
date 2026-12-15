#!/usr/bin/env python3
"""Generate tokens.css from tokens.json, the one style guide shared with the Ryve app.

Usage: build_tokens.py [path/to/tokens.json]   (default: ./tokens.json)
Never edit tokens.css by hand: change tokens.json in the app repo, copy it here, rebuild.
"""
import json, sys, pathlib

root = pathlib.Path(__file__).resolve().parents[2]
src = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else root / "tokens.json"
t = json.loads(src.read_text())

def px(v):
    return f"{v}px" if isinstance(v, (int, float)) and v != 0 else ("0" if v == 0 else str(v))

out = [f"/* Generated from tokens.json {t.get('version','?')} by .github/scripts/build_tokens.py. Do not edit. */", ":root{"]
add = lambda k, v: out.append(f"  --{k}:{v};")

for name, f in t.get("font", {}).items():
    add(f"font-{name}", f["web"])

for role, r in t.get("type", {}).items():
    if r.get("platform") == "app only" or "web" not in r:
        continue
    size = px(r["web"])
    fam = f"var(--font-{r['font']})"
    add(f"type-{role}-size", size)
    add(f"type-{role}-lh", r.get("lineHeight", 1.4))
    add(f"type-{role}-weight", r.get("weight", 400))
    add(f"type-{role}-track", r.get("tracking", "0"))
    add(f"type-{role}-case", "uppercase" if r.get("case") == "uppercase" else "none")
    add(f"type-{role}-family", fam)
    add(f"type-{role}", f"{r.get('weight',400)} {size}/{r.get('lineHeight',1.4)} {fam}")
    if "maxWidth" in r:
        add(f"type-{role}-measure", r["maxWidth"])

for group in ("space", "radius", "rule", "size-control", "size-icon", "layout", "breakpoints"):
    for k, v in (t.get(group) or {}).items():
        add(f"{group}-{k}", px(v))

motion = t.get("motion") or {}
for k, v in (motion.get("duration") or {}).items():
    add(f"duration-{k}", f"{v}ms")
for k, v in (motion.get("easing") or {}).items():
    add(f"ease-{k}", v)

colors = t.get("color", {})
for k, v in colors.get("light", {}).items():
    add(f"color-{k}", v)
out.append("}")
if "dark" in colors:
    out.append("@media (prefers-color-scheme:dark){:root{")
    for k, v in colors["dark"].items():
        out.append(f"  --color-{k}:{v};")
    out.append("}}")

(root / "tokens.css").write_text("\n".join(out) + "\n")
print(f"tokens.css written from {src.name} {t.get('version')}: {sum(1 for l in out if l.strip().startswith('--'))} variables")
