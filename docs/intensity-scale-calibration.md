# Intensity scale calibration

Living document — **keep it current** with every decision, data change and fit. Decision record: ADR-0045.
Related artifacts (with charts): rating-framework audit https://claude.ai/artifact/LCohFpSPQ74NXntdzGmcpG ·
study https://claude.ai/artifact/Jo3rnfB91qxS4cn9cZNvk9.

## Status

| Date | Step | State |
|---|---|---|
| 2026-12-17 | Audit of the rating framework; formula shape "dimensions, each once" decided | done |
| 2026-12-17 | Comparative study (this document, sections 2–6) | done |
| 2026-12-20 | S1 tables · S2 version v1 · S3 page `/atlas/intensity/calibration` · round-2 items | deployed; v1 open on xpulse and pulse |
| 2026-12-20 | Contradictions: notice at once, list, resolve dialog with revision history, "keep as intended" (migration 20261220180000_scale_issues) | live |
| 2026-12-20 | Contradictions + recommendation deployed; migrations on pulse and xpulse; v1 priors applied on xpulse and pulse | live |
| 2026-12-20 | Judging on xpulse: all three rounds (130 judgments: 45 · 70 · 15) | done |
| 2026-12-20 | First anchored fit saved on xpulse (`ScaleFit` cmxw6epxj0000rr9ynphwe1xy) — section 10 | saved |
| 2026-12-20 | The upper range examined (Body limit … Control): four models, the recommendation's pull; Dignity's meaning settled; Fit 2 with the user's expert anchors saved (`ScaleFit` cmxw8jwwk0000ts9ynwmitzmx) — section 10 | saved; current reading |
| 2026-12-20 | S4 fit script `scripts/scale-calibration-fit.ts` (reads only; `--save` stores a `ScaleFit`) | built, checked on a simulation |
| 2026-12-20 | S5 "take the values into the catalogue" examined: a plain take-over makes no sense (boundaries are markers, the engine sums step values + surcharges) → **a parallel rating framework** (section 11) | decided |
| 2026-12-21 | Version v2: re-cut display (V opening, M commitment, Z), F body function, new attributes T R H, new levels; round 4 "Photos" (placing on the ruler, photos from the collection "Kalibrierung", Wanted photos); saturating fit; migrations 20261221090000_scale_nominal, 20261221120000_scale_placements | live: migrations on pulse + xpulse, v2 current on xpulse (120 v1 judgments carried); pulse stays on v1 |
| 2026-12-21 | Version v2.1 (on real calibration photos, solo first): E nudity only; Z display of the private parts 0–5; V split into VP pussy / VA anus as detail grades with "not in view" · natural · apart · gaping/spread below the old opening levels; U Strain (from inside or outside, "at the entrance"); O "at the window"; R "real feeling"; H innocent, sensual; T taboo bonus; "Hands at the region" → "Active revealing"; Wanted photos VP × Z and VA × Z (full grid) — `scripts/scale-calibration-v2-1-2026-12.ts`, `src/lib/scale-recode.ts`; only data | applied on dev + xpulse (current; 120 judgments, 16 placed photos carried); pulse stays on v1 |
| 2026-12-21 | v2.1 U Strain re-cut: load on the tissue whatever causes it (fingers helping / pull from outside, something entering from inside); none · light · clear · stretched · at the limit (+ opened speculum) · harmed; ordinals unchanged, no recode — `scripts/scale-calibration-v2-1-strain-2026-12.ts`; only data (+ hover texts in code) | applied on dev + xpulse |
| 2026-12-21 | v2.1 recut — only the visible is valued: T out; strain split UP / UA (only with VP / VA > 0) + U Body load; H out of the valuation; R Arousal signs (none · signs · unmistakable); boundaries recoded in place (Active revealing, Opening UP1) — `scripts/scale-calibration-v2-1-recut-2026-12.ts`; code + data | applied on dev + xpulse |
| 2026-12-21 | Example categories (one per photo, optional boundary), note, Details per placed photo; cross-check view; Details in Wanted photos — migration `20261221160000_scale_categories`; code + migration | migrated on pulse + xpulse, pushed (7653580f) |
| 2026-12-21 | The value belongs to the category: placement = judgment about a category seen through its reference photo; photos take it moved by Details; one fit point per category; the ladder replaces the cross-check — migration `20261221200000_scale_category_value`; code + migration | migrated on pulse + xpulse, pushed (2cdb5ce6) |
| 2026-12-22 | Comparing by eye: compare workspace — Inside a category (reference vs each photo, axis strip, make reference, move) and Between categories (line-up, two stacks, swap / nudge); History switch (off by default); code only | pushed |
| 2026-12-22 | Managing the categories: table (create, rename, describe, boundary, delete when empty, merge — target keeps its value) — migration `20261222120000_scale_category_description`; code + migration | migrated on pulse + xpulse, pushed |
| 2026-12-22 | VP re-cut as opening stages with anatomy anchors (closed · apart · free · vestibule open · entrance open · inside · depth · cervix; yawning / groove / pink = one stage "free"); VA names; example photos per stage × anchor — migration `20261222180000_scale_level_examples`, `scripts/scale-calibration-v2-1-vp-2026-12.ts`; code + data + migration | migrated on pulse + xpulse, pushed (d35ea240), applied on dev + xpulse (2 placed photos flagged "VP to check") |
| 2026-12-23 | VP anchors sharpened against the ten informal labia combinations: three anchors kept, defined by how the opening behaves, typical forms (descriptive terms), test, order of the questions, reading rules; G1 stage 3 with the pink-line variant; mechanism names Shell · Seam · Drape beside the old names + "at a glance" table and quick test in the anchor guide; code (texts) only | pushed 926c16a8 |
| 2026-12-23 | Managing the calibration photos: **Manage …** at the strip (large thumbnails grouped by woman · set, mark and remove) and *Remove from calibration* on the card — a removed photo leaves the calibration and the collection "Kalibrierung" (its profile, levels, placements and anchor examples go; the photo stays in the library); untouched at once with an undo, worked after a confirmation listing what goes, the reference photo of a placed category protected (`removalChecks`); code only | backup xpulse 900M, pushed 5d5943d6 |
| 2026-12-23 | Z re-cut by how far the pose is about the region: 2 incidental (the pose is for something else) · 3 shown (the pose is there to show it) · 4 **presented** (laid open) — beyond showing, she offers it, the body arranged for it · 5 maximal display — the offering pushed to the limit; tests 3↔4 / 4↔5; names and description in v2.1 (`scripts/scale-calibration-v2-1-z-2026-12.ts`, no renumbering); code + data | pushed aeb05de4; applied on xpulse (backup 901M) |
| 2026-12-23 | The card follows the work — axes, Details, then the category as a strip of tiles (reference photo, value, fit to the photo's levels, nearest first); Compare becomes a workbench — names, values, both photos' levels and Details edited in place (← / → takes the other side's), undo; code only | pushed aeb05de4 |
| 2026-12-28 | Z becomes **Address** — her intention to show, read from her signs only (orientation, arrangement, gaze, hands, holding), not how much is seen (VP / VA), not how extreme the pose is (M), not the crop (Details): 0 covered or not relevant · 1 hinted · 2 visible · 3 shown · 4 presented · 5 **flaunted**; name, description and level names in v2.1 (`scripts/scale-calibration-v2-1-address-2026-12.ts`, no renumbering), hover help rewritten; code + data | dev applied; xpulse dry run ok |
| 2026-12-28 | Sort by axis: one axis at a time, photos laid into a bucket per level with a target count (5, "Soll"), chosen photos without the level first, a Gaps view; a 0 is stored when set ("not set" ≠ 0); rule values (Z ≤ 2 → VP / VA 0, opening 0 → strain 0, E 0 + Z 0 → O 0) marked and overridable — migration `20261229090000_scale_sort_by_axis`; code + data (migration only) | dev |
| 2026-12-31 | Two empty categories without a value deleted on xpulse ("Pussy+ widespread self-open", "Nude Shot - natural"; 0 photos, 0 placements); 23 categories left, all with a value — "Reveal Pussy max view -All-in" (3.8, 0 photos) kept until a photo is placed in it; plan: sort by axis (Z first), then review the categories (split / merge by the differ line), then fit 3; only data | applied on xpulse (backup 1011M) |
| 2026-12-31 | The sort workspace: full screen, reserve · photo · levels, compare by hover / while dragging / Shift+number, begun first then by woman · set, uncropped photos — section "The sort workspace"; code only | dev |
| 2027-01-01 | **Axes with a range** — the phases are one direction, each axis tells apart one stretch of it; Z (Address) is graded up to the transition into opening (strain 1) and is beyond its range from strain 2 at either opening: not graded, not counted by fit / suggestion, not offered in the sort workspace, not a gap, stored values kept; UP / UA 0 and 1 sharpened (arranging hands = Address, the first tension meant to open = transition); the strain part of the Z hint retired — section "Axes with a range"; code only | dev |
| 2027-01-02 | **n.a. on Z** in the sort workspace: a basket "strain 2+" asks the reason (opening, when missing, and its strain), saves the real UP / UA — no new field; Z is never set as a placeholder. xpulse then: Z 5 holds 0 valued photos (12 ⊘: 3 at strain 2, 9 at ≥ 3), Z 4 18 valued · 4 ⊘ — Z 5 needs flaunting by pose (strain ≤ 1) or fit 3 merges Z 4 / Z 5 (open) | built |
| — | The user collects the calibration frame in "Kalibrierung" and places the photos; then fit 3 | running |
| — | Switch to the parallel framework | only on explicit decision |

## 1. The task

The boundaries are the physical and psychological lines a model crosses. Their values (1 … 10) were set by feel.
Wanted: a procedure that answers reproducibly

1. **order** — which boundary lies above which;
2. **distance** — how far apart two boundaries lie, from evidence, not from a grid;
3. **comparability across spheres** — the same value means the same load in Display, Use, Sexual and Abuse.

The boundaries today (xpulse and pulse identical, Max 10):

| Value | Boundary | Sphere | Steps | What is given up |
|---|---|---|---|---|
| 1 | Nudity | Display | D3 | nothing covered any more |
| 2 | Intentional display | Display | D4 | the intimate shown on purpose |
| 2.5 | Active assistance | Display | D5 | she helps the view without touching the region |
| 3 | Hands at the region | Display | D6 | she handles the region herself |
| 4 | Opening | Display | D7 | the inside becomes visible |
| 5 | Stretching | Display | D8 | opened beyond rest |
| 5 | Interpersonal sexual | Sexual | Pe · Or | another person in her intimacy |
| 6 | Body limit | Display | D9 | the body at its natural limit |
| 6 | Body protection | Use | O2 · K2 | the body's protective barrier (stretch limit, someone else's excretion) |
| 8 | Pain | Abuse | B1 | pain and force accepted |
| 8.5 | Integrity | Use · Abuse | O3 · B2 | the body visibly harmed or overwhelmed |
| 9 | Dignity | Abuse | P5 | dignity given up |
| 10 | Control | Abuse | — (session extra Max) | self-determination given up |

## 2. How science scales heterogeneous loads

| Family | Sources | Core finding | For us |
|---|---|---|---|
| Cumulative hierarchies (Guttman, Mokken, Rasch) | de Graaf et al. 2009; Shtarkshall et al. 2009; Indonesian premarital scale (CR .971) | Sexual behaviour forms a cumulative ladder (about three quarters progress step by step); Rasch puts the steps on a logit scale with uneven distances from frequencies | The boundaries are a cumulative ladder; who crossed which gives order and empirical distances (rarer = higher) |
| Paired comparison (Thurstone, Bradley-Terry) | Thurstone 1927; GBD disability weights, Salomon et al. 2012 / 2015 | "Which of two is worse?" yields an interval scale; GBD placed 220 very different health states on 0–1 by probit, anchored with a few anchor questions; agreement across countries r ≥ .9; 26 % below 0.05 (dense at the bottom, wide at the top) | The strongest model: different spheres on one scale, distances from judgments |
| Magnitude estimation (psychophysics) | Stevens; Sellin & Wolfgang 1964 and follow-ups | Severity can be judged as ratios; perceived seriousness of offences a power function (exponent ≈ .5 of prison term); strong consensus across groups | Equal perceived steps ≠ equal physical steps; a "how much heavier" question gives distances without a grid |
| Category cutpoints on 0–10 (pain NRS) | Serlin et al. 1995; Paul et al. 2005; reviews | Mild / moderate / severe at 1–4 · 5–6 · 7–10 (others 1–4 · 5–7 · 8–10), derived from interference with function — bands of unequal width | A boundary marks a qualitative change; its value follows from that change |
| Rating scale vs. choice | VAS ↔ standard gamble; Stevens, McCabe & Brazier 2006; comment 2007 | 0–10 ratings and choice-based values relate non-linearly (power curve, or cubic) | Directly set values are unreliable as distances; comparisons are more robust |
| Anchoring vignettes | King, Murray, Salomon, Tandon 2004 | Fixed example descriptions rated by everyone make scales comparable across raters and time | One reference template per boundary as a fixed anchor |
| Domain theories | Haidt, Rozin, McCauley, Imada 1997; Tybur et al. 2009 (TDDS); Fredrickson & Roberts 1997, Fredrickson et al. 1998; Hartling & Luchetta 1999 | Disgust centres on oral incorporation; body products = core disgust, body-envelope violations = animal-reminder disgust; pathogen / sexual / moral disgust are separate; exposure alone causes body shame (objectification); humiliation is a measurable construct | The inner order of a dimension (e.g. where a fluid lands: skin < face < mouth < swallowed) |

## 3. Two reference worlds: population and genre

| Practice | General population | In the genre (content analyses) |
|---|---|---|
| BDSM overall | 1.8 % last year (Australia, n = 19 307; Richters 2008) | — |
| Anal (receptive, women) | 37 % ever (USA, Herbenick 2017) | — |
| Spanking · tying · role play | ≥ 30 % · ≥ 20 % · ≥ 22 % ever (Herbenick 2017) | spanking the most common aggression |
| "Rough sex" behaviours | 47.8 % of women did at least one to a partner (Herbenick 2025) | — |
| Physical aggression in scenes | — | 88.2 % (best-selling DVDs, Bridges 2010) · 45 % Pornhub, 35 % Xvideos (Fritz 2020) · 37.2 % (Klaassen & Peter 2015) |
| Most common forms | — | spanking, gagging, slapping, hair pulling, choking (Fritz 2020) |
| Verbal aggression (name-calling) | — | 48.7 % of scenes (Bridges 2010) |
| Non-consent | as fantasy 62 % of women (Bivona & Critelli 2009), rarely enacted | rare (Klaassen & Peter 2015) |

For a model in front of the camera the genre is the reference world: spanking, gagging and name-calling are almost
standard there — by rarity low — yet weigh heavily by morals and body. **Rarity and load are different measures.** The
industry itself works with boundary lists: performers mark practices "yes", "no" or "needs discussion" (Kink.com forms;
Pennington 2024; DeLacey on webcam models) — the same boundaries as a list instead of a scale.

## 4. Foundation of the distances (decided 2026-12-20)

| | Basis | Strength | Weakness | Role |
|---|---|---|---|---|
| A | Rarity (Rasch over the tenant's crossings) | objective, reproducible | measures spread, not load; tied to the genre | plausibility check |
| B | Perceived load (paired comparison + ratio) | measures what the scale means | one rater | **basis** |
| C | Consequences and risk (pain, injury, dignity, self-determination, …) | strong in the upper range | weak for Display | **built into B** as consequence profiles |

## 5. The present boundaries in the light of the findings (hypotheses, not values)

| Today | Boundary | Finding | Direction |
|---|---|---|---|
| 1 | Nudity | exposure causes measurable body shame; ubiquitous in the genre — the entry | = |
| 2 · 2.5 · 3 | Intentional display · Active assistance · Hands at the region | fine distinctions at the low end are possible (psychophysics; GBD dense at the bottom); whether three boundaries are separable within one point the comparisons must show | ? |
| 4 | Opening | the inside visible: first body-envelope violation — a qualitative change | = |
| 5 | Stretching | same value as Interpersonal sexual, another sphere; continues the body-envelope line | ? |
| 5 | Interpersonal sexual | near-universal in the population (rarity: low), yet the first scene with another person is a classic milestone — A and B disagree most here | ? |
| 6 | Body limit | the bodily limit visible — continues Opening, Stretching | = |
| 6 | Body protection | joins two domains disgust research separates: stretch limit (O2) and someone else's body products (K2, core disgust) | ↑ for body products |
| — | gap 6 … 8 | a threshold for oral incorporation (in the mouth, swallowed) suggests itself | ? missing boundary |
| 8 | Pain | the most common aggression in the genre (rarity: lower); consequences and consent to pain justify a high value; Pain lies above Restrained (C0 6) though spanking is more common than tying | ? (A ↓ · C =) |
| 8.5 | Integrity | visible harm: highest bodily consequence, a clear anchor by C | = |
| 9 | Dignity | name-calling in about every second scene — but the boundary means deliberate humiliation (P5); P1–P4 (4–8) lie below without a boundary of their own | ? missing boundary below P5 |
| 10 | Control | non-consent common as fantasy, rare enacted; total control as the maximum is consistent; no step carries it | = |

## 6. What a consistent scale looks like (criteria)

1. **Cumulative** — who crossed a higher boundary has usually crossed the lower ones (Guttman reproducibility ≥ .90,
   Mokken H ≥ .3), within a sphere.
2. **Transitive** — few circular triads (A > B > C > A); Kendall's coefficient of consistence high.
3. **Equal across spheres** — two boundaries of equal value are preferred about equally often (≈ 50 %).
4. **Distances from judgments** — a distance is as large as the judgments separate it; no fixed grid.
5. **Anchored** — 0 = nothing given up (dressed), 10 = Control (Max).
6. **Stable** — a repeat weeks later gives the same order (test-retest).

## 7. The consequence attributes (version v1 · 2026-12)

Levels are ordinal labels, not values; their weights come from the fit. "–" on a profile = not applicable (counts 0).

| Key | Attribute | 0 | 1 | 2 | 3 | 4 | Grounded in |
|---|---|---|---|---|---|---|---|
| E | Exposure of her body | covered | naked | intimate area shown | the inside shown | | objectification, body envelope |
| M | Her own part | passive | poses for the region | helps without touching | handles the region herself | | Display ladder |
| I | Intimacy with others | alone | someone watches | another person in her intimacy | several | | Interpersonal sexual |
| S | Pain | none | light | clear | strong | | pain NRS |
| U | Integrity of her body | intact | changed for a while (reddened, stretched) | at the limit (gaping, load limit) | harmed (marks, prolapse, injury) | | consequences |
| G | Taking in — where | nothing | contact of mucous membranes | on her (skin, face) | in her, in the mouth | swallowed | disgust: oral incorporation (Rozin) |
| X | Taking in — what | none, her own | saliva | semen | urine | faeces | body products, pathogen disgust (Tybur) |
| W | Dignity | kept | embarrassed, shamed | objectified, demeaned | humiliated, degraded | | Humiliation Inventory |
| A | Self-determination | full | restricted (tied, held) | a reaction forced | her stop overridden | | Control ladder |
| D | Lasting | passing | days (marks, swelling) | lasting (piercing, scar) | | | reversibility |
| O | Publicity | private | could be seen | strangers watch | | | social risk |

Decisions: G was first "health risk" — changed to the place of taking in (medical risk lives in U and in the taking
in); place and substance split into G and X; G and X are judged only as realistic combinations (round 2); D and O added
(2026-12-20).

## 8. Profiles of v1 (scripts/scale-calibration-v1-2026-12.ts)

| Profile | Vignette | E | M | I | S | U | G | X | W | A | D | O |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Anchor 0 | Nothing given up: dressed | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Nudity | Naked, not posing for the intimate area | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Intentional display | Poses so the intimate area is clearly shown | 2 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Active assistance | A held pose or her hands improve the view, without touching | 2 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Hands at the region | Spreads, unfolds, arranges it herself | 2 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Opening | One sees inside her | 3 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Stretching | Opened beyond rest; one sees into the depth | 3 | 2 | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| Interpersonal sexual | Another person enters her intimacy | 2 | 0 | 2 | 0 | 0 | 1 | 1 | 0 | 0 | 0 | 0 |
| Body limit | Shown at her natural limit, gaping | 3 | 2 | 0 | 0 | 2 | 0 | 0 | 0 | 0 | 0 | 0 |
| Body protection · O2 | Stretched to the limit: a fist, something very large, two in one opening | 2 | 0 | 0 | 1 | 2 | 1 | 0 | 0 | 0 | 0 | 0 |
| Body protection · K2 | Someone's urine on her body | 1 | 0 | 1 | 0 | 0 | 2 | 3 | 1 | 0 | 0 | 0 |
| Pain | Force with a visible reaction: slapped, hair pulled, choked | – | 0 | – | 2 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| Integrity | Visibly harmed: welts, wax marks, a prolapse | – | 0 | – | 2 | 3 | 0 | 0 | 0 | 0 | 1 | 0 |
| Dignity | Deliberately humiliated: spat on, called names, made to crawl, on a leash | – | 0 | – | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 0 |
| Control (anchor 10) | Her stop is overridden; total control | – | 0 | – | 0 | 0 | 0 | 0 | 0 | 3 | 0 | 0 |

Choices confirmed with the user: Opening, Stretching and Body limit M 2 (the boundary is the inside and its depth, not
her hands); Interpersonal sexual X 1; Body protection O2 S 1; Integrity D 1. Abuse boundaries "–" on E and I (they lie
as a frame over an act).

**Round-2 items** (scripts/scale-calibration-v1-items-2026-12.ts): 25 single levels (E, M, I, S, U, W, A three each; D,
O two each) and 10 G × X combinations — saliva · mucous contact; semen, urine and faeces each on her · in her or in the
mouth · swallowed. Dominance orders items within an attribute or combination without asking.

## 9. Procedure

1. **Round 1** — the boundaries directly: each with its three nearest in the present order plus long ranges (i, i + 6)
   and the ends — 45 pairs for 14 profiles; stable order and sides per version.
2. **Round 2** — PAPRIKA: the next pair is an open one whose items stand closest in the order known so far; pairs
   implied by dominance or by earlier answers are skipped (simulation: 91–105 questions for the 35 items).
3. **Round 3** — the zero anchor against the three lowest boundaries; up to 6 judgments each of rounds 1 and 2 repeated
   with the sides swapped.
4. **Answer** — seven steps: much / clearly / barely heavier left · equal · barely / clearly / much heavier right. The
   present value of a boundary is never shown. The first judgment freezes the version.
5. **Fit (S4)** — Bradley-Terry with ties and strength; level weights from round 2 (and the profiles of round 1);
   boundary values = sum of their profile's weights, compared with the direct round-1 positions; anchored 0 / 10;
   consistency (circular triads, test-retest agreement); rarity check (Rasch over crossings). Result stored as an
   immutable `ScaleFit`.
6. **Take-over (S5)** — only on the user's decision: dry run showing which values would move, backups, apply.

### Recommendation on the bar (decided 2026-12-20)

The user asked to see a recommendation founded on the scientific background: a **▼ above an answer of the bar** and
**the reasons below** the bar. It is shown **before** answering (the user's choice). Caveat recorded: a recommendation
seen before answering anchors the judgment (Tversky & Kahneman) — the judgments then measure partly the literature
priors. Therefore every judgment stores the recommendation it was given (`recommendedChoice` / `recommendedStrength`),
and the fit reports how often the first answer equals the recommendation, how often it points the same way, and the
mean difference — where the user consciously differs is the information the calibration adds.

**Priors** (agreed as a starting point, 2026-12-20; `ScaleProfile.priorValue` / `priorRationale`, set by
`scripts/scale-calibration-v1-priors-2026-12.ts`, refused once a version is frozen): a value on 0 … 10 for each level
alone; a profile's prior = the sum of its levels (G × X: the heaviest combination it dominates), its rationale = their
reasons — one consistent scale, so the recommendations cannot form circles of their own. The recommended answer
follows from the difference left − right: under 0.4 equal · under 1.0 barely · under 2.5 clearly · else much
(`recommend()` in `src/lib/scale-calibration.ts`). The numbers themselves are not shown.

**Control group (user, 2026-12-20):** on xpulse the first 23 round-1 judgments were made before the recommendation
existed. The priors were added to the frozen v1 anyway — allowed while no judgment carries a shown recommendation; once
one does, the priors are locked. Those 23 stay unchanged as an unbiased control: the fit compares them with what the
priors would have recommended, separately from the judgments made with the recommendation shown.

| Attribute | Level priors (this level alone) | Reason (shown) |
|---|---|---|
| E Exposure | naked 1.0 · intimate shown 1.8 · inside shown 3.0 | body shame (Fredrickson 1998); the inside = body-envelope violation (Haidt, Rozin 1997) |
| M Her own part | poses 0.5 · helps 0.9 · handles 1.4 | her own intent, Display ladder D4–D6 |
| I Intimacy | watches 1.0 · another in her 3.0 · several 4.5 | first partner milestone (de Graaf 2009) |
| S Pain | light 2.0 · clear 5.5 · strong 7.0 | pain NRS bands (Serlin 1995); slapping and choking frequent "no" items |
| U Integrity | changed 1.0 · at the limit 2.2 · harmed 3.0 | reversibility → harm |
| W Dignity | shamed 3.0 · objectified 6.0 · humiliated 8.5 | shame (Fredrickson & Roberts 1997); Humiliation Inventory (Hartling & Luchetta 1999) |
| A Self-determination | restricted 3.5 · forced 6.5 · stop overridden 10 | the top anchor |
| D Lasting | days 0.5 · lasting 2.0 | |
| O Publicity | could be seen 1.0 · strangers 2.5 | |
| G × X | saliva contact 0.3 · semen on her 1.5 / in mouth 2.5 / swallowed 3.5 · urine 3.0 / 5.0 / 6.5 · faeces 6.0 / 8.5 / 9.5 | core disgust is oral (Rozin & Fallon 1987); body products (Tybur 2009) |

Boundary priors (present → prior): Nudity 1 → 1.0 · Intentional display 2 → 2.3 · Active assistance 2.5 → 2.7 · Hands
at the region 3 → 3.2 · Opening 4 → 3.9 · Stretching 5 → 4.9 · Interpersonal sexual 5 → 5.1 · Body limit 6 → 6.1 · Body
protection O2 6 → 6.0 · K2 6 → 8.0 · Pain 8 → 6.5 · Integrity 8.5 → 9.0 · Dignity 9 → 8.5 · Control 10 → 10.

### Contradictions (decided 2026-12-20)

An answer that does not agree with earlier ones shows a notice at once (red: circle or repeat, amber: distances); the
judging goes on. **Contradictions n** next to the rounds opens the list; the dialog shows the judgments involved, each
on its own seven-step bar as it was shown — change one and the dialog says at once whether the contradiction is gone,
or **Keep as intended** (no longer counted as open; can be opened again).

| Kind | When | Rule |
|---|---|---|
| Circle | rounds 1 and 3 (boundaries, anchors) | A > B > … > A, up to 5 long (round 1 does not ask every pair); "equal" breaks a circle. Round 2 cannot make one: PAPRIKA never asks a pair whose order already follows |
| Repeat | round 3 | the mirrored repeat points the other way than the first answer (reported after answering, so the repeat stays unbiased) |
| Distances | rounds 1 and 3 | A > B > C and A > C, but the answer for (A, C) is at least 2 answer steps below what (A, B) and (B, C) add up to (capped at "much") — e.g. much, much, but barely |

A changed answer is kept as a revision (`ScaleJudgmentRevision`: before, after, reason); the judgment holds the current
answer. The fit's test-retest compares the **first** answers, so resolving does not flatter the stability; the fit
reports contradictions (open / intended) and how many answers were changed. Pure detection in `src/lib/scale-issues.ts`.

## 10. The fit (S4) and its results

**Run:** `npx tsx scripts/scale-calibration-fit.ts xpulse` (prints only) · `… --save` (stores an immutable `ScaleFit`).
It can run at any time during judging — after round 1 the direct values are already there.

**Method** (`src/lib/scale-fit.ts`):
- **Answer score** from the left side: much 3 · clearly 2 · barely 1 · equal 0 (negative when the right weighs heavier).
- **Direct** — Scheffé's paired comparisons on a graded scale: least squares θ_left − θ_right ≈ score over the
  boundary and anchor judgments (rounds 1 and 3), anchored Anchor 0 = 0, Control = 10.
- **Profiles** — a profile's value = the sum of its levels' weights; each level adds a non-negative increment over the
  level below (monotone); a G × X combination is one weight, a profile's (G, X) takes the heaviest combination it
  dominates. Non-negative least squares over all judgments; anchored 0 (all levels 0) and Control = 10.
- **Consistency** — circular triads among the boundaries; mirrored repeats (same direction, mean difference); RMS
  residual of the profile model; rank agreement direct ↔ profile.
- **Rarity check** — per boundary, how many of the tenant's people have an act at one of its steps or higher in that
  strand (abuse frames included); logit ln((N − n) / n); rank correlation with the profile values.

**Check on a simulation (dev, 2026-12-20):** a full run (45 + 56 + 15 = 116 judgments, answers from known true values
plus noise) recovered the order exactly; values mostly within ±0.5 (e.g. Pain 5.7 → 5.6, Integrity 12.4 → 12.6), larger
deviations at the ends (Nudity 0.9 → 1.5, Body limit 8.7 → 9.6) because the seven-step answer caps large differences
("much" = 3) — a known limit of linear scoring of a graded scale. If it matters on real data, an ordinal (Thurstonian)
model of the answer steps is the next refinement. Values above 10 are possible: a boundary judged heavier than Control.

### Results

**Interim, 2026-12-20 (xpulse, not saved):** 23 round-1 judgments, all without a recommendation; no circles (0 of 6
fully judged triples); against the priors: 18 of 23 the same direction, 8 the same answer, mean difference 0.00
answer steps. Not anchored yet (Anchor 0 and Control not judged). Rarity among 59 people: Nudity crossed by 50,
Intentional display 45, Active assistance 31, Hands at the region 23, Opening and Interpersonal sexual 11, Stretching 3,
K2 2, Body limit 1, O2 / Pain / Integrity / Dignity 0.

Each saved fit is listed here with date, judgment count, values, weights and consistency.

**Fit 1 — 2026-12-20, xpulse, saved (`ScaleFit` cmxw6epxj0000rr9ynphwe1xy):** 130 judgments (round 1: 45 · round 2: 70
· round 3: 15); 23 of them without a recommendation (the control), 107 with one.

| Boundary | present | direct | profile | crossed by (of 59) | rarity logit |
|---|---|---|---|---|---|
| Nudity | 1.0 | 2.1 | 1.0 | 50 | −1.7 |
| Intentional display | 2.0 | 2.8 | 2.1 | 45 | −1.2 |
| Active assistance | 2.5 | 3.9 | 2.8 | 31 | −0.1 |
| Hands at the region | 3.0 | 4.1 | 3.1 | 23 | 0.4 |
| Opening | 4.0 | 5.2 | 3.9 | 11 | 1.5 |
| Interpersonal sexual | 5.0 | 5.5 | 4.7 | 11 | 1.5 |
| Stretching | 5.0 | 6.1 | 5.5 | 3 | 2.9 |
| Body limit | 6.0 | 6.5 | 6.2 | 1 | 4.1 |
| Pain | 8.0 | 7.8 | 7.0 | 0 | 4.8 |
| Body protection · O2 | 6.0 | 8.2 | 7.2 | 0 | 4.8 |
| Body protection · K2 | 6.0 | 7.8 | 7.4 | 2 | 3.3 |
| Dignity | 9.0 | 8.7 | 8.3 | 0 | 4.8 |
| Integrity | 8.5 | 9.7 | 9.6 | 0 | 4.8 |
| Control | 10 | 10 | 10 | — | — |

Level weights (increment over the level below): E +1.0 / +1.1 / +1.1 · M +0.0 / +0.7 / +0.3 · I +0.3 / +1.9 / +1.4 ·
S +2.7 / +2.6 / +0.9 · U +1.6 / +0.7 / +1.1 · W +3.4 / +2.8 / +2.1 · A +2.0 / +2.6 / +5.4 · D +0.7 / +1.2 · O +0.9 / +1.0 ·
G × X: saliva·contact 0.4 · semen on 2.1 / in 2.5 / swallowed 2.6 · urine on 2.7 / in 5.1 / swallowed 6.1 · faeces on 6.6
/ in 9.0 / swallowed 9.4.

Consistency: 0 circular triads of 27 fully judged triples · repeats 8 of 12 the same direction, mean difference 0.75
answer steps · 0 open contradictions, 2 answers changed in the resolve dialog · profile residual RMS 0.87 answer steps ·
rank direct ↔ profile 1.00 · rank profile ↔ rarity 0.96.

Recommendation pull: the control (no ▼) gave the answer the priors would have recommended 8 of 23 times (35 %), the same
direction 18 (78 %); with the ▼ shown 65 of 107 (61 %), the same direction 88 (82 %), mean difference −0.07 steps. The
recommendation pulled mainly the *strength* of the answers, hardly their direction — read the distances with that caveat.

Reading: up to Body limit the judgments confirm the present values within ±0.5 (Profile). Above 6 it moves: Pain −1.0,
Body protection +1.2 / +1.4 (now above Pain), Integrity +1.1, Dignity −0.7 — Integrity now above Dignity (present:
the other way round). Stretching now above Interpersonal sexual (present: equal). The direct values sit higher at the
low end — the zero anchor was judged only against the three lowest, and the seven-step cap compresses large distances
(see the simulation check); the profile values use all rounds and are the ones to read.

**The upper range examined (2026-12-20).** The user's direct judgments among Body limit, Pain, O2, K2, Dignity,
Integrity and Control (first answers): Pain = O2, Pain = K2 (changed from "Pain barely" in the resolve dialog), O2
barely > K2; Dignity barely > Pain, Integrity barely > Pain; Dignity clearly > K2, Integrity clearly > O2 and K2;
**Dignity = Integrity**; Body limit clearly below Pain / O2 / K2; Control clearly above Pain, Dignity, Integrity.
Three tiers: Body limit < Pain ≈ O2 ≈ K2 < Dignity ≈ Integrity < Control. Unstable in exactly one place, the step from
the Pain group to Dignity / Integrity: Integrity vs Pain blind "barely", repeated under the ▼ "much"; Dignity vs K2
blind "clearly", repeated under the ▼ "equal". Every comparison with Control was made under the ▼ (from the priors
Integrity 9, Dignity 8.5 against 10).

*Dignity — what it measures (decided with the user):* degradation through words **and acts** — done to her (spat on,
led on a leash, written on, used as an object) or that she is brought to do herself (crawl, beg, eat from the floor),
as long as the act carries no bodily load of its own (pain → S, harm → U / D, body products beyond saliva → G × X,
restraint → A). The v1 vignette ("spat on, called names, made to crawl, on a leash") is therefore essentially a pure
W3; it stays. No new version.

*Models compared* on all 130 judgments (RMS in answer steps · AIC, lower = better):

| Model | RMS | AIC | Pain | O2 | K2 | Dignity | Integrity |
|---|---|---|---|---|---|---|---|
| 1 additive (fit 1) | 0.87 | 32.6 | 7.0 | 7.2 | 7.4 | 8.3 | 9.6 |
| 2 additive + overlap of S / U / D | 0.87 | 34.5 | 7.0 | 7.2 | 7.4 | 8.3 | 9.6 |
| 3 saturation towards the top, v = c·(1 − e^(−Σw)) | 0.84 | 26.0 | 7.1 | 6.9 | 7.6 | 8.4 | 9.0 |
| 1 without the two repeats made under the ▼ | — | — | 7.1 | 7.1 | 7.3 | 8.4 | 9.4 |

The overlap term came out ≈ 0: no sign in the judgments that marks double-count pain (the first hypothesis — that
Integrity's gap comes from adding S + U + D — does not hold). Saturation fits slightly better: near the top the user
places two "clearly" steps (Pain group → Dignity / Integrity → Control) into ~3 points — the perceived steps are
denser there. (A fourth model, the strongest dimension + λ · the rest, was stopped by a timeout; with no overlap found
it was not pursued.)

*The user's expert judgment:* the step Integrity → Control is too large — when her integrity is at stake, that is
close to the loss of control, about 9.5; the groups below rise by about +0.5; Dignity a little below Integrity, ~9.2.
Tested against the judgments (focus = pairs among Body limit … Control):

| Variant | Pain | O2 | K2 | Dignity | Integrity | RMS all | focus without ▼ | focus with ▼ |
|---|---|---|---|---|---|---|---|---|
| Fit 1 (free) | 7.0 | 7.2 | 7.4 | 8.3 | 9.6 | 0.87 | 0.98 | 0.76 |
| only Integrity 9.5 + Dignity 9.2 held | 7.1 | 7.3 | 7.7 | 9.2 | 9.5 | 0.88 | 0.89 | 0.91 |
| **all five held (fit 2)** | **7.5** | **7.7** | **7.9** | **9.2** | **9.5** | 0.89 | **0.82** | 0.92 |
| Dignity = Integrity 9.5 | 7.5 | 7.7 | 7.9 | 9.5 | 9.5 | 0.89 | 0.80 | 0.99 |

The anchors cost almost nothing overall and fit the user's **unprompted** judgments better than fit 1 does; fit 1
fits mainly the judgments made under the ▼. The anchors read as a correction of the recommendation's pull, not as a
contradiction of the data.

**Fit 2 — 2026-12-20, xpulse, saved (`ScaleFit` cmxw8jwwk0000ts9ynwmitzmx), method "scheffe-direct + nnls-profiles
v1 + expert anchors"** (`--pin "Pain=7.5,Body protection · O2=7.7,Body protection · K2=7.9,Dignity=9.2,Integrity=9.5"`;
each anchor is a weighted row row(p) − value/10 · row(Control) ≈ 0 in the least squares, `PIN_WEIGHT` 40). The current
reading:

| Boundary | present | fit 2 |
|---|---|---|
| Nudity | 1.0 | 1.2 |
| Intentional display | 2.0 | 2.3 |
| Active assistance | 2.5 | 3.0 |
| Hands at the region | 3.0 | 3.4 |
| Opening | 4.0 | 4.0 |
| Interpersonal sexual | 5.0 | 5.2 |
| Stretching | 5.0 | 6.0 |
| Body limit | 6.0 | 6.5 |
| Pain | 8.0 | 7.5 (anchor) |
| Body protection · O2 | 6.0 | 7.7 (anchor) |
| Body protection · K2 | 6.0 | 7.9 (anchor) |
| Dignity | 9.0 | 9.2 (anchor) |
| Integrity | 8.5 | 9.5 (anchor) |
| Control | 10 | 10 |

Level weights: E +1.2 / +1.2 / +1.0 · M +0.0 / +0.7 / +0.4 · I +0.4 / +1.9 / +1.4 · S +2.9 / +2.7 / +1.0 · U +1.9 / +0.6
/ +1.1 · W +3.6 / +2.8 / +2.8 · A +1.7 / +3.2 / +5.2 · D +0.4 / +1.8 · O +1.0 / +1.0 · G × X: saliva·contact 0.5 · semen
on 2.0 / in 2.6 / swallowed 2.7 · urine on 2.8 / in 5.2 / swallowed 6.3 · faeces on 6.8 / in 9.3 / swallowed 9.6.
Profile residual RMS 0.89; consistency as fit 1. Not in the catalogue — S5 only on the user's explicit decision.

## 11. The parallel rating framework and version v2 (2026-12-20/21)

**Why.** Base + surcharges grew opaque: each surcharge was sound on its own, but nothing checked whether two of them pay
for the same load (the audit found eight such cases). Taking the fitted boundary values into the step values would not
fix that. Decided: build a **completely parallel framework**, leave the live one untouched, switch only after the final
OK and then clean the data.

**Three layers** — the pattern of every mature rating system found (IARC questionnaire → per-region matrix; EQ-5D
descriptive system ↔ country value sets, with mapping from clinical instruments; CVSS v4 metric vector → expert-ranked
equivalence classes, which replaced a formula; AIS dictionary → ISS with an explicit combination rule; MS-DRG ICD →
grouper → relative weight; Azure AI Content Safety severity per category):
1. **Description** — the scene description stays the recording tool, read only (ADR-0044).
2. **Profile** — one profile per **woman × photo** (ratings are always made on single photos and stay traceable to
   them; knowledge from several photos, e.g. ass to mouth, the user enters on the photo). Built from the **sentences**
   (verb × port × means / object × size / depth × extras) through a crosswalk — not from the derived strands, so fluid
   transitions (playing → penetrating, finger → toy) fall out of the levels; the Display grade, the frames and the
   photo's Exposure grade are sources too. Within an attribute the highest level counts. Correctable per photo.
3. **Value set** — the fit: level weights, a **saturating** combination towards 10 (the judgments place the upper range
   denser than a sum allows), the user's anchors.

**Uses** (all four): peak per person (the heaviest photo, plus the **envelope** — the highest level reached per attribute,
shown, not valued), sort and filter, understanding a photo, course and comparison per dimension. Values are continuous;
a boundary marks the kind of action on the ruler, not a floor. A per-photo **Details delta** (the closeness of the lens,
XXS −0.5 · XS −0.3 · S 0 · M 0 · L +0.3 · XL +0.6 · XXL +1.0, set by the user) is added after the saturation — one of the
very few per-photo levers; it is not judged.

**The display space re-cut by what is seen** (most ratings lie on D4–D9 — the models' normal path; tracing a model's
development there is a goal). The measure is the result, not the mechanism: the same opening can come from a pose, a
pull or the hands; hands can as well cover or pull lengthwise.

| | v2 attribute | levels |
|---|---|---|
| E | Exposure of her body | covered · partially uncovered · naked · intimate area shown |
| F | Body function (always with a level of E) | none · shown (she urinates, squirts) |
| M | **Commitment** — her effort for the picture | passive · joins in (holds a simple pose) · engaged (works the pose) · all in (demanding, acrobatic) |
| Z | Putting on display — the photo's Exposure grade | lets it be seen · shows · exposes · puts on maximal display |
| V | **Opening — what is seen** (pussy · anus; key V, not V — no umlaut) | closed · parted (inner labia · rosette) · pink: vestibule, introitus, glans, urethra (· rim stretched) · entrance open · inside: walls (· canal) · depth: canal, vault (· rectum) · to the cervix (· far end) |
| I | Intimacy with others | alone · someone watches · another person · several (2–3) · many (4+) |
| S | Pain | none · light · clear · strong |
| U | Integrity — the mouth is an opening too | intact · **penetrated** · changed for a while · at the limit · harmed |
| G × X | Taking in, judged as combinations | where: mucous contact · on her · **on her face** · in her / mouth · swallowed; what: saliva · **anal contact** · semen · urine · faeces |
| W · A · D | Dignity (words **and** acts without own bodily load) · Self-determination (he leads → A1) · Lasting | as v1 |
| O | Publicity | private · secluded outdoors · could be seen · passers-by in view · strangers watch on purpose |
| T | Taboo zone | none · at her anus (once per photo) |
| R | Real reaction | posed · visibly aroused · orgasm |
| H | Attitude (per woman × scene, nominal) | neutral · seductive · playful · experimenting · naughty · nasty — order from the judgments |

Not valued (description and filter only): labia form, focus port, amount, condom (no mucous contact → no G × X),
relation and first time (later with the moral framework). The presentation matrix, the ass-to-mouth mark and all
surcharges retire with the switch.

**The calibration frame (2026-12-21).** The photos rated so far do not span the space — they were never chosen for
it. The user collects them on purpose in a collection **"Kalibrierung"** (any photo of the library, one woman alone);
round 4 takes them in on a click and shows **Wanted photos** (`src/lib/scale-coverage.ts`): the core grid V (0–6) × Z
(low 0–1 · high 2–3), two photos per cell with commitment crossed (one M 0–1, one M 2–3 — the "unfitting" combinations,
e.g. closed but fully staged, or deep open but restrained, separate the axes); E partial 2 · naked 2; F body function
2; U stretched 2 · at the limit 2 · prolapse 1; at her anus 2 each at V 1 / 3 / 5 / 6; R aroused 3 · orgasm 2; optional
partners, outdoors, G × X, a mood. The levels are set on the page (no description needed); whether the crosswalk from
a description reaches the same levels is a separate check later. E is exclusive again: a body function is its own
attribute **F** (always together with a level of E). The opening's key is **V** (no umlaut).

**Calibrating v2.** Abstract single levels of very different kind proved hard to weigh against each other (the user,
2026-12-21). So the new levels are measured on **real photos placed on the ruler** (round 4): about 40 described
photos of the tenant, one woman each — Display D3–D9 by quota, varied in Z and V, different models preferred — plus
photos for anus, visibly aroused, a body function, penetrated, facial, urine, several partners, outdoors, a mood; a
vignette on a familiar situation where no photo exists. Each photo's levels come prefilled from its description
(`scripts/scale-calibration-v2-placements-2026-12.ts`, the first crosswalk) and are corrected by the user; the value is
set on the ruler with the boundaries as landmarks. The fit reads each value like a weighted anchor
(`PLACEMENT_WEIGHT` 2 — about two judgments) together with the carried paired judgments.

Version v2 (`scripts/scale-calibration-v2-2026-12.ts`) carries the v1 judgments (120 of 130): the boundaries get v2
profiles (Nudity E2 · Intentional display E3 M1 · Active assistance E3 M2 V1 · Hands at the region E3 M2 V2 · Opening
E3 M2 V3 · Stretching E3 M2 V5 U2 · Interpersonal sexual E3 I2 U1 G1 X1 · Body limit E3 M2 V6 U3 · O2 E3 S1 U3 G1 · K2
E2 I1 G2 X4 W1 · Pain S2 U2 · Integrity S2 U4 D1 · Dignity W3 · Control A3); the round-2 items are renumbered (E "the
inside shown" → V inside); the three old M items (poses / helps / handles) mean something else now and stay in v1 with
their 10 judgments. Fit: `--model saturation` (on the v1 judgments with the user's anchors: RMS 0.86 vs 0.89 additive;
with Control at 10 the asymptote lies at 12.7 — whether Control stays at 10 or the asymptote is 10 is decided at the
fit). Round 3 now keeps a repeat once answered (judgments carried with new ids no longer move the plan).

### Version v2.1 — the display space on real photos (2026-12-21)

Placing the first solo photos of "Kalibrierung" showed where v2 did not fit, axis by axis (the user):

- **E** mixed the state of nudity with the intimate area: "intimate area shown" implied nothing about naked (a lifted
  skirt shows it partially uncovered). E is now the state of nudity only: covered · partially uncovered · naked.
- **V** was built for the *opening*, but most photos do not differ in an opening — they differ in how freely the
  private parts are presented, while the opening is closed or only as open as the pose makes it. And one V for pussy
  and anus could not say "pussy pink, anus closed"; the anus was only switched on through T.
- **Z** therefore becomes the display of the private parts — the result, not her intent (her effort is M): not in view ·
  hinted · incidental · shown · laid open · **maximal display** (the pose aims at it and is pushed to the limit; the
  closeness of the lens stays the per-photo Details delta).
- **VP / VA** are detail grades per opening: not in view · **natural** (as her anatomy shows it) · **apart** (the pose
  opens the outer labia / the cheeks slightly) · **gaping / spread** (the pose opens them wide, the inner labia / the
  rosette lie free, untouched) · then the v2 opening levels (VP parted · pink · entrance open · inside · depth · cervix;
  VA rosette relaxed · rim stretched · ring open · canal · deep · far end). Levels 2–3 are judged by the outer labia /
  the cheeks, which the pose moves the same way for everyone — the inner labia's own visibility would value anatomy
  (labia form is not valued); the idea of the level counts where an anatomy fits the words less well.
- **T** is the taboo bonus at her anus: the anus is the picture's theme (set by hand), or an act at it. Merely seen is
  VA. May be reworded when other taboo breaks come up.
- **R** "posed" was wrong as the zero — a nervous model in a public scene is not posing, she acts as the scene asks:
  in role · **real feeling** (nervous, shy, embarrassed, giggling) · visibly aroused · orgasm. Real suffering stays in
  S / W / A; the highest counts; may turn nominal if the placements say so.
- **U** "Integrity · intact" read as if anything above 0 broke her; it is load: **Strain** — the load on the tissue,
  whatever causes it. Re-cut the same day on real photos: VP / VA only say what is seen, so how the sight is reached —
  fingers helping the opening, pull, something inside — must count somewhere, and that is U (the first cut, "spreading
  by hands is no strain", left the common finger-assisted poses at U 0). Each level names both ways, from outside / from
  inside: **none** (the pose alone) · **light** (fingers hold open or help, light pull, tissue relaxed / a finger or toy
  at or just in) · **clear** (pulled clearly, skin taut / something of normal size in her, the mouth too) · **stretched**
  (strong pull, clamps, weight, stretch marks / large, deep, several fingers, a closed instrument) · **at the limit**
  (pulled to the limit / fist, very large, two in one opening, deepthroat, an **opened speculum** — made to open to the
  limit) · harmed. Holding herself open is M 2 and U 1–2 at once (effort vs load, no double count). Gaping as a sight
  counts once, in VP / VA. Trade-off taken: "something is in her" is no level of its own any more (it shares U 2 with a
  clear pull); for partner acts I, G, T carry the difference. Ordinals unchanged → no recode; only names
  (`scripts/scale-calibration-v2-1-strain-2026-12.ts`, levels in `src/lib/scale-strain.ts`); photos with fingers
  helping are re-set by hand.
- **O** is the risk of being seen × how fast she can withdraw: private · **at the window** (inside, one step back
  suffices) · secluded · could be seen (the place decides, not the crop) · people in view · seen on purpose; it counts
  only when something is exposed (E ≥ 1 or Z ≥ 1).
- **H** gets **innocent** (the role of the good girl — real shyness is R) and **sensual** (tender, with herself, not
  aimed at the viewer); "proud" goes into naughty or nasty.
- F unchanged. I, S, G × X, W, A, D unchanged — later rounds (solo first).
- The boundary "Hands at the region" is called **Active revealing** in v2.1 (she actively reveals more than the pose
  gives; the series Intentional display → Active assistance → Active revealing → Opening). Only the calibration label;
  the live boundary keeps its name. The ruler matches fits of earlier versions by the live boundary's title.

Boundaries in v2.1: Nudity E2 · Intentional display E2 Z3 VP1 M1 · Active assistance E2 Z4 VP3 M2 · Active revealing E2
Z4 VP5 M2 · Opening E2 Z4 VP6 M2 · Stretching E2 Z4 VP8 M2 U3 · Interpersonal sexual E2 VP1 I2 U2 G1 X1 · Body limit E2 Z4
VP9 M2 U4 · O2 E2 VP1 S1 U4 G1 · K2 E2 I1 G2 X4 W1 · Pain S2 U3 · Integrity S2 U5 D1 · Dignity W3 · Control A3. Items and
placed photos are recoded (`recodeV2to21`: E3 → E2 + natural at the opening, VA when T was the anus; V k → k + 3, closed
→ natural; U, O, R + 1; Z + 2); all judgments, ratings, revisions and accepted contradictions are carried. Wanted photos:
VP 1–9 × Z low (0–2) / high (3–5) and VA alike, two per cell with M crossed (72), plus exposure, body function, strain,
taboo, real reaction, publicity and the seven attitudes. On the page E Z VP VA M U F T R O H are always shown. Each axis and each boundary explains itself on hover; the wording
(what it measures, what not, every level; the kind of action per boundary) is kept in `src/lib/scale-explanations.ts`.

### v2.1 recut on real photos (2026-12-21, the same day)

Rating the first photos showed the same pattern three times: an axis one has to *interpret* rather than *see* becomes a
premium one sets one time and forgets the next — no measure. **Rule since: only what is visible on the photo is valued;
interpretations stay description.**

- **T leaves.** In solo photos everything "more" at the anus is seen in VA, and VA's weights come from the placements —
  a taboo premium on top counts it twice (or is forgotten). In partner acts the higher load of anal penetration is in the
  strain. T had no judgment and one placed photo.
- **Strain splits like V** (the user: "it DOES make a difference"): U did not know the opening, so a finger in the anus
  and in the pussy were the same U, and with an object in her VA often stays low. **UP** strain at the pussy, **UA**
  strain at the anus — the ladder of the U re-cut, ways from outside / inside, the opened speculum at the limit, prolapse
  as harmed; only meaningful when VP > 0 / VA > 0 (the page locks them otherwise, the service refuses them, setting the
  opening to 0 clears its strain). Whether the anus weighs more comes from the fit, not from a premium. **U** stays for
  the rest of the body as **Body load** (mouth and throat, nipples, skin — a general load rather than stretching), so
  Pain (choked, slapped) and Integrity (welts, wax) keep their meaning. Recode in place: Stretching, Interpersonal
  sexual, Body limit, O2 U → UP; Pain, Integrity and the single U items stay U; Active revealing and Opening get **UP 1**
  (she holds the region open); placed photos U → UA where T was set, else UP.
- **H leaves the valuation.** Attitude — natural or played — is the rater's interpretation. It may come back as an
  unvalued description / filter (the scene description's moods). Two placed photos lose "naughty"; no judgment.
- **R becomes Arousal signs**, only the visible: 0 none · 1 signs (one: wet, hard nipples, swollen / reddened labia,
  flushed skin) · 2 unmistakable (several at once, dripping wet, a visible orgasm). Nervous, shy, giggling are
  interpretation and leave; in public scenes O carries the load; squirting stays F. Three levels rather than a switch:
  dripping and swollen shows more than hard nipples (which alone may be cold → 0). R had no profile.

Changed in place in v2.1 (the user's decision; every judgment and rating stays) —
`scripts/scale-calibration-v2-1-recut-2026-12.ts`, ladders in `src/lib/scale-strain.ts`. Boundaries now: Active
revealing E2 Z4 VP5 UP1 M2 · Opening E2 Z4 VP6 UP1 M2 · Stretching E2 Z4 VP8 UP3 M2 · Interpersonal sexual E2 VP1 I2 UP2
G1 X1 · Body limit E2 Z4 VP9 UP4 M2 · O2 E2 VP1 S1 UP4 G1 · Pain S2 U3 · Integrity S2 U5 D1 (the rest unchanged). On the
page E Z VP UP VA UA M U F R O are always shown; Wanted photos: the core grid plus UP 1–5, UA 1–5, arousal signs, exposure,
body function, publicity.

### Example categories and Details (2026-12-21)

The user rates many photos that strike him as "a perfect example for …". Each placed photo can carry **one category**
(named on the card, created on the spot; tenant-wide, so it outlives a version; optionally linked to the boundary it
exemplifies) and a **note**. One per photo, not several: the cross-check needs clear groups — a photo that seems an
example of two things says the categories are cut too coarse or too fine (that goes into the note). The **cross-check**
asks (a) whether photos of one category were placed alike (spread; which axes / Details differ inside it — different
photos or a different judgment?) and (b) whether the categories keep their order among each other and against the
boundaries; a category linked to a boundary is a direct test of that boundary's profile and vignette.

**Details** (closeness of the lens, XXS … XXL) is recorded per photo by hand — the user cannot rule out that the zoom
sways his placement. Not an axis (decided earlier: a per-photo delta, start values XXS −0.5 … XXL +1.0); now it is
*measured*: the fit (next step, before fit 3) estimates value = f(profile) + δ(Details) with M = 0, giving the measured
deltas against the start values, zoom-free axis weights, and every photo normalised to neutral zoom — only then is the
comparison with the boundaries (vignettes, no zoom) fair. Wanted photos asks for a spread of Details (far · M · L · XL ·
XXL, 3 each); pairs of the same pose far and near isolate the effect best. Not read from the live ratings (isolation;
set by hand on the photo). Migration `20261221160000_scale_categories` (table `ScaleCategory`, profile columns
`categoryId`, `note`, `details`).

### The value belongs to the category (2026-12-21)

The user: the level value should always be given to a category — a group of photos —, a photo without one being its
own (still unnamed) category; where the calibration needs a value per photo, the photo takes its category's. This is
the logic of a **grouper** (DRG: every case inherits its group's relative weight; whether a group is homogeneous is
checked on a per-case signal measured independently of the weight, the cost). Decided, one question at a time:

1. **Only the category carries the value** — no per-photo deviation (it would bring back the surcharges the v2 model
   removes): a photo that does not fit belongs to another category. The consistency check, which a single value per
   group would make empty, comes from signals per photo: the axes that differ inside a category; the fit's prediction
   per photo against the category value; a photo's own earlier placement, kept as evidence; later optionally blind
   spot checks.
2. **Details:** a category is placed by a **reference photo** (the one on whose card it is placed). The other photos
   take value + δ(own Details) − δ(reference Details) — start deltas XXS −0.5 · XS −0.3 · S 0 · M 0 · L +0.3 · XL +0.6
   · XXL +1.0 until the fit measures them. The fit takes **one data point per category** (the reference photo's profile
   and value): no circularity (δ is not learnt back from values computed with δ), no weighting of large categories.
3. **Moves:** a placement is a judgment about category X seen through photo P (`ScaleRating.categoryId`; null = the
   photo alone; repeats null). X's value = its latest placement; when that placement's photo has left X, the judgment
   goes with the photo and X is to be **placed again** (an automatic new reference would let the value stand for a
   photo never looked at for it). A photo with its own value joining an unplaced X brings it along (written as X's
   first placement through P); joining a placed X it takes X's value, its own stays as evidence. Merging categories:
   not built until needed.
4. **Overview:** below the unchanged horizontal ruler, a vertical **ladder** (one row per category / single photo, low
   to high, all photos as thumbnails, the boundaries as divider rows at their value, the gap to the row before)
   replaces the cross-check — chosen over a true vertical axis (rows collide where values lie close) and a list with a
   mini axis (more effort, little gain).

On xpulse at the switch: 25 placed photos, 7 with a value (14 placements with repeats), 0 categories — the 7 become
single categories with their own value, nothing to convert. Pure logic `src/lib/scale-categories.ts`
(`placementState`, `fitPoints`, `adoptOnJoin`, `ladderRows`); migration `20261221200000_scale_category_value`.

### Comparing by eye (2026-12-22)

The user cannot judge unbiased yet: a photo is first described by its axes, then sorted into a category (or founds
one), and the category's value is only "more than X, less than Y". So the work is **relative sorting by exemplars**,
not scoring — the way rubric exemplar sets, Lightroom's Compare / Survey, PACS hanging protocols, diff tools ("only
differences") and card sorting / Q-sort handle it. Decided, one question at a time:

| Question | Decision |
|---|---|
| Inside a category | Reference ★ fixed left, a candidate right, ←/→ through the photos (Lightroom Compare); between them the axis strip — only the differences coloured with ▲ ▼ (≠ for a nominal axis), equal axes greyed, Details apart; a filmstrip; *Make reference*, *Move this photo to …*. Full screen, Esc closes |
| Between categories | A **line-up** of every placed category (one photo each, its reference) by value; click two tiles to pick the pair (the lower value left), two stacks below — A/D cycles the left, ←/→ the right, Tab the next neighbour pair |
| What the strip compares there | The two photos shown (it follows the cycling), each category's range per axis greyed behind — a difference that holds for every photo stands out |
| Changing values there | ⇄ / X swaps the two values, −/+ moves one by 0.1 (Shift 0.5) — each a new placement through the category's reference photo |
| The strip's texts (asked after first use) | A **mirrored table**: the left photo's level text on its side, the right photo's on the other, axis + direction in a narrow middle column, the heavier side bold; equal axes one muted line with the text once; the column 15rem (was 13rem) so the photos stay large |
| History | The photos' own earlier placements (amber ring, evidence range, "this photo alone") are **off by default** behind a *History* switch (per browser) — they mean little yet and confuse; the data stays |

*Make reference* places the category through the candidate at the candidate's current value (category value moved by
the Details difference), so no photo's value changes, only the ★ moves. Pure helpers `axisDiff`, `axisRanges`,
`lineup`, `membersByReference`, `swapPlacements`, `nudgePlacement` in `src/lib/scale-categories.ts`; writes through
`recordRatings` (several placements in one transaction). No migration. Later option, not decided: categories only
**ordered** (ordinal), the numbers coming from the boundaries and the fit.

### Managing the categories (2026-12-22)

| Question | Decision |
|---|---|
| Where | A collapsible **Categories** table in round 4 below the ladder — every category, empty ones too: reference photo, name, description, boundary, photos, value; search and *+ New category* |
| Delete | Only an **empty** category (no photo in any version); a full one is emptied by moving its photos or by a merge |
| Merge X into Y | X's photos join Y, then X is deleted. The **target keeps** its value, reference photo and boundary; X's value stays as history. An unplaced Y takes X's value and reference photo (a placement of Y through X's reference photo, like a photo joining); a Y without boundary takes X's. The dialog shows the outcome first |
| Description | New optional `ScaleCategory.description` — the category's defining features, like a rubric's exemplar text; edited in the table, shown in Compare above the photos. Migration `20261222120000_scale_category_description` |

Service `deleteCategory` / `mergeCategory` (one transaction; the merge rule is the pure `mergeAdopt` in
`src/lib/scale-categories.ts`, read against the current version).

### VP / VA — opening stages with anatomy anchors (2026-12-22)

**The problem.** VP 1–4 described three structures — the outer labia, the inner labia and the inside — as one sequence
(natural → outer apart → outer gaping, inner free → inner parted → pink …). That sequence presumes one anatomy. Worked
through a matrix of three parameters — **O** outer labia (full · mid · small), **I** inner labia protrusion (hidden ·
edge · prominent; cf. the Motakef / Franco classes) and **T** tension of the inner labia (taut · slack) — six typical
types under five poses (legs closed · apart · wide · maximal · + hands): the same pose gave **up to three VP steps**
between types by anatomy alone (slack inner labia skip "apart" and "gaping": nothing there opens), and prominent taut
inner labia had no level at all. VP 2–3 were also defined "by the pose", which Z already measures (double count).

**Two decided rules collided:** "only what is visible is valued" (more visible → higher) and "the labia form is not
valued" (v2.1). **The user's resolution:** the scale locates a model *within her boundaries* — the construct is **her
opening**, not the viewer's explicitness; and the same opening shows differently by anatomy: the outer labia yawning
(covering), taut prominent inner labia standing free with the **groove** between them, or **pink** between slack ones —
for her presumably the same feeling of opening.

**How other fields solve it.**

| Field | Problem | Solution taken |
|---|---|---|
| Psychometrics — differential item functioning, measurement invariance | the same latent trait yields a different observable answer by group | one scale, group-specific anchors so equal stage = equal trait |
| BARS (behaviourally anchored rating scales) | abstract levels read differently | each level anchored by concrete examples, one per typical situation |
| FACS (facial action coding) | faces differ in anatomy | intensity judged as the change from the person's own neutral face |
| POP-Q (prolapse staging, Bump et al. 1996) | anatomy varies | measured against an invariant landmark (the hymen) |
| Messick, construct-irrelevant variance | a nuisance variable inside a level | keep it out of the construct, or the fit weighs a mixture |

**Decided (A′):** one ladder of opening stages; stages 1–3 have a neutral definition and a sign per anatomy anchor —
G1 *covering* (full outer, inner hidden), G2 *taut inner* (prominent inner labia that stay together), G3 *slack inner*;
from stage 4 the sight is the same for all. **Implicit**: no anatomy is stored per woman; the anchors only help to read
the stage, each with the user's own example photos (`ScaleLevelExample`, marked on the card). The labia form stays
unvalued.

| VP | Stage | G1 covering | G2 taut inner | G3 slack inner |
|---|---|---|---|---|
| 1 | closed | the slit closed | the inner labia hang together | the inner labia in view, together |
| 2 | apart | the outer labia slightly open | the outer labia back, the inner a closed curtain | the inner labia slightly apart, a line |
| 3 | free | the outer labia yawning, the inner free | the inner labia stand free, the groove between them | pink shows between the inner labia |
| 4 | vestibule open | introitus, urethra free — the same for all | | |
| 5–8 | entrance open · inside · depth · cervix | | | |

Spread of a pose column across the six types: up to 3 steps before, up to 2 with "deepest visible landmark" (option
A), **at most 1 with A′** — the remaining step is real (slack inner labia open the vestibule earlier) and cannot be
defined away without giving up "only the visible". The course of *one* woman is unaffected by any of these ladders
(her anatomy is constant); the anatomy biases the comparison between women and so the fit. **To watch in fit 3:** VP
2–3 and Z rise together; if they are near collinear, targeted pairs (same Z, different VP and vice versa) anchor them.

**VA** keeps its levels (the ladder was already layered: cheeks → rosette → the ring); stage 1 is renamed *closed*,
stage 3 *free*; stages 1–3 get two anchors by the cleft — A1 *full / deep* (a wide spread is needed) and A2 *slim /
flat* (a light pose shows the rosette free); no recode.

**Recode (in place in v2.1, `scripts/scale-calibration-v2-1-vp-2026-12.ts`):** VP 0–3 stay · old 4 *parted* (unused)
deleted · old 5 *pink* → 4 *vestibule open* · old 6–9 → 5–8 (`recodeVp`). Profiles keep their level rows, so the
boundaries (Active revealing 5 → 4, Opening 6 → 5, Stretching 8 → 7, Body limit 9 → 8), the items (labels follow the
new names), the placed photos and every judgment keep their meaning; there was no fit on v2.1 yet. Placed photos at
old 5 get the note "VP to check" — 4, or 3 *free* when only a pink line shows. Attribute names: *Pussy — how far
opened*, *Anus — how far opened*.

#### Anchors checked against the ten labia combinations (2026-12-23)

An informal overview ("Common informal combinations of labia appearance", built on Lloyd 2005 and Kreklau 2018; no
clinical status) describes the outer labia by fullness (full · moderate · thin), the inner by protrusion (hidden ·
flush · mildly · strongly protruding) and thickness (thin · moderate · thicker), asymmetry on top, and ten common
combinations. It confirms the two premises — no form is "normal", so form stays unvalued; a curtain in view at rest is
still stage 1 — and showed a weakness: the old G3 text tied *slack* to small outer labia, while what separates groove
from pink is the **inner labia's firmness** (a delicate curtain has moderate outer labia and still falls apart).

For our purpose the three variables reduce to two: **coverage at rest** (outer fullness × inner protrusion: covered ·
at the edge · in view — it shapes stages 1–2) and **firmness of the inner labia** (hold together · fall apart — it
shapes stage 3). Every combination traced through stages 1–3:

| # | Form (outer · inner · thickness) | 1 closed | 2 apart | 3 free | Anchor |
|---|---|---|---|---|---|
| 3 | soft closed (full · hidden · thin) | slit closed | outer slightly open | outer yawning, a pink line | G1 |
| 7 | simple tucked (moderate · hidden · thin) | slit closed | outer slightly open | outer yawning, a pink line | G1 |
| 4 | puffy with peek (full · flush · moderate) | slit, edge in view | outer slightly open | outer yawning, inner free, closed | G1 |
| 1 | classic flush (moderate · flush · moderate) | edge in view | outer back, inner closed | groove | G2 |
| 2 | everyday curtain (moderate · mildly · moderate) | curtain together | outer back, curtain closed | groove | G2 |
| 8 | full and ruffled (full · mildly · thicker) | curtain together | outer back, curtain closed | groove | G2 |
| 10 | prominent curtain (moderate · strongly · thicker) | curtain together | outer back, curtain closed | groove | G2 |
| 5 | delicate curtain (moderate · strongly · thin) | inner in view, together | slightly apart, a line | pink | G3 |
| 6 | open visible (thin · mildly · moderate) | inner in view, together | slightly apart, a line | pink | G3 |
| 9 | minimal (thin · flush · thin) | inner in view, together | slightly apart, a line | pink | G3 |

Nine fit an existing sign; the gap was covered + thin (3, 7): yawning with a pink line at stage 3 — still 3 (the
vestibule is not open). **Decided with the user: three anchors stay** — a fourth would describe the form more finely,
not the stage, and each anchor costs three cells of example photos (BARS: too many anchors per level lower their use).
The texts (`src/lib/scale-anchors.ts`) define each anchor **by how the opening behaves**, with the typical forms as
recognition aid and a test: G1 *covering* — the outer labia must part before the inner show (soft closed · simple
tucked · puffy with peek); G2 *taut inner* — in view and firm, opened they stand as two ridges, the groove between
(classic flush · everyday curtain · full and ruffled · prominent curtain); G3 *slack inner* — in view and thin or soft,
opened they fall aside, pink between (delicate curtain · open visible · minimal). The anchor is chosen by two questions
in order (must the outer part first? → G1; else stand or fall aside? → G2 / G3). Reading rules: 4 begins with the
vestibule open (a pink line or a groove is still 3); asymmetry → the less opened side; hidden by hair, pose or hands →
only the visible, in doubt the lower stage; fits no anchor → "anchor?" in the photo's note (collected cases decide on
a fourth anchor). Shown in full in the anchor guide, briefly in the hover help and in the anchor columns' titles.

**Mechanism names (2026-12-23, with the user).** The names *covering · taut inner · slack inner* still lean on the
tissue, not on what decides — how the opening behaves. Each anchor therefore gets a short mechanism name beside its
old name (added, nothing removed): **G1 Shell** — the outer labia close over the inner and open like a shell, the outer
layer moves first (stage 3: yawning); **G2 Seam** — the inner labia lie in view and hold together like a seam, they
stand and stay closed (groove); **G3 Drape** — the inner labia lie in view and fall softly aside like fabric, they free
the inside early (pink). Each name points at its stage-3 sign, so the name already says how the stage is read. The
anchor guide opens with an "at a glance" table (anchor · name · mechanism · stage 3) and the quick test — do the outer
labia cover everything at rest? yes → Shell; otherwise, do the inner labia hold together when opened? yes → Seam · no
→ Drape — above the existing questions, forms, tests and rules. The user: this description "will help to stay
consistent". Rejected: verbs as names (exact but long), the stage-3 sign as name (Pink at stage 1 reads as a
contradiction; pink is seen by all at stage 4).

### Z — how far the pose is about the region (2026-12-23)

Working through the photos the user hesitated most on Z. The steps were right, the words of 4 were not: *laid open —
nothing hides it, the region is the centre* — "nothing hides it" is true from 3 on and separates nothing, and "the
centre" reads as the centre of the frame, which says nothing about a pose (the crop is the Details delta). The user's
correction to a first proposal (4 = the pose aimed at the region): already at **shown** showing the region is the
pose's purpose — that is what parts it from *incidental*; *presenting* goes beyond showing. Z therefore reads how far
the pose is about the region:

| Z | Name | What separates it |
|---|---|---|
| 2 | incidental | visible, but the pose is for something else (standing frontal, walking, sitting normally) |
| 3 | shown | the pose is there to show it, in a posture the body takes on its own (sitting with legs open, kneeling, standing legs apart, from behind between the thighs) |
| 4 | **presented** (laid open) | beyond showing — she offers it; the body is arranged for it (pelvis tilted to the camera, bottom pushed out, legs wide or pulled back, bent over and pushed towards the viewer) |
| 5 | maximal display | the offering pushed to the limit (legs over the head, both regions at once, as far as the body allows) |

Tests: 3 ↔ 4 — would she sit, kneel or lie like this without a camera? yes → 3, no → 4. 4 ↔ 5 — could it go further?
yes → 4, no → 5. The name *presented* is added beside *laid open* (nothing removed). It matches the old Display ladder
(D4 Showing ≈ Z3, D5 Presenting ≈ Z4); D6 *Revealing* is **not** taken for Z5 — it meant the labia opening, which VP
measures now; Z5 stays *maximal display*. Z still reads the picture, not her effort (M). Only words change: no
renumbering, every placed photo, item and judgment keeps its level (xpulse: Z2 2 · Z3 10 · Z4 14 · Z5 8 profiles) —
photos at Z3 whose pose is not there to show it may now read as 2, which the user checks by eye. Watch in fit 3: Z4–5
against M (her effort), since "the body arranged for it" is often effort as well.

### The card and the workbench (2026-12-23)

With more photos and categories the user works mostly in Compare *between categories* — and found it could only show.
Workbench patterns from the best tools were weighed (merge tools: the diff is the editor, "take left / right" per line;
Figma / Lightroom: direct manipulation of names and values; Label Studio: attributes per selected item; undo instead of
confirmations). The user keeps the layout — two large photos, the axis strip between — so the strip itself becomes the
editor: each side's level chosen in place, ← / → takes the other side's, names renamed in place, values typed; each
change saved at once and undoable. On the card the order follows the work: the axes are described first, then the
photo is sorted into a category — the category strip shows every category with its reference photo (the user does not
keep every name in mind), sorted by how well the photo's levels fit each category's range (0 when every axis lies
within it), so the description already points to the category. This is a sorting aid, not a valuation: the fit counts
steps, it weighs nothing.

Browsing (2026-12-24): the full-screen viewer goes through the row the photo was opened in (←/→; the strip as
filtered, a category's photos, the categories' reference photos …) and **Assess** jumps from the photo shown to the card
— looking through many photos first and picking the one to describe, as in a lightbox's survey → select. Only a way of
working; nothing is valued differently.

### VP / VA only where the region matters (2026-12-24)

The user hesitated most on photos where the region shows but plays no part (walking, the focus on something else):
tempted to grade the opening by what is visible, although for her in that moment it does not matter whether it is seen.
**Decided:** VP / VA are graded only where the region matters — the pose is there to show it (**Z ≥ 3**) or something
happens at it (**UP / UA > 0**). Seen only by the way (Z ≤ 2, nothing there) the opening stays **0**, however much shows;
that sight is already carried by **Z** (1 hinted, 2 incidental) and **E** (naked) — grading it again in VP / VA would
count one sight twice and measure what does not load her. Level 0 is therefore *not in view / not relevant* (names only
extended; no renumbering, no level changes — script `scale-calibration-v2-1-relevance-2026-12.ts`). On the card and in
the workbench strip a graded opening with Z ≤ 2 and no strain gets a hint (⚠), never a lock — the user decides.
A side effect the user named: the old *Delta* (both regions in view) needs no own sign any more — grading both VP and VA
says *both in view and both relevant*. Grading a region is itself the statement that it counts. Pure `openingRelevant` /
`openingByTheWay` in `src/lib/scale-strain.ts`. Watch in fit 3 that VP / VA at Z ≤ 2 stay empty.

### Wanted photos follow what occurs (2026-12-24)

Filling the gaps, the user found the core grid asking for combinations that never occur: Z decides how far an opening
can be graded at all (an extreme: Z1 hinted never meets VP 8). And after the relevance rule the old column *Z low (0–2)*
is empty by definition. **Decided:** the core columns are **Z3 · Z4 · Z5**, each asked only up to the stage it can reach
(`CORE_MAX`): Z3 — a posture the body takes on its own — up to VP 4 vestibule open / VA 3 free; from an open entrance /
ring on the body is arranged for it, so Z4 and Z5 take every stage. Cells: VP 4 + 8 + 8 = 20, VA 3 + 9 + 9 = 21 (before
34, many impossible); two photos each, one of little and one of much commitment, as before. Photos outside the core
(beyond their Z, or by the way at Z ≤ 2 without strain) are counted apart and can be listed. A design choice for the
sample, not a valuation: the fit still sees every photo as graded; if a photo truly shows Z3 with VP 5+, it counts
there — the grid only stops asking for it. In the experimental-design sense: a fractional design restricted to the
feasible region (constrained design space), instead of a full factorial with empty cells.

Compare with one photo (2026-12-24): since Compare is the workbench, it opens for a category with a single photo too —
the photo and its axes (`CalibrationAxisEdit`) side by side, name / value / *+ name it* / → Between. Only a way of working.

Moving a photo between categories asks first (2026-12-27): after misclicks moved assessed photos (one from "Public nudity -
empty streets" to "Anal Gape", found only by comparing with the backup — category changes are not logged), a click on
another tile no longer moves a photo that already has a category without a confirmation, and every category change is
undoable. Only a way of working; no data changes.

### The suggested value (2026-12-27)

The user found placing hard and asked for a value "from the other side". Two sides, both teal on the card, the user's
value stays the decision:

- **Model:** the saturating profile fit (as `scale-calibration-fit.ts --model saturation`, no pins, not saved) over the
  version's judgments and the placed categories' values, evaluated for the photo's levels at once. Shown as a band:
  value ± the model's RMS against the user's values (xpulse 2026-12-27: 22 data points, RMS 1.03). Each set level is
  listed with its value alone; a level alone below 0.05 is marked *still open* — on 2026-12-27 Z and M (always moving
  with VP so far, not yet separable: the fit-3 collinearity watch), R and F (too few photos).
- **Neighbours:** the three placed categories nearest by `categoryFit` (axes outside the category's range), with their
  values — the user's own judgments, independent of the model, and the only side that already "knows" Z and M.

Caveat (as with the round-1 recommendation): a suggestion shown before placing anchors the answer, and the model learns
from the placements, so it can echo itself. Mitigations: a band, not a point; open axes named; a switch to place blind;
fit 3 should compare placements made with and without it (not recorded yet — to add if the pull matters).

### Z becomes Address — the intention to show (2026-12-28)

The user, after weeks of placing: rating "what I see" on Z, VP, VA and M gave no feeling for what the axes do. The
data agree — the suggested value (2026-12-27) marks Z and M *still open*: they moved with VP on nearly every photo, so
the fit could not tell them apart. Part of that is the material (pose, effort and opening rise together — collinearity,
curable only by contrasts), but part was the definition: the 2026-12-23 cut described 3 – 5 by the pose ("pelvis tilted",
"legs over the head", "could it go further?"), and an extreme pose both is effort (M) and opens more (VP). Z overlapped
by definition, not only in the data. The title *Display of the private parts* steered the eye to "what is seen" as well.

**Decided with the user:** Z measures her **intention to show** — in film theory *address* / *to-be-looked-at-ness*
(Mulvey 1975): the picture addresses the viewer; in the grammar of images the "demand" vs "offer" image act (Kress &
van Leeuwen 1996). Only **her** signs count — the crop and the closeness of the lens stay with Details, otherwise a
close-up would raise Z on its own:

- **orientation** — the region turned to the camera;
- **arrangement** — her body arranged around it;
- **gaze** — she invites, or looks there with you;
- **hands** — pointing or framing, not only holding;
- **holding** — the pose held for the picture, not a caught moment.

| Z | Name | What separates it |
|---|---|---|
| 0 | covered or not relevant | still under clothing (lingerie included) — or not in the frame (the crop is no sign of hers) |
| 1 | hinted | bare, but hidden by her own pose — hand, hair, closed thighs, turned away, or out of sight by its angle (side, back) |
| 2 | visible | part of an (almost) natural pose — e.g. a nude full-body shot standing or walking frontal, even if only the mound or the closed slit shows; her address is elsewhere |
| 3 | shown | she lets them be seen on purpose — turned to the viewer, sharing her address with face or body |
| 4 | presented | the point of her pose — given to the viewer, and at least one further sign points there |
| 5 | **flaunted** | shown off without reserve — every sign points there, nothing competes, demonstrative and proud |

Tests: overall — would I set the same level if her anatomy opened less and the pose were less extreme? 2 ↔ 3 — is
the pose there for them to be seen? 3 ↔ 4 — are they *the* point, and does a further sign point there? 4 ↔ 5 — does
every sign point there, demonstratively? Sheer or pushed-aside clothing counts like bare skin (the partial covering is
E). How much shows at 2 is no matter for Z: VP / VA stay 0 there (not relevant), the photo's load is E and Z.

What changes against 2026-12-23: 5 is no longer "as far as the body allows" but "every sign points there" — a closed
anatomy in a calm pose can be Z5, an acrobatic pose without address stays lower. The user chose the title *Address*
over *Intent to show* / *Display intent* because "show" and "display" again pull towards "what is seen"; the help text
carries the meaning. *Exhibited* was not taken for 5 — *Exhibiting* is a live catalogue term.

Only words change: no renumbering, every placed photo, item and judgment keeps its level (xpulse 2026-12-28: Z1 2 ·
Z2 2 · Z3 10 · Z4 23 · Z5 12 profiles; 217 of 260 calibration photos have no Z set yet). To re-check by eye: the Z5
photos (old meaning "pushed to the limit" — some may read as 4 now). The coverage grid's Z columns still limit the
stages a Z level can reach (`CORE_MAX`, written for the pose-based cut) — to revisit, since an intention does not limit
the opening. Fit 3 shows whether Z separates from VP and M now.

### Sort by axis (2026-12-28)

**Why.** Placing photo by photo asked for every axis and a value at once — the user got no feeling for what an axis
does, and spent the time on category names and small deviations. Two findings from rating research shaped the
change: judging one trait across many objects instead of all traits of one object reduces the halo effect (the
overall impression colouring each axis — the practice of trait-by-trait essay scoring), and comparative judgement
(does it belong with these?) is steadier than an absolute one (is this a 4?) — the idea of Q-sort and card sorting.
Agreed with the user, step by step:

- **One axis at a time, buckets per level** — the user lays photos from the whole bucket into the level they belong
  to; the photos already in a bucket are the yardstick, and over time each bucket shows what its level looks like.
- **A target per level ("Soll", default 5, changeable per level)** — the aim is not to sort every photo but to fill
  every level with good examples, which also evens out the skew (xpulse 2026-12-28: Z4 18 photos, Z1 2) and yields
  the 30–70 contrast photos the fit needs; the rest of the library becomes the later test set.
- **Chosen photos first** — a photo is chosen once anything is set on it; for each further axis the chosen photos
  without a level come first, so the axes overlap instead of 5 axes × 5 photos × levels scattering over ~175 photos
  with one axis each. Photos landing in different groupings on different axes is wanted: that is what shows the axes
  apart.
- **Every axis set on purpose** — a value is comparable only when every axis of a chosen photo is decided. So "not
  set" and "0" now differ: a 0 the user sets is stored (before, a 0 was simply no row). The **Gaps** view lists what is
  missing.
- **Rules** — levels that follow from decisions already made are set by the rule, stored as `byRule`, framed dashed in
  light blue and marked *rule* (the user's condition: visibly different): Z ≤ 2 and no strain there → VP / VA 0 (not
  relevant, 2026-12-24); an opening at 0 → its strain 0; E 0 and Z 0 → O 0 (publicity only when something is exposed,
  2026-12-21). They count as set; the user can override any; when the condition goes, the rule value goes and the
  axis becomes a gap again.

The axes of a complete solo photo: E · Z · VP · UP · VA · UA · M · U · F · R · O and Details (I, S, G, X, W, A, D come in
later rounds). The fit is unchanged: a missing level counted 0 before and a stored 0 adds no parameter. The 44 photos
worked on before show their unset 0-axes as gaps until they are set or a rule fills them. Still to decide: the Wanted
photos grid (`CORE_MAX`, written for the pose-based Z) loses its role as the collecting order.

### The sort workspace (2026-12-31)

**Why.** In daily use the first sort view did not fit the task (the user: three areas are needed — the reserve to pick
from, the chosen photo large enough to judge, the level buckets to drag into). Critical findings: the chosen photo was
never shown large (only a ring on an 80 px square), square crops cut the region away, the reserve was a 192 px box for
270 photos, the buckets ran below the fold so a drag lost its target, and comparing with the photos of a level — the
point of buckets — was impossible at 64 px. Compared with photo culling (Photo Mechanic, Narrative Select,
FastRawViewer: one large photo, one key per decision, auto-advance), Lightroom Survey / Compare (candidate and
reference at the same size), classification tools for machine learning (Prodigy, Label Studio, CVAT: one item, the
options with their definitions always visible, no scrolling, undo), Q-sort tools (deck and columns with target counts
in one view) and the reference atlas of radiology (graded reference images beside the case — judged by comparison, not
from memory). Agreed with the user, one question at a time:

- **Three columns, full screen** — reserve left (uncropped), the photo large in the middle (zoom, its other axes
  below), the levels right (definition, count / target, examples), all without scrolling.
- **Compare by hover and while dragging** — ~0.3 s on a level, or a photo dragged over it, splits the middle: the
  photo against that level's photos at the same size; a click or Shift+number pins it, Esc unpins; 0–9 sets and the
  next photo comes.
- **Reserve: begun first, then by woman · set** — photos with other axes set come first (they complete a profile);
  sorted ones leave the reserve (switch *also sorted*).

Defaults set without a question (said in the report): the workspace replaces the old view; level examples are only the
user's own photos (rule ones counted); in a pinned comparison a photo can be dragged into another level or back to the
reserve (taking its level away); "Put it here" in the comparison for mouse and phone. Added the same day at the user's wish: a pin icon in each level's header; over a pinned level's photo the
wheel browses its photos (one step per notch) — the wheel over the level column stays the column's scroll.
Fix the same day (the user: a photo dragged onto a level did not seem to land): the large photo was not draggable as a
calibration photo (the browser dragged its URL, the level ignored it) — now it is (not while zoomed); in a full level the
new photo hid behind "+n" — photos put during the visit now show first; an unknown drop shows a warning.

**Z and acts at an opening (2026-12-31).** The user asked whether opening or inserting set Z to at least *presented*.
Decided: **no floor, a soft hint.** Z is address (her turning to the viewer, read from her signs), not engagement —
the engagement is M (commitment), VP / VA (how far open) and UP / UA (strain); a floor would count it twice and tie Z
to UP so that fit 3 could not part their weights (the double counting of the audit); the existing rules are logical
necessities, this would only be a tendency, and its exceptions (a self-absorbed masturbation, eyes closed, side on,
against the same act turned to the camera, "look") are what Z exists to tell apart. So `addressToCheck`
(`src/lib/scale-strain.ts`): Z ≤ 2 with UP / UA ≥ 2, VP ≥ 5 (entrance open) or VA ≥ 6 (ring open) → an amber hint on
the card, in Compare and in the sort workspace; nothing is set. The Z help gained the sentence. Fit 3 shows how tightly
Z and UP go together — if almost always, decide again with data. Code only
(`calibration-axis-sort.tsx` + `calibration-sort-reserve / -stage / -bucket / -thumb.tsx`, pure
`src/lib/scale-sort-reserve.ts`), no migration, no data change.

### Axes with a range (2027-01-01)

**The observation (the user).** Working on Z, the user saw that Address means something while the model is still
showing / presenting; with the passage from *flaunting* to *opening* it loses weight — once she actively opens, the
photo is clearly in the upper part of presenting anyway ("she DOES something"); in stimulate / use / insert, partner
and abuse it plays almost no part. The axes do not run orthogonal but nearly the same way, each presenting a different
stretch — and yet an address exists in every phase. How to treat axes that are valid only in a range or pass into
one another?

**Analysis.**
- The phases showing → flaunting → opening → stimulate / use / insert → partner → abuse are a cumulative sequence — a
  Guttman scale (Guttman 1944), as sexual experience scales found (Bentler 1968) and as sexual scripts describe
  (Gagnon & Simon 1973).
- Each axis measures one stretch of that direction well: in item response theory each item has an information
  function with a peak and a ceiling (Samejima 1969). Z peaks in showing; VP / VA above it, UP / UA higher, I, S,
  W, A at the top. Variables ordered along one direction, neighbours close, distant ones apart, are a **simplex**
  (Guttman 1954) — not orthogonal factors.
- What is needed is conceptual separation (each sign one home — reached with Address), not statistical independence
  (axes rise together because the material progresses). The harm comes only when correlated axes are **added**: the
  fit cannot part their weights (Z and M stayed *open*, moving with VP) and the top piles up (the audit's double
  counting). Additive = compensatory; sequences call for partly compensatory or staged models (Sympson 1978,
  Embretson 1984, Reckase 2009).
- Address does exist in every phase, but means something else there: in showing it *is* the act; later it only
  colours it — absorption vs theatricality (Fried 1980), the act turned to the camera (Williams 1989, *maximum
  visibility*). Differential item functioning, and not monotone: a woman absorbed in her partner may be Z 2 on a
  heavy photo.
- Options weighed: (A) a declared range per axis (valued only inside, "beyond its range" outside, the phase derived
  from the profile); (B) the axis everywhere with a weight per phase (varying coefficient, Hastie & Tibshirani 1993);
  (C) stage + segment refiners (the phase sets the segment, as TNM staging).

**Decided with the user:** (A) as the mechanism within (C) as the frame; (B) later only where judgments carry it.
- Every axis gets a declared range; one rule instead of scattered ones (VP / VA only from Z ≥ 3 or strain, O only
  when exposed — already ranges).
- **Z's range** — the transition into opening is not a line but a zone, and it is read from her act, not from how far
  her anatomy opens: a pose alone may open a lot (G3 Drape) and is still showing; hands that arrange, frame or rest
  are an Address sign. The zone begins with **strain 1** — the first visible tension by hands, fingers or an object
  (spreader) meant to open; Z still counts there (both count: overlapping waves, Siegler 1996). From **strain 2** at
  either opening (clearly taut, or something in her) Z is **beyond its range**.
- This keeps the 2026-12-31 decision (no floor): the "upper presenting" of an opening photo comes from the act, which
  VP / M / UP count — a high Z there would count it twice; so Z is switched off, not floored.
- Address in later phases stays describable (absorbed / played to the camera), without weight until paired
  judgments (the same act, addressed vs absorbed) show the user feels a difference — then (B) for that stretch.

**Data (xpulse, read only, 2027-01-01):** 53 photos with Z set by the user; 18 of them have strain ≥ 2 — all Z 4 (6)
or Z 5 (12): the saturation the user saw. They are the 12 Z 5 photos to re-check; the Z 5 bucket was filled by
opening photos and now needs flaunting examples from showing. 10 photos with Z lie in the transition (strain 1).

**Built (code only, no migration, no data change):** pure `beyondRange` / `valuedLevels` in `src/lib/scale-strain.ts`;
the fit script (`scripts/scale-calibration-fit.ts`), the suggestion fit (`getSuggestionFit`) and `suggest` count
only valued levels (for every profile — boundaries, items, placed photos); `missingAxes` does not ask for an axis beyond
its range; the card greys Z with the reason (`calibration-beyond-range-Z`, "the level set stays stored"), Compare /
the single-photo strip mark it ⊘; the sort workspace leaves such photos out of Z's reserve and buckets, says how many
("n photos beyond Z's range"), refuses a drop with the reason. `addressToCheck` keeps only VP ≥ 5 / VA ≥ 6 (an open
entrance by the pose with Z ≤ 2). UP / UA help 0 and 1 sharpened (see above). Stored Z values stay — the range is
reversible.

**Open (the user, not decided):** the transition opening ↔ insert — opening and one or two fingers often pass into
each other or happen at once; an insert may serve the opening (speculum); from some degree the load of the insert
weighs more, and at the top both reach the body's limits. Both already land in the same pair VP (what is seen) / UP
(the load, from outside or inside), so it is a way *within* one pair, not a change of axes; whether the purpose
(opening to show vs using / stimulating) matters for the load is to be looked at on real photos the user collects.

## Sources

- Guttman, L. (1944). A basis for scaling qualitative data. *American Sociological Review* 9 — cumulative scales (axes with a range, 2027-01-01)
- Guttman, L. (1954). A new approach to factor analysis: the radex. In Lazarsfeld (ed.), *Mathematical Thinking in the Social Sciences* — the simplex (axes with a range)
- Bentler, P. M. (1968). Heterosexual behavior assessment I / II. *Behaviour Research and Therapy* 6 — Guttman-type scales of sexual experience (axes with a range)
- Gagnon, J. & Simon, W. (1973). *Sexual Conduct* — sexual scripts (axes with a range)
- Samejima, F. (1969). Estimation of latent ability using a response pattern of graded scores. *Psychometrika Monograph* 17 — item information, ceilings (axes with a range)
- Sympson (1978), Embretson (1984), Reckase, M. (2009). *Multidimensional Item Response Theory* — compensatory vs partly compensatory models (axes with a range)
- Hastie, T. & Tibshirani, R. (1993). Varying-coefficient models. *JRSS B* 55 — a weight per phase (axes with a range, option B)
- Fried, M. (1980). *Absorption and Theatricality* — address in later phases (axes with a range)
- Williams, L. (1989). *Hard Core* — "maximum visibility" (axes with a range)
- Siegler, R. (1996). *Emerging Minds* — overlapping waves, transitions as zones (axes with a range)
- Mulvey, L. (1975). Visual Pleasure and Narrative Cinema. *Screen* 16(3) — "to-be-looked-at-ness", the image addressing the viewer (Z Address, 2026-12-28)
- Kress, G. & van Leeuwen, T. (1996). *Reading Images: The Grammar of Visual Design* — "demand" vs "offer" image acts (Z Address, 2026-12-28)
- de Graaf et al. (2009), Sexual Trajectories during Adolescence, Arch Sex Behav — https://link.springer.com/doi/10.1007/s10508-007-9281-1
- Shtarkshall et al. (2009), Sexual milestones and coitus initiation — https://cris.huji.ac.il/en/publications/sexual-milestones-and-factors-associated-with-coitus-initiation-a/
- Guttman scale of premarital behaviour (CR .971) — https://jpsikologi.esaunggul.ac.id/index.php/JPSI/article/viewFile/80/59
- Bump et al. (1996), The standardization of terminology of female pelvic organ prolapse (POP-Q), Am J Obstet Gynecol 175:10–17
- Lloyd et al. (2005), Female genital appearance: "normality" unfolds, BJOG 112:643–646
- Kreklau et al. (2018), Measurements of a "normal vulva" in women aged 15–84, BJOG 125:1656–1661
- "Common informal combinations of labia appearance" (informal overview, no clinical status; variables and ten combinations, based on Lloyd 2005 and Kreklau 2018) — supplied by the user 2026-12-23
- Motakef et al. (2015), Vaginal labiaplasty: current practices and a simplified classification system for labial protrusion, Plast Reconstr Surg 135:774–788
- Messick (1995), Validity of psychological assessment, Am Psychol 50:741–749 (construct-irrelevant variance)
- Ekman, Friesen & Hager (2002), Facial Action Coding System — intensity relative to the neutral face
- Smith & Kendall (1963), Retranslation of expectations (behaviourally anchored rating scales), J Appl Psychol 47:149–155
- Thurstone (1927), A Law of Comparative Judgment — https://brocku.ca/MeadProject/Thurstone/Thurstone_1927f.html
- Salomon et al. (2012), Common values in assessing health outcomes (GBD 2010) — https://www.jefftk.com/gbdweights2010.pdf
- Salomon et al. (2015), Disability weights for GBD 2013 — https://pubmed.ncbi.nlm.nih.gov/26475018/
- Magnitude estimation of crime and punishment severity — https://link.springer.com/article/10.3758/BF03330256 · Sellin-Wolfgang index, critique — https://www.ojp.gov/ncjrs/virtual-library/abstracts/some-cautionary-notes-use-sellin-wolfgang-index-crime-seriousness
- Serlin et al. (1995) and later pain cutpoints — https://apm.amegroups.org/article/view/7959/8893 · https://pmc.ncbi.nlm.nih.gov/articles/PMC2635012
- VAS ↔ standard gamble — https://ideas.repec.org/a/wly/hlthec/v15y2006i5p527-533.html · https://ideas.repec.org/a/wly/hlthec/v16y2007i7p755-758.html
- King, Murray, Salomon, Tandon (2004), anchoring vignettes — https://gking.harvard.edu/publication/comparing-incomparable-survey-responses-new-tools-for-anchoring-vignettes/ · https://pmc.ncbi.nlm.nih.gov/articles/PMC324453
- Haidt, Rozin, McCauley, Imada (1997), Body, psyche and culture — https://foodethics.univie.ac.at/fileadmin/user_upload/p_foodethik/Haidt__J.1997._Body__psyche__and_culture._The_relationship_between_disgust_and_morality..pdf
- Tybur, Lieberman, Griskevicius (2009), Three Domain Disgust Scale — https://pubmed.ncbi.nlm.nih.gov/19586243/
- Fredrickson & Roberts (1997); Fredrickson et al. (1998) — https://pmc.ncbi.nlm.nih.gov/articles/PMC6099106 · https://pmc.ncbi.nlm.nih.gov/articles/PMC8373606
- Hartling & Luchetta (1999), Humiliation Inventory — https://link.springer.com/article/10.1023/a:1022622422521
- Richters et al. (2008), BDSM in Australia — https://pubmed.ncbi.nlm.nih.gov/18331257/
- Herbenick et al. (2017), Sexual diversity in the United States — https://www.ncbi.nlm.nih.gov/pmc/articles/PMC5519052/
- Herbenick et al. (2025), rough sex behaviours — https://www.ncbi.nlm.nih.gov/pmc/articles/PMC12675731/
- Bridges et al. (2010), aggression in best-selling pornography — https://pubmed.ncbi.nlm.nih.gov/20980228/
- Fritz et al. (2020), aggression in mainstream pornography — https://link.springer.com/article/10.1007/s10508-020-01773-0
- Klaassen & Peter (2015), gender (in)equality in internet pornography — https://pubmed.ncbi.nlm.nih.gov/25420868/
- Bivona & Critelli (2009), women's rape fantasies — https://pubmed.ncbi.nlm.nih.gov/19085605/
- Performer boundary lists and consent work — https://jezebel.com/after-abuse-allegations-in-porn-kink-com-introduces-co-1835210624

Many figures come from abstracts and summaries; full texts were partly not accessible. Herbenick 2017: spanking, tying
and role play are minimums without a confirmed split by sex.
