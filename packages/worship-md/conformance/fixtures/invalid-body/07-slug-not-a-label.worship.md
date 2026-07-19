---
# NEGATIVE FIXTURE — map-form roles resolve labels through the map VALUES
# (SPEC §3.3): with `presider: P`, the label is P, so an attributed line that
# uses the slug `presider` does not resolve. Expected: E-BAD-ROLE.
worship: "0.1"
packs: [liturgy]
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

### Greeting {#greeting type=dialogue}

> **presider** The slug is not the display label in map form.
> **C** And also with you.
