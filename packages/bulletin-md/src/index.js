/**
 * @holymoly/bulletin-md — conformance suite for the bulletin.md standard (v1.0, Stable).
 *
 * This package intentionally contains NO parser: the suite is the contract, and
 * implementations (QuickBulletins is the reference) run their own parsers against it.
 * Zero runtime dependencies, plain JS — the suite must outlive any toolchain.
 * Fixtures and checker are byte-faithful migrations from quickbulletins/bulletin.md;
 * the change rules travel with the spec (specs/bulletin-md/UPSTREAM-CHANGE-RULES.md).
 */
import { fileURLToPath } from "node:url";

/** The bulletin.md spec version this suite pins (frontmatter key: bulletin_spec). */
export const BULLETIN_MD_SPEC_VERSION = "1.0";

/** File extension for bulletin.md documents. */
export const BULLETIN_MD_EXTENSION = ".bulletin.md";

/** Absolute path to the conformance fixture directory, for test harnesses. */
export const FIXTURES_DIR = fileURLToPath(new URL("../conformance/fixtures/", import.meta.url));
