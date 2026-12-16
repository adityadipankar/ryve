#!/usr/bin/env python3
"""Fail if style.css uses any design value that doesn't come from tokens.css.

Every colour, size, space, radius, rule width, line height, tracking, weight,
duration and easing must be a var(--token). Allowed raw values: 0, 1, 100%,
50%, 1fr, keywords, integers for counters/z-index/grid lines, and unitless
multipliers inside calc(). A line may carry /* token-exempt: reason */ for a
value fixed by something outside the design (e.g. an iPhone's corner radius).
Breakpoints in @media must be listed in tokens.json under web.breakpoints.
Fluid sizes clamp(var(--a), Nvw, var(--b)) may use a vw middle term, as the
style guide's web.fluid rule allows.
"""
import json, re, sys, pathlib

root = pathlib.Path(__file__).resolve().parents[2]
css_path = root / "style.css"
tokens_path = root / "tokens.json"

css = css_path.read_text()
lines = css.split("\n")
breakpoints = set()
if tokens_path.exists():
    t = json.loads(tokens_path.read_text())
    bp = (t.get("web") or {}).get("breakpoints") or t.get("breakpoints") or {}
    breakpoints = {f"{v}px" for v in bp.values() if isinstance(v, (int, float))}

DECL = re.compile(r"(?<=[{;])\s*(--[-\w]+|[-a-z]+)\s*:\s*([^;{}]+?)\s*(?=[;}])")
VAR = re.compile(r"var\(--[-\w]+(?:,[^()]*(?:\([^()]*\))?[^()]*)?\)")
UNIT = re.compile(r"(?<![-\w#.])(-?\d*\.?\d+)(px|r?em|d?vw|d?vh|vmin|vmax|ch|ex|%|ms|s|deg|fr)(?![\w])")
HEX = re.compile(r"#[0-9a-fA-F]{3,8}\b")
FUNC_COLOR = re.compile(r"\b(rgba?|hsla?|oklch|lab|lch|color)\(")
BARE = re.compile(r"(?<![-\w#.(])(-?\d*\.\d+|\d+)(?![\w%.])")
ALLOWED_UNITS = {("100", "%"), ("50", "%"), ("1", "fr"), ("0", "px"), ("0", "%"), ("0", "s")}
DESIGN_UNITLESS = {"line-height", "font-weight", "opacity"}

def line_of(pos):
    return css.count("\n", 0, pos) + 1

problems = []
clean = re.sub(r"/\*.*?\*/", lambda m: " " * len(m.group(0)) if "token-exempt" not in m.group(0) else m.group(0), css, flags=re.S)

for m in DECL.finditer(clean):
    prop, val = m.group(1), m.group(2)
    ln = line_of(m.start(2))
    if "token-exempt" in lines[ln - 1]:
        continue
    val_nofluid = re.sub(r"clamp\(\s*var\(--[-\w]+\)\s*,\s*\d*\.?\d+vw\s*,\s*var\(--[-\w]+\)\s*\)", "", val)
    raw = VAR.sub("", val_nofluid)
    raw = re.sub(r'url\((?:"[^"]*"|\'[^\']*\'|[^)]*)\)', "", raw)  # assets (icon masks) are not design values
    if prop.startswith("--") and raw.strip() and raw.strip() not in ("", "initial"):
        problems.append((ln, prop, val, "custom properties belong in tokens.css"))
        continue
    if HEX.search(raw) or FUNC_COLOR.search(raw):
        problems.append((ln, prop, val, "raw colour"))
    for n, u in UNIT.findall(raw):
        if (n.lstrip("-").lstrip("0") or "0", u) in ALLOWED_UNITS or float(n) == 0 or u in ("fr", "deg"):
            continue
        if f"{n}{u}" in ("100vh", "100vw") or (n == "100" and u in ("vh", "vw")):
            continue
        if "calc(" in raw and u == "":
            continue
        problems.append((ln, prop, val, f"raw {n}{u}"))
    if prop in DESIGN_UNITLESS:
        for n in BARE.findall(UNIT.sub("", raw)):
            if n not in ("0", "1"):
                problems.append((ln, prop, val, f"raw {prop} {n}"))

for m in re.finditer(r"@media[^{]*", clean):
    for n, u in UNIT.findall(m.group(0)):
        if f"{n}{u}" not in breakpoints:
            problems.append((line_of(m.start()), "@media", m.group(0).strip(), f"breakpoint {n}{u} not in tokens"))

for ln, prop, val, why in problems:
    print(f"style.css:{ln}: {why}: {prop}: {val.strip()[:80]}")
print(f"{len(problems)} raw values" if problems else "OK: every value comes from tokens")
sys.exit(1 if problems else 0)
