# worship.md conformance fixtures

`invalid/` and `invalid-body/` hold adversarial documents with expected **error/fatal**
diagnostic codes in the `.diagnostics.json` sidecars (warnings are not asserted). The
validator must report at least — and at the error level exactly — these codes.
`emission/` holds bulletin-emission pairs (SPEC Appendix A). All content is synthetic.

Every `.worship.md` fixture in this tree (all directories) must also round-trip
byte-identically through the reference parser and serializer (SPEC §5) — even
non-conforming documents are preserved exactly, never silently rewritten.

## invalid/ — frontmatter (S-03)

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

## invalid-body/ — body constructs and cross-checks (S-04)

| Fixture | Violation | Expected codes |
|---|---|---|
| `01-dup-id` | two blocks claim the same id | `E-DUP-ID` |
| `02-unknown-type` | block type outside the closed v0.1 taxonomy | `E-UNKNOWN-TYPE` |
| `03-missing-type` | block with no `type=` at all | `E-UNKNOWN-TYPE` |
| `04-bad-role-label` | attributed-line label not declared in roles | `E-BAD-ROLE` |
| `05-bad-cue-ref` | cue passes the `block:` pattern but the block doesn't exist | `E-BAD-CUE` |
| `06-bad-media-ref` | block `background=` names an undeclared media id | `E-BAD-MEDIA-REF` |
| `07-slug-not-a-label` | map-form roles: the slug is not the display label (§3.3) | `E-BAD-ROLE` |
| `08-missing-pack` | liturgy-pack type used without `packs: [liturgy]` declared (§3.4, §4.2); the message names the missing pack | `E-UNKNOWN-TYPE` |
| `09-person-key-in-song` | person-shaped key in a `song` block's attributes (§6 covers info-tag attrs) | `E-PERSON-DATA` |
| `10-person-key-in-message` | folded contact key (`E-Mail`) in a `message` block's attributes | `E-PERSON-DATA` |

## emission/ — bulletin.md emission (S-06, SPEC Appendix A)

Each fixture is a pair: `NN-name.worship.md` (a byte-identical copy of the
`examples/` document, pinned by test) and `NN-name.expected.bulletin.md` (the
byte-pinned output of the reference emitter, targeting `bulletin_spec: "1.0"`
as data). Regenerate expected outputs only alongside a deliberate emitter
change: `worship-md emit-bulletin <fixture>.worship.md`.

| Fixture | Exercises | Notes |
|---|---|---|
| `01-eucharist-en` | full liturgy-pack sweep: hymn (stanza count), dialogue/psalm/creed → responsive, reading → scripture, sermon-slot, institution fallback, rubric text | media/cues/surfaces are not emitted |
| `02-servicio-es` | monolingual Spanish service emits Spanish content | primary-language default |
| `03-bilingual` | `@es:`/`@en:` line variants + language-mapped section titles; `print: both-side-by-side` | counterpart lines pair with ` · ` (same role, complementary languages); mapped titles render `primary · secondary` |
| `04-setlist-en` | core-type sweep (no packs): reference-only songs → titled hymn-style placeholders, song with original stanzas → stanza count, message → sermon placeholder, media block skipped, announcements aggregated | `ccli=`/`ref=` never reach print |
