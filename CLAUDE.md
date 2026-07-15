# HolyMoly.md — Guide for Claude Code

## What this is
The PUBLIC home of open church data standards: worship.md (v0.1 draft, Apache-2.0)
and bulletin.md (v1.0 Stable, MIT). Specs in specs/, reference packages in packages/.
No product logic lives here, ever — product code is in frogbark/godstreams (appliance)
and the frogbark monorepo (cloud). This repo is private only until worship.md v0.1
passes its human review gate; write everything as if it were public today.

## Hard rules
1. PUBLIC-REPO HYGIENE: no product references beyond attribution, no church names,
   no real congregation data anywhere — fixtures are SYNTHETIC ONLY (binding rule
   carried from bulletin.md: specs/bulletin-md/UPSTREAM-CHANGE-RULES.md).
2. ROLES, NOT PEOPLE: worship.md documents never carry names, emails, rosters,
   attendance, presence, or giving data. The spec's MUST NOT, its banned-key schema
   rules, and the negative fixtures enforce this — never weaken any of the three.
3. SPEC-FIRST VERSIONING: a normative change without a version discussion is a bug.
   Additive/back-compatible = MINOR; meaning changes = MAJOR. Spec changes land with
   fixtures pinning the new behavior in the same PR.
4. SIBLINGS, NOT PARENT/CHILD: worship.md and bulletin.md never reference each other
   normatively. The emission mapping is an appendix with its own fixtures; the
   worship-md package must not import bulletin-md code (schema-as-data only).
5. LICENSE BOUNDARY: bulletin.md content stays MIT (verbatim LICENSE in its package);
   everything else is Apache-2.0. Don't move files across that line casually.
6. Spec releases (any version bump of SPEC.md) require James's explicit sign-off —
   the human gate applies to standards exactly as it does to Sunday artifacts.

## Commands
pnpm install
pnpm lint | typecheck | test | build
pnpm publish-dry-run          # what CI runs; real publishes are tagged releases

## Conventions
- TypeScript strict for worship-md; bulletin-md stays zero-dependency plain JS
  (the suite must outlive any toolchain).
- Conformance fixtures: canonical `.bulletin.md`/`.worship.md` + expected AST JSON,
  plus `.input.*` + `.diagnostics.json` for adversarial cases; every fixture gets a
  row in its conformance README table; the integrity checker must pass.
- Small PRs; CI (lint/typecheck/test/publish-dry-run) gates merges.
