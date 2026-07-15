import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["**/dist/**", "**/node_modules/**"] },
  ...tseslint.configs.recommended.map((c) => ({
    ...c,
    files: ["**/*.ts"],
  })),
  {
    // Siblings, not parent/child (CLAUDE.md rule 4): worship-md targets
    // bulletin.md as DATA (its published spec), never as code. The bulletin
    // emitter (S-06) writes bulletin.md documents from knowledge of the spec;
    // importing @holymoly/bulletin-md here would invert the family's
    // dependency direction. CI runs this lint, so the boundary is enforced.
    files: ["packages/worship-md/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@holymoly/bulletin-md", "@holymoly/bulletin-md/*", "**/bulletin-md/*", "**/bulletin-md"],
              message:
                "worship-md must not import bulletin-md code — the specs are siblings, never parent/child. Target bulletin.md as data via its published SPEC (specs/bulletin-md/SPEC.md).",
            },
          ],
        },
      ],
    },
  },
);
