#!/usr/bin/env python3
"""Merge per-system JSON from export_zanatomy.py and drop definitions that are not about anatomy.
Usage: python3 build_data.py EXPORT_DATA_DIR public/data"""
import glob, json, re, sys
src, dst = sys.argv[1:]
S, D = [], {}
for f in sorted(glob.glob(f"{src}/*.structures.json")): S += json.load(open(f))
for f in glob.glob(f"{src}/*.definitions.json"): D.update(json.load(open(f)))
# The source .blend contains wrong/disambiguation articles for some names (e.g. "Phalanx" = the Greek army formation).
bad = {k for k, v in D.items() if re.search(r"military formation|commonly refers to|may also refer to", v[:500])}
for k in bad: del D[k]
for s in S:
    if s.get("def") in bad: s.pop("def"); s.pop("defInherited", None)
for s in S:
    s["name"] += ")" * max(0, s["name"].count("(") - s["name"].count(")"))
    s["path"] = [p + ")" * max(0, p.count("(") - p.count(")")) for p in s["path"]]
json.dump(S, open(f"{dst}/structures.json", "w"), separators=(",", ":"))
json.dump(D, open(f"{dst}/definitions.json", "w"), separators=(",", ":"))
print("structures", len(S), "definitions", len(D), "rejected", sorted(bad))
