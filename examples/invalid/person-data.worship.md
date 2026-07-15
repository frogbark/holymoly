---
# ADVERSARIAL EXAMPLE — this document MUST be rejected with fatal E-PERSON-DATA.
# It violates SPEC §6 three ways: a person assigned to a role, a contact key,
# and an attendance structure. No conforming implementation accepts any of them.
worship: "0.1"
service:
  date: 2026-11-29
  languages: [en]
congregation:
  ref: "e1a7c3f9-5b2d-4680-9c4e-3f7a1d8b5e20"
  display_name: Synthetic Example Church
roles:
  presider: P
  assembly: C
  lector:
    label: L
    name: "Jane Example"          # E-PERSON-DATA: roles carry no people
    email: "jane@example.com"     # E-PERSON-DATA
meta:
  attendance:                      # E-PERSON-DATA: attendance never travels
    2026-11-22: 87
---

## Word {#word .section}

### Reading {#reading type=reading citation="Isaiah 64:1-9" translation=web}

*This body is irrelevant: the frontmatter above already makes the document fatally
non-conforming.*
