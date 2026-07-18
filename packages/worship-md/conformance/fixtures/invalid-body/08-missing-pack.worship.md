---
# NEGATIVE FIXTURE — a liturgy-pack block type used without declaring the pack
# (SPEC §3.4, §4.2). Expected: E-UNKNOWN-TYPE, with a message that names the
# missing 'liturgy' pack. The same document with `packs: [liturgy]` is valid.
worship: "0.1"
service:
  date: 2026-11-29
  languages: [en]
congregation:
  ref: "5f1c9a70-3e42-4b8d-a1f6-08c2d94e7b31"
roles:
  presider: P
  assembly: C
---

## Word {#word .section}

### Psalm 80:1-7 {#psalm type=psalm .responsive antiphon=v7 convention=elw}

> **P** A psalm is a liturgy-pack type;
> **C** without packs: [liturgy], it does not resolve.
