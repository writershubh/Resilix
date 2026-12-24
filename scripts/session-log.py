"""Read one explicitly supplied session. Emit only project turn settings."""
import json
import os
import re
import sys
from datetime import datetime

seen = set()
for line in open(sys.argv[1], encoding="utf-8"):
    record = json.loads(line)
    if record.get("type") != "turn_context":
        continue
    context = record["payload"]
    if context.get("cwd") != os.getcwd():
        continue
    model = context.get("model") or "unavailable"
    effort = context.get("effort") or "unavailable"
    if not re.fullmatch(r"[a-zA-Z0-9._-]+", model) or effort not in (
        "none", "minimal", "low", "medium", "high", "xhigh", "unavailable"
    ):
        continue
    row = datetime.fromisoformat(record["timestamp"].replace("Z","+00:00")).isoformat(), model, effort
    if row not in seen:
        print(",".join(row))
        seen.add(row)
