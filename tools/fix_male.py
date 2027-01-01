# Corrections found by tools/audit.mjs. Run after build_data.py.
import json
S = json.load(open("public/data/structures.json"))
D = json.load(open("public/data/definitions.json"))
# these two pairs carry the opposite side's label in the source file
for s in S:
    if s["name"] in ("Lateral temporomandibular ligament", "Eyelashes") and not s.get("fixedSide"):
        s["side"] = {"l": "r", "r": "l"}.get(s["side"], s["side"]); s["fixedSide"] = True
D["app:phalanx"] = ("Phalanges are the bones of the fingers and toes. The thumb and the big toe have two each (proximal and distal); "
  "every other digit has three (proximal, middle and distal). Each phalanx has a base, a shaft and a head, and the proximal ones "
  "meet the metacarpals in the hand or the metatarsals in the foot.\n== Note ==\nShort general entry written for this app, not expert-reviewed.")
for s in S:
    if "phalanx" in s["name"].lower() and "def" not in s and not s.get("attachment"):
        s["def"] = "app:phalanx"; s["defInherited"] = True
json.dump(S, open("public/data/structures.json", "w"), separators=(",", ":"))
json.dump(D, open("public/data/definitions.json", "w"), separators=(",", ":"))
D["app:skin"] = ("The skin is the body's outer covering and part of the integumentary system. It has two main layers: the epidermis, a "
  "stratified squamous epithelium that forms the barrier at the surface, and the dermis beneath it, connective tissue that carries blood "
  "vessels, nerve endings, hair follicles and glands. Under the dermis lies the subcutaneous tissue, mostly fat. Skin protects against "
  "injury, infection and water loss, helps regulate temperature, senses touch, pain and temperature, and begins vitamin D synthesis."
  "\n== Note ==\nShort general entry written for this app, not expert-reviewed.")
# drop references to entries that do not exist
for s in S:
    if s.get("def") and not D.get(s["def"]): s.pop("def"); s.pop("defInherited", None)
json.dump(S, open("public/data/structures.json", "w"), separators=(",", ":"))
json.dump(D, open("public/data/definitions.json", "w"), separators=(",", ":"))
