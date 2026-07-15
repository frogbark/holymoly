# worship.md conformance fixtures — invalid (S-03)

Adversarial frontmatter documents with expected **error/fatal** diagnostic codes in the
`.diagnostics.json` sidecars (warnings are not asserted). The validator must report at
least — and at the error level exactly — these codes. All content is synthetic.

| Fixture | Violation | Expected codes |
|---|---|---|
| `01-person-name-in-role` | a person's name attached to a role | `E-PERSON-DATA`, `E-SCHEMA` |
| `02-person-email-in-role` | contact details on a role | `E-PERSON-DATA`, `E-SCHEMA` |
| `03-attendance-in-meta` | attendance data in meta | `E-PERSON-DATA` |
| `04-roster-top-level` | a roster smuggled as a top-level key | `E-PERSON-DATA` |
| `05-giving-in-media` | giving data inside a media entry | `E-PERSON-DATA` |
| `06-phone-deep-nested` | a phone number nested deep in surface options | `E-PERSON-DATA` |
| `07-members-in-congregation` | a member list on the congregation | `E-PERSON-DATA` |
| `08-donor-in-attestation` | donor identity in a license attestation | `E-PERSON-DATA` |
| `09-presence-key` | presence data in frontmatter | `E-PERSON-DATA` |
| `10-birthday-fold-match` | separator/case folding still catches Birth-Day | `E-PERSON-DATA` |
| `11-missing-worship` | no spec version key | `E-SCHEMA` |
| `12-missing-service` | no service key | `E-SCHEMA` |
| `13-missing-congregation` | no congregation key | `E-SCHEMA` |
| `14-missing-roles` | no roles key | `E-SCHEMA` |
| `15-bad-congregation-ref` | congregation ref is not a UUID | `E-SCHEMA` |
| `16-empty-languages` | service.languages must not be empty | `E-SCHEMA` |
| `17-bad-language-code` | language codes are lowercase ISO-style | `E-SCHEMA` |
| `18-bad-role-slug` | role slugs are lowercase identifiers | `E-SCHEMA` |
| `19-bad-media-hash` | unsupported hash algorithm | `E-SCHEMA` |
| `20-bad-media-kind` | media kind outside the enum | `E-SCHEMA` |
| `21-bad-cue-ref` | cue sequence entries use the block: namespace | `E-SCHEMA` |
| `22-no-frontmatter` | document without a frontmatter fence | `E-NO-FRONTMATTER` |
| `23-wrong-spec-version` | later spec version is refused precisely | `E-SPEC-VERSION` |
