---
# NEGATIVE FIXTURE — cue references pass the schema's block: pattern but name
# blocks that do not exist. Expected: E-BAD-CUE (upgrades S-03's pattern-only check).
worship: "0.1"
service:
  date: 2026-11-29
  languages: [en]
congregation:
  ref: "5f1c9a70-3e42-4b8d-a1f6-08c2d94e7b31"
roles: [presider, assembly]
cues:
  sequence: [block:no-such-block, block:reading]
  on:
    service-start: { go: block:also-missing }
---

## Word {#word .section}

### Reading {#reading type=reading citation="Isaiah 64:1-9" translation=web}

*The lector reads the appointed lesson.*
