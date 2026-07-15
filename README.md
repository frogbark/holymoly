# HolyMoly.md — open church data standards

Umbrella home for open, Markdown-based file formats for congregational life. The
formats are **siblings, not a hierarchy**: each stands alone, shares vocabulary where
natural, and never requires another.

| Standard | What it describes | Status | Spec | License |
|---|---|---|---|---|
| **worship.md** | Everything worship-service related: the plan, propers, cues, roles, surfaces, media references | **v0.1 draft — in development** | [specs/worship-md](specs/worship-md) | Apache-2.0 |
| **bulletin.md** | The printed bulletin — one service's order of worship on paper | **v1.0 Stable** | [specs/bulletin-md/SPEC.md](specs/bulletin-md/SPEC.md) | MIT |

worship.md can *emit* bulletin.md; a church can adopt bulletin.md alone and never touch
worship.md. Neither references the other normatively.

## Why plain text

A congregation's worship data should be readable in fifty years without any vendor —
including the ones who wrote these specs. Markdown with structure is that bet: a pastor
can edit it in Notepad, it diffs in git, it pastes into an AI, and stripped of every
directive it still reads as the liturgy.

## Packages

| Package | Contents |
|---|---|
| `@holymoly/worship-md` | Reference parser/validator/serializer for worship.md (in development — currently the spec-version constant only) |
| `@holymoly/bulletin-md` | The bulletin.md conformance suite: canonical fixtures, adversarial inputs, expected diagnostics, and the zero-dependency integrity checker |

## Licensing

Apache-2.0 for the repository, worship.md spec, and `@holymoly/worship-md` (see
[LICENSE](LICENSE)). bulletin.md and its conformance suite keep their original **MIT**
license ([packages/bulletin-md/LICENSE](packages/bulletin-md/LICENSE)) — carried verbatim
from [quickbulletins/bulletin.md](https://github.com/quickbulletins/bulletin.md), this
content's original home (provenance in [specs/bulletin-md/README.md](specs/bulletin-md/README.md)).

## Status of this repository

Private while worship.md v0.1 is drafted and reviewed; it goes public when the spec's
human review gate passes (every normative sentence read and approved — the standards
here practice the review discipline they were born from).
