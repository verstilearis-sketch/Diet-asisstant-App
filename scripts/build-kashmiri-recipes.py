#!/usr/bin/env python3
"""Build src/data/kashmiri-recipes.json from the 200-dish Kashmiri recipes MD.

Source dataset: Omarrran/200_Kashmiri_food_dishes (Hugging Face, MIT).
Usage: python3 scripts/build-kashmiri-recipes.py <path-to-recipes.md>
"""
import json
import re
import sys
from pathlib import Path

src = Path(sys.argv[1]).read_text(encoding="utf-8")
recipes = []
for block in re.split(r"\n### \d+\. ", src)[1:]:
    lines = block.strip().splitlines()
    name = lines[0].strip()
    m = re.search(r"\*\*Veg / Non-veg:\*\* (.+)", block)
    veg = bool(m) and m.group(1).strip().lower() == "veg"
    ingredients, steps, mode = [], [], None
    for line in lines[1:]:
        line = line.strip()
        if line.startswith("**Ingredients:**"):
            mode = "i"
        elif line.startswith("**Method:**"):
            mode = "s"
        elif line.startswith("**"):
            mode = None
        elif mode == "i" and line.startswith("- "):
            ingredients.append(line[2:].strip())
        elif mode == "s" and re.match(r"\d+\. ", line):
            steps.append(re.sub(r"^\d+\. ", "", line).strip())
    if name and ingredients and steps:
        recipes.append({"n": name, "v": veg, "i": ingredients, "s": steps})

out = Path(__file__).resolve().parent.parent / "src/data/kashmiri-recipes.json"
out.write_text(json.dumps(recipes, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(f"wrote {len(recipes)} recipes -> {out}")
