# ADR-0045: The intensity scale's boundaries placed by perceived load — paired judgments over consequence profiles

- **Status:** Accepted for the experiment; built and deployed 2026-12-20 (v1 open on xpulse and pulse). Values reach the
  live catalogue only by a separate, explicitly approved step (S5).
- **Date:** 2026-12-17 … 2026-12-20
- **Refines:** ADR-0036 (intensity: spheres, boundaries, the value engine), ADR-0044 (scene description)
- **Living document:** `docs/intensity-scale-calibration.md` — derivation, scientific comparison, attributes, profiles,
  procedure, status and fit results (kept current)
- **Plan:** `~/.claude/plans/be-my-senior-software-parallel-stallman.md`

## Context

An audit of the rating framework (2026-12-17) found the value built from a base step plus up to 16 surcharge sources,
with 15 of 25 load dimensions paid in more than one place (anal premium, men present, fluid place, visibility, …), and
base ladders that each grade a different kind of thing (Display: exposure + her own part + view inside; Openings: size;
On the body: strength; Finish / Body function: place of the fluid). The intended foundation is a clean intensity scale
0 … Max onto which every dimension maps; the **boundaries** — the physical and psychological lines a model crosses
(Nudity 1 … Control 10) — express it. Their values were set by feel.

## Decision

1. **Formula shape (for the later rebuild):** value = base + Σ over fixed load dimensions; each refiner belongs to
   exactly one dimension; within a dimension only the highest counts, across dimensions they add; then the cap; power
   stays a frame (floor + surcharge).
2. **Boundary distances from perceived load,** measured by paired comparison ("which step weighs heavier for a model,
   and how much"), fitted with Bradley-Terry / Thurstone Case V, anchored at 0 (nothing given up) and Control 10.
   **Consequences and risk are built in** as a profile per boundary over consequence attributes (the EQ-5D / GBD way:
   the judgments give the attribute levels' weights, a boundary's value is the sum of its levels' weights).
   **Rarity** (Rasch over which boundaries the tenant's models crossed) is a plausibility check, not the basis.
   No fixed step sizes anywhere: distances come from the fit, never from a level's ordinal.
3. **Eleven attributes:** E exposure · M her own part · I intimacy with others · S pain · U integrity of her body ·
   G taking in — where · X taking in — what · W dignity · A self-determination · D lasting · O publicity. G and X are
   judged only as realistic combinations (a substance is not judgeable without its place).
4. **Collection in three rounds:** 1 the boundaries directly (45 planned pairs), 2 PAPRIKA trade-offs between single
   attribute levels and the G × X combinations — pairs whose order follows from dominance or earlier answers are
   skipped (~100 questions), 3 the zero anchor and mirrored repeats (test-retest). Seven-step answer: much / clearly /
   barely heavier left · equal · … right. The judgments are made on xpulse; pulse takes the result over (same
   boundaries).
5. **Storage: versioned catalogue tables** (`ScaleVersion` frozen at its first judgment — a change is a new version;
   `ScaleAttribute`, `ScaleLevel`, `ScaleProfile` BOUNDARY / ANCHOR / SYNTHETIC, `ScaleProfileLevel`,
   `ScaleJudgment`, immutable `ScaleFit`). Integrity by foreign keys; Json only for a fit's derived result.
6. **Isolation:** until the final decision the calibration does not touch the live rating system — nothing in the value
   engine, derivation, catalogue editor or templates reads `Scale*`; calibration scripts write nothing outside `Scale*`;
   links to boundaries and reference templates are `ON DELETE SET NULL` (never blocking).

## Consequences

- The boundary values become reproducible and explainable: each value is a sum of consequence weights, each weight
  traceable to judgments; consistency (circular triads, test-retest) is measured, not assumed.
- New boundaries, steps or dimensions can later be valued from their consequence profile without new judgments.
- The attributes are candidates for the framework's load dimensions (decision 1); that mapping is decided later.
- Cost: ~160 judgments by one rater (about four sessions of 15 minutes) per version; one rater means the scale is that
  rater's — the repeats and the rarity check keep it honest.
- S4 (fit, `scripts/scale-calibration-fit.ts`: Scheffé direct + non-negative profile model, writes only `ScaleFit`)
  is built; S5 (taking values into the catalogue, dry run first) follow; S5 needs the
  user's explicit decision.
