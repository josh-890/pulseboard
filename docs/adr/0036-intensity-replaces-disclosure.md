# ADR-0036: Intensity replaces Disclosure — scenarios × acts, extras, per person per session

- **Status:** Accepted
- **Date:** 2026-10-21
- **Supersedes:** ADR-0035 (its context — why Skills goes, how other tools handle it — still holds)

## Context

ADR-0035 replaced "Skills" with *Disclosure*: per situation a ladder of levels, the score a level's share of
its ladder, the setting recorded but not yet weighed. Only the catalog shipped (slice 1); no entry was ever made.

Thinking it through, the user changed the meaning. What they record is a **mental intensity level**: how intense
it is for a person to do a given act in a given scenario. That is a value *they assign*, not a position on a
ladder — and circumstances (public, first time) raise it by known amounts. "Disclosure" also already means
*progressive disclosure* in our UX docs.

## Decision

1. **Words.** *Intensity* is the topic and the person tab. Columns are **scenarios** (Solo · G-G · G-B · Group ·
   Special, ordered — Glamour was merged into Solo on 2026-10-23, see the amendment below). A cell is an **act** with an **intensity level**. A surcharge is an **extra**.
   Rejected: "activity" (the `Activity` feed), "modifier" (date modifiers), "mod" (body mods), "special" (a
   scenario), "factor" (it adds, not multiplies), "situation", "step".
2. **Catalog.** Each scenario has its **own list of acts**, each with its own level — no shared rows across
   columns. Levels and points in **0.5 steps**. Edited in Settings, per tenant, as a matrix: rows are values,
   the first column the **scale** — what each value means, in the user's words — and every act sits on the row
   of its level.
3. **Extras** are global and carry **fixed points** from the catalog — only additions; changing a catalog value
   re-rates every session. Extras may sit in an **extra group**, of which at most one applies (Location:
   Private +0 · Secluded outdoors +0.5 · Semi-public +1 · Public +2). "First time" is an extra ticked by hand,
   not computed.
4. **Cap and Max.** An act's value never exceeds **9.5**. One special extra, **Max** (renamable, never deleted),
   sets the value to **10** whatever the sum. Set for a person in a session (not just one act), it makes that
   session 10 even before any act is ticked (2026-10-21).
5. **Assignment at the session**, per on-camera person (on the `SessionContribution`, by foreign key — merge
   moves it, delete removes it): extras set once for the person in that session; acts ticked by checkbox; each
   act **inherits** those extras and may **add** one (a grouped one replaces the inherited choice in its group)
   or **drop** one. The scenario suggested from the cast is offered first; the others stay reachable.
6. **Values are computed, never stored**: act value = Max ? 10 : min(9.5, level + Σ points); session intensity =
   the person's highest act there; **peak intensity** = their highest overall and per scenario. Peak replaces
   CP/WCP; `Person.pgrade` stays. ADR-0035's scenario weights and settings-as-entries go.
7. **Real skills become person tags** (unchanged from ADR-0035).
8. **Person tab (grilled 2026-10-21).** Top: peak overall and per scenario. Then the catalog as a matrix — acts
   on the row of their level, reached ones filled with the first date and the number of sessions. Then the
   course, session by session, first times starred. Undated sessions come last, marked; an act reached only in
   undated sessions has "date unknown"; partial dates show their precision. The person header's CP/WCP row
   becomes **Intensity**: peak, bar, and a dot for the mean session intensity (as WCP's dot was).
9. **Photos as evidence (slice 3b).** A photo is linked to a **ticked act of one person in a session**
   (`ContributionAct`) — the person is exact and there is no evidence without a tick. It behaves like a tag: a
   lightbox pill, "assign to act…" for a gallery selection, a picker from the panel, and an `act:` filter in the
   shared query. Acts do not become tags: a second, person-less store of the same fact would drift from the
   ticks. Purpose: evidence on the act, gallery filtering, a showcase per act on the person page.

## Consequences

- The disclosure tables are converted in place (situations → scenarios, levels → acts with proposed levels,
  settings → the Location group) and dropped; "First time" and Max are seeded.
- Ticking happens on sessions (slice 2), the person tab and peak follow (slice 3), photos as evidence (3b:
  `ContributionActMedia`, cascading with the tick and the photo; a photo split to another session drops its
  links; a session merge carries them to the act that stays), filters (4: `intensity>=N` and
  `intensity:scenario>=N` in the shared query, computed in SQL by the same rules as `src/lib/intensity.ts`; an
  Intensity facet on /people (peak), /sessions and /sets), and retiring Skills (5, 2026-10-22: pulse's
  person skills became "Person traits" tags — acting, stunts, fitness; xpulse's Solo skills were not mapped to
  acts and nothing there was carried over; then the Skill tables, enums, tab, catalog page, session section,
  `/api/skill-events` and the skill-level settings were removed). `Person.pgrade` stays.

## Amendment 2026-10-23 — Glamour merged into Solo

Splitting "classic modelling, no action of one's own" (Glamour) from "action of one's own" (Solo) made no sense in
practice: both are one person alone, and the line between them is the act, not the constellation. Migration
`20261023090000_merge_glamour_into_solo` moves Glamour's acts to Solo with their ids (ticks, photo evidence and extras
stay); an act whose name Solo already has, ignoring case, joins that act. A person alone is now suggested Solo only.


## Amendment 2026-10-23 — catalog edits that reach the rest of the system (K0)

The catalog will be reworked over many iterations (plan: catalog as a board — K0 integrity, K1 drag, K2 side-peek,
K3 bulk, K4 overview; then merge/replace/archive; then impact preview and a change log with undo). First the two
places where an edit silently broke something: moving an extra into a group is refused while sessions hold it beside
another extra of that group (both would count), and renaming an act or a scenario rewrites the saved filters and
Smart Collections that name it (`act:`, `intensity:Scenario…`) in the same transaction.

## Amendment 2026-10-23 — the catalog is a board (K1)

The matrix is a Kanban board with sub-grouping (as in Linear or GitHub Projects): scenarios are columns, intensity
levels are horizontal lanes across all of them, acts are cards. A card dragged into any cell takes that scenario and
level at once; within a cell the order is manual (`IntensityAct.sortOrder`, migration
`20261023120000_intensity_act_sort_order`, started by name). Cross-cell drags light the target and draw a line
instead of moving cards live, so nothing shifts under the pointer; every move toasts Undo. The session's act list
follows the same order.

## Amendment 2026-10-23 — the act's panel (K2)

A click on a card opens the act's panel beside the board (a side-peek as in Linear or Notion; on narrow screens a
sheet): name, description, level as a number, scenario, where it is ticked (`Name (ICG-ID)`, session) and delete
(only while unticked). The card itself stays slim — title and tick count; double-click or F2 renames in place.
`?act=` in the address (History API, no server round trip) makes it linkable; ↑/↓ walk the cards, Esc and Back close.

## Amendment 2026-10-23 — the roadmap stops at K2

The catalog is set up once and then stays stable, so the planned bulk selection (K3), overview helpers (K4),
merge/replace/archive tools and the impact preview with change log are dropped as more than the use warrants. K0–K2
cover the setup. An act that is ticked and must go or join another is handled on request by a migration (backup, dry
run with rollback on every tenant, then all tenants), as Glamour → Solo was.

## Amendment 2026-10-23 — Max is set per tenant; values carry a heat colour

A fixed 10 did not hold. Max is now a tenant Setting (`intensity-max`, a whole number 3–20, default 10); the cap stays
half a step below it, and the Max extra sets Max. Lowering is refused while acts sit above the new cap or values
above it are described — they are named; the Max row's scale text moves with Max. Values are computed on read, so a
new Max re-rates everything at once and no act's level changes; the SQL filters take Max from the resolved predicate.
Every intensity value is shown in a continuous heat colour from 0 to Max (green → yellow → orange → red → violet, the
PGRADE ramp) — the catalog's scale, session values, peaks, the person's matrix and course, the header bar (a segment
per whole value).

## Amendment 2026-10-23 — boundaries between the levels

The lines between levels are real moral/mental boundaries a person crosses or gives up. A boundary is its own object
(`IntensityBoundary`: the value crossed, a title, a description), on the seam just below that value — one per seam,
from 0.5 up to Max. In the catalog it shows as a dashed line across the board with a marker in the Intensity column
(description on hover); the marker opens a band there to name and describe it, a "Boundaries" switch opens all,
"+ Boundary" on a seam adds one, delete has Undo. Lowering Max is refused while boundaries lie above it. For now the
catalog only; whether a person's crossed boundaries show elsewhere is decided once they are set.
Levels and boundaries are edited in the same side panel as acts (one place to edit; `?level=` / `?boundary=` in the
address, ↑/↓ walk the scale with boundaries in turn); the Intensity column is for reading — ▸ unfolds a description
there — with a double-click to rename in place.

## Amendment 2026-10-23 — extras may take points off

An extra's points may be negative (half steps, −20 to +20): a circumstance that makes an act easier. An act's value
stays between 0 and the cap (Max still sets Max); the SQL filters floor at 0 the same way. Extras are listed by
points, then name, so a group reads as its natural rise.

## Amendment 2026-10-23 — extras for some scenarios only

An extra counts in every scenario unless turned off there — for a group as a whole (a group is one dimension, e.g.
a partner), or for an extra without a group on its own; an extra in a group follows its group, Max always counts.
Stored as exclusions (`IntensityExtraGroupScenarioOff`, `IntensityExtraScenarioOff`), so a new scenario is counted
in. On a session the extra stays set for the person but does not count for acts in an excluded scenario — in the
app, on the person and in the SQL filters alike; the value's explanation names it ("— not in Solo").

## Amendment 2026-10-24 — intensity on sets

The session stays the one source (the photos are made there; the model's strain is rated there). A set is a release
of it and shows its sessions' intensity: a sidebar box, the same panel beside the set's photos (saving on the
session), a heat pill on the set card, and the /sets filter. For a session split into several sets (16 of 1106 in
xpulse) a set can leave a ticked act out (`SetActExclusion`, per person and act), hinted at when the act's evidence
photos all lie in another set. A person's peak stays the sessions' — what they did, not what a release shows.

## Amendment 2026-10-24 — presets and review

On xpulse about 1,200 on-camera contributions waited to be rated, and sessions of one kind (e.g. artistic nudes) repeat
nearly the same acts. Compared with order sets in clinical software, Lightroom/Photo Mechanic presets, pre-labels in
labelling tools, the review inbox of budgeting apps and the Stash tagger, the pattern is the same: **apply a bundle,
fix the deltas, confirm, go on** — and whatever was filled in for you stays visibly unchecked until you sign off.

1. A **preset** (`IntensityPreset`) bundles acts of any scenario and session extras. Applied to the selected models
   it ticks the acts each lacks — ordinary ticks that count at once, marked with the preset (`ContributionAct.presetId`)
   — and lays its extras over theirs (a grouped one replaces their choice). Nothing is taken away. It is a **copy**:
   editing or deleting a preset changes no session (deleted, its ticks only forget it).
2. **Review per model**: `SessionContribution.intensityReviewedAt`. A person is *unrated*, *to review* or *done*;
   applying a preset or copying (Same as…) clears it, hand edits don't. Confirming with no acts means "nothing to rate".
3. **One scenario per preset** (2026-10-25, the user: a partner preset makes no sense for someone alone): its acts
   are that scenario's and its extras those counting there. The panel offers the presets of the cast's suggested
   scenario as pills 1–9, under a scenario switch that starts on the suggestion and changes it in one click, since the suggestion can be wrong. A preset shows the value it gives (`presetValue`: highest act with its extras).
4. A value is the **highest** act, so the check that matters after a preset is "anything above it?": the panel lists
   the acts above the preset's highest first while someone is to review.
5. **The rating queue and the status filter** (2026-10-25): `rated:unrated|review|done` in the query language and a
   *Rated* facet on /sessions and /sets (leads only; a set's sessions together; `ratedSql` mirrors `sessionReview`).
   **Rate these** walks the list as filtered — the same parameters, parsed once in `list-filters.ts` — session by
   session (`/sessions/[id]?rate=sessions?…`), only those still to rate, ordered by the primary set's **Channel**
   (not the Label: a label is an umbrella over channels of different styles), then date. The session on screen
   stays in the queue once confirmed, so Prev/Next keep their place; **Confirm all & next** confirms every model.
6. **Like last time and the channel's usual preset** (2026-10-27): *Like last time…* copies a model's own latest
   confirmed session up to this date — same channel first, else any; undated sessions never count (`pickLastTime`).
   The menu names it (date, channel, value) before copying; it adds acts with their departures (no notes, no photos),
   lays its extras over as a preset does, and puts the model to review — Undo as for a preset (`PresetUndo` with
   `presetId` null). *Usual for {channel}* is the preset whose ticks the most confirmed models of the channel carry
   (`usualPreset`; the session itself not counted), the first pill — never applied by itself. Same channel as the
   queue: the primary set's. No schema change.
7. **Bulk from /sessions and /sets** (2026-10-27): *Intensity preset…* in the selection bar applies a preset to
   the models of the selected sessions (from sets: their sessions) — only those **not confirmed** (a bulk action must
   not undo checked work) and whose **cast fits** the preset's scenario (`suggestScenarioIds`; no suggestion fits
   any). The dialog previews the reach and what it leaves alone; Apply re-plans and refuses when the reach changed,
   then applies in pieces of 50 models (`applyIntensityPreset`), each landing to review; Undo in the same pieces.
   The presets-and-queue plan is complete.

## Amendment 2026-11-28 — how an act's level is derived (rating rules)

The levels are data, not code, but the xpulse catalog (2026-11-27/28) follows rules that keep the columns convergent.
They are written down here so later acts are placed the same way; nothing in the app enforces them.

1. **An act is a class of equal hurdle.** Two things on the same level with the same hurdle are one act; the detail
   (finger or toy, which object, how many partners) goes in Composer tags (path *Acts*). A very common term may stay an
   act of its own beside its class (Fisting beside Extreme Insertion, Bukkake beside Gangbang, Rough Sex).
2. **Solo is the baseline.** A partner column derives from the Solo value of the same act:
   value = max(floor of the boundary the act crosses, Solo value + surcharge). Surcharges: G-G +0.5 for touch and
   interaction (shown without touch = the Solo value), G-B +1, Group +1.5. Below sexuality Group = G-B.
3. **Boundaries are floors** for acts that have that feature, not "everything above is crossed". Above a boundary a
   real extra hurdle still adds 0.5. Boundary 5 is the first *sexual* interaction (stimulating, inserting, oral) — a
   partner touching the genitals only to show them is below it and counts +1 on the Solo value (G-G: Unfolding by
   the partner 4, Opening by the partner 5).
4. **Anal = vaginal + 1.5** along each ladder (Showing, Flaunting, Insertion, Masturbation, Opening, Stretching Open,
   Extreme Insertion), capped by the boundary it meets (Gaping 7 → Anal Gaping 7.5).
5. **From Solo level 6 the surcharge falls away.** An act that is possible alone and sits at 6 or above in Solo
   (Extreme Insertion, Fisting, the anal ones, Anal Stretching Open, Gaping) has the Solo value in every partner
   column: the stretch is the hurdle, not who brings it about. Acts that need a partner (sex acts) have no Solo value
   and are not affected.
6. **Naming in partner columns:** a plain name means the other person does it (the column says a partner is there);
   *Self …* marks the exception where she does it herself while someone is present (G-G below 5). Same act, same
   name in every column — no scenario prefix, no "Assisted".
6b. **Giving and receiving (2026-11-28):** where both sides of an act are rated (G-G, and Rimming in G-B / Group)
   and their hurdles differ, the act is a pair `… (giving)` / `… (receiving)`, each with its own level: oral acts are
   higher for the giver (Cunnilingus giving 5.5 over receiving 5; Rimming giving 6 at the disgust boundary over
   receiving 5.5), extreme acts higher for the receiver (Fisting receiving 6, giving 5.5); a hand on another's
   genitals is boundary 5 for the giver, anal +0.5. Where both sides weigh the same (Stimulation, Opening,
   Unfolding …) it stays one act, ticked for both. Acts whose name fixes the direction (Blowjob, Anal Sex …) carry
   no marker.
7. **The ladders kept apart:** seeing → showing → opening is one axis (Visible, Showing, Flaunting, Unfolding 3,
   Opening 4, Stretching Open 5, Gaping 7 as the result); something inside without visible lust (Insertion 3) is
   below showing lust (Masturbation 3.5).

## Amendment 2026-11-28 — no confirming: a tick is the rating

The review state of 2026-10-24 (`SessionContribution.intensityReviewedAt`, *to review* / *confirmed*, the review
bar, ⏎ to confirm, "Confirm all & next") is retired. Intensity works like tagging: it is never finished, every tick
is the rating, later passes extend, refine or narrow it, and mistakes are corrected where they are.

- **Rated** is derived: a lead has an act, or the Max extra (extras alone are surcharges and do not rate). A session
  or set is rated once one of its leads is (`ratedSql`, `intensityReview`, `sessionReview`). `rated:unrated` /
  `rated:rated`; the retired `rated:review` and `rated:done` read as `rated`.
- **The rating queue** walks a list's unrated sessions; *Next session* (⏎ in the panel) goes on.
- **Presets, bulk presets, "Same as…" and "Like last time" only add** what a person lacks, so nothing needs guarding
  any more: bulk reaches rated models too, "like last time" copies from the latest earlier session with acts, the
  channel's usual preset counts every model. Ticks from a preset keep their ◇ (provenance).
- The column stays unread until it is dropped by a migration once this is live on both tenants.

## Amendment 2026-11-28 — rating where the act is seen

Rating used to start in the Intensity panel: tick an act, then find photos to link (`A` in a session's viewer only
linked photos to acts already ticked). Now a photo in hand rates directly — the viewer of a **set** or a **session**,
and a grid selection:

- **Picking an act ticks it and links the photo(s)** in one step (`applyActToPhotos`): for each photo's session and
  each chosen person, their lead contribution (first role) gets the act if missing and the photo as evidence; no
  lead there → skipped. Undo takes back only what the step added. Unlinking leaves the tick.
- **Who:** the leads on the photo (`imageShownIds`); one alone is chosen, several can be; someone appearing is shown
  without intensity. An act is recorded for the person it is about.
- **Which column:** the one the photo suggests from who is on it (not the session's cast) — `suggestScenarioIds`
  over their sexes; the others as tabs; the search spans all.
- **Modes:** `A` picker (stays open, ← → page), `⇧A` arms an act and `P` / `⇧P` paint it over a series (one thing
  armed — tag or act), an Intensity section in the info panel, "Act…" for a grid selection. An act's own extras are
  hidden until refined (⇧⏎ / Extras ▸) for one person.
- The session panel stays tick-only. `SessionContribution.intensityReviewedAt` is dropped
  (`20261128120000_drop_intensity_reviewed`).

## Amendment 2026-11-29 — actlets

Some acts cover several things (Flaunting Pussy: a very wide spread, or a close-up), and some acts have a hurdle of
their own on top of the act (Vaginal Sex in an unusual position). Extras do not fit: they are global, for every act of
the scenarios they count in, and inherited per session. Modelled on qualifiers that are allowed per base element and
never stand alone (MeSH allowable qualifiers, ICD-11 extension codes, ISU features, the diving DD components, a POS
variation vs modifier):

1. **An actlet belongs to one act** (`IntensityActlet`, cascade with its act): a name, a description and **points**
   in 0.5 steps — 0 is a pure refinement, negative ones too, like extras. It is chosen only on its act; act + actlet
   counts as an act of its own. Word: *actlet* (rejected: "variant" — sounds exclusive; "detail" — the Composer's
   shot tier).
2. **Where it is recorded:** a tick under the act's tick (`ContributionActActlet`, also without a photo) and a mark
   per evidence photo (`ContributionActMediaActlet`, a foreign key onto `ContributionActMedia`). Marking a photo ticks
   the actlet (and the act) where missing. The base is implied — never ticked in addition.
3. **Combinable;** an optional **actlet group** of the act (`IntensityActletGroup`) allows one of it per photo.
4. **Value:** the occurrences of a ticked act are each evidence photo (level + Σ its actlets' points), each actlet
   ticked without a photo (level + its points), and with neither the level alone; the act's value is the highest
   occurrence, then extras, the cap and Max as before. A photo's value counts only its own actlets.
5. **One fact, one store.** Ticks and marks hang on the act's tick and evidence with cascade: unlinking a photo,
   unticking an act, merging or deleting an actlet leaves nothing behind. An actlet **implies tags**
   (`IntensityActletTag`, references only): a marked photo is found by them and their ancestors when querying — they
   are never written to the photo (two stores would drift, as §9 says of acts as tags). A photo already carrying all
   of an actlet's tags only *suggests* it.
6. **Display:** the person's ladder shows a card per combination present (Flaunting Pussy · Close-up + Wide spread)
   with exactly its photos.
7. **Rating rule §1 revised:** a detail that specifies the hurdle (or carries points) is an actlet; a detail that
   describes the photo (framing, pose, object) stays a Composer tag.
8. An existing act can be **made an actlet** of another act, losslessly (ticks, evidence and extras move; the old
   act goes).

## Amendment 2026-11-29 — giving and receiving as sides

The pairs of rule 6b (`X (giving)` / `X (receiving)`, two acts held together by their names) become **one act with
sides**: an actlet group marked **side** (`IntensityActletGroup.isSide`) holding the actlets *receiving* (±0 — the act's
level is the receiving one, as "receiving unless set" always was) and *giving* (the difference, negative too: Fisting
giving −0.5). The levels of rule 6b are unchanged; only the shape is.

- **Why actlets:** a person may give on one photo and receive on another in the same session, so the side needs a tick
  per person, a mark per photo and points — what actlets already are. A field on the tick would rebuild them.
- **In the viewer** a side group is not shown as chips: each chosen person keeps her side (giving · receiving · both,
  kept while paging, ⇄ swaps), and picking the act ticks it for everyone with her side actlet marked on the photo; a
  one-sided person's other side comes off. A side group allows both on one photo ("both"); other groups stay one per
  photo.
- **Folding a pair** (the act's panel, "Fold pair into sides…"): `X (receiving)` is renamed `X` (saved filters follow),
  gets the side group, its ticks and photos are marked receiving; `X (giving)` moves in as the giving actlet
  (ticks, photos, notes, extras, exclusions) and goes. Every value stays. Pairs not yet folded keep working as before.


## Amendment 2026-11-29 — the Intensity Atlas (checking the ratings)

A level is never typed: it follows from the act chosen (+ actlets, extras). So the commonest inconsistency is a photo
under the wrong act, and the check is the one label QA uses — one class in a grid, same next to same, the outlier
stands out and is fixed on the spot.

- **`/atlas` → Intensity**: every act with evidence photos, per scenario, by rising level — **Rising / Falling** switches it there and on the act page, remembered (photos · people · thumbs).
  **`/atlas/intensity/[actId]`**: every evidence photo of the act across people and sets, **banded by combination**
  (the act alone, then act · actlet(s) at their lifted level — the same key as the person's ladder), switchable to
  **by person**. Generated, never curated, like the locus Atlas (ADR-0014).
- **Correcting there**: the viewer rates as in a set (A, P — the intensity of every session shown is loaded);
  selected photos take another act (**Act…**, the same picker) or come **off the act** — exactly those evidence links,
  the ticks stay, the photo's marks for the act go with it and come back with Undo.
- **Anchors** (rater calibration against drift): up to three photos per band are its reference — the act with exactly
  these marks. Kept as `ContributionActMedia.isAnchor`, on the evidence link itself: the band follows from the link's
  marks, and when the link goes the anchor goes (no second store to clean up). Merges and "Make actlet of…" carry it.
- **Level wall** (`/atlas/intensity/levels`, 2026-11-29): the check of the catalog's calibration rather than of the
  photos — a row per half step, a column per scenario, every band rated at its level with its anchors (else the
  latest photos, marked as samples); combinations show their step ("+0.5 Arched"), pointing lights up an act's
  family. Moving an entry edits the act's level or an actlet's points in place — the same catalog edit, so every
  rating follows on read; no drag, as a dropped entry would not say which of the two to change.
- **Compare stage** (`/atlas/intensity/compare`, 2026-11-29): the wall is an overview; a step is judged with the
  photos large, side by side — Lightroom's Compare/Survey, a grading atlas's standard photographs. Two to four bands
  as columns (by level), each paging its photos with anchors first; one can be pinned as the reference while the
  others page; zoom can be linked; ★ and the level/points edit work in place. Chosen by preset (the act's steps, the
  same level across scenarios, the neighbours) or a tray. A blind mode (order without seeing levels, then reveal)
  is the next step, once the stage is in use.
  The Atlas shows a band's anchors as a strip above it.
- Not kept: no "checked on" state — the Atlas is a view.
- Still to come: anchors as a preview in the viewer's act picker, and a level wall (the act ↔ level relation across
  acts, built on the anchors).

## Amendment 2026-11-30 — dimensions instead of copies (grilled, 30 questions)
Building the Level wall showed act names mixing status, exposure, pose, action, partner and theme, so one photo fitted
two acts (Spread Legs 1.5 / Showing Pussy 2), and dimensions resolved by **copying** acts (about 20 "same as Solo X" in
G-G, 11 anal twins, about 12 Group "+0.5" copies) whose rule-derived levels were kept by hand and drifted.
1. **Construct:** a level is the highest inner boundary she crosses, proven by visible signs per step — never by
   "how far". Several things on one photo: the highest counts (unchanged).
2. **The presentation ladder measures her participation:** Visible 1 (lets it happen) → Showing 2 (the region is
   the target, she orients to it) → **Exhibiting** 2.5 (was Flaunting: delight in being seen — behaviour and expression)
   → Unfolding 3 (her hands arrange the anatomy). No pose wording in these definitions.
3. **Actlets carry what the act does not:** a **Pose** group (Open / Wide / Extreme — a pose weighs differently clothed
   or nude, so points per act; Spread Legs becomes Visible · Open), a **Framing** group (Close-up / Macro), and
   **Anal** (the same act + a shame/taboo surcharge: +1.5 showing/self, +1 partner sex, +0.5 from 6 — only when the
   anus is the target, not merely in frame). Genuinely anal acts (Rimming, Ass to Mouth, Prolapse) stay acts.
4. **Aliases through the tag vocabulary:** an actlet implies a degree tag (extreme pose); named fixed poses (splits,
   pretzel …) are its child tags, each under exactly one degree, synonyms are tag aliases. The act picker finds the
   actlet by them ("spagat" → Showing · Extreme, via splits); a photo tagged with a child suggests it. Intensity is
   rated first (careers), tagging comes later (filtering) — so the coupling runs Intensity → tags.
5. **A column is the interaction, per act** — not the cast: Solo is what she does or shows herself, also with others
   present; G-G with a woman, G-B with a man, Group only what needs several at once. Men are not recorded: once a G-B
   or Group act is ticked in a session, the picker offers those columns first there. **Special becomes "Control &
   Dignity"**, an axis ticked in addition.
6. **Sign** (new): something visible on a photo of one person, with fixed points, that lifts every act of hers on that
   photo — Visibly Aroused (physiology only; acted lust stays in the acts), the Bondage group, With several at once.
   It needs an act on the photo to count and always sits on a photo (`ContributionMediaSign`; one of a group per person
   and photo). An actlet belongs to one act, an extra to the session, a sign to the photo.
7. **Extras are circumstances only:** relation to the partner (Life partner −0.5 · Anonymous +0.5 · Family +1 ·
   Sibling/Twin +1.5), Man present (+1, in Solo and G-G), Several partners in turn, Location, First time. **Standing
   extras** sit on the person (`PersonIntensityExtra`) and are inherited on read by every session, switched off per
   session (`ContributionStandingExtraOff`) — the cultural taboo of her environment (+1). Bonus and Shaved go.
8. **Retiring an extra into a sign** (`IntensityExtra.placeAsSignId`): it keeps counting where set but is no longer
   offered; placing the sign on a photo of the session takes it off there. *Atlas → Signs to place* lists what is left.
9. **Merge into…** moves an act's ticks, photos, anchors, notes, extras and presets into another and removes it.
Slices: R1 these tools (2026-11-30), R2 the catalogue migration with a dry-run report, R3 the descriptions (user
approval), R4 calibration on the Level wall.

## Amendment 2026-12-01 — grilling round 2 (27 questions), R2b
After R2 (applied 2026-11-30; 144 → 71 acts), each ladder of acts was checked against one rule.

1. **Rule A.** A step-up of the same action is an **actlet** unless it crosses a boundary. A different action is an
   **act**, even without a boundary of its own (Blowjob and Sex both at 5.5). A boundary marks an entry, not
   dominance: mechanical acts and actlets may rise above a plain act of the next band.
2. **Columns.** Solo = done on herself. **Partner** = needs another person; G-G and G-B are merged, and Woman / Man
   becomes a **partner group** chosen per photo (Man +0.5 below 5, ±0 from 5, Rimming +1). Group = needs several at
   once. Control & Dignity = ticked in addition. Self → by another stays a column because it crosses boundary 5;
   Woman → Man does not.
3. **Boundaries renamed.**
   - **3.5 Sexual Display**: she shows sexuality. Insertion is mechanical; Stimulation (was Masturbation) is shown
     lust, real or acted, and needs her hand at the genitals.
   - **5 Interpersonal Sexual**: sexual stimulation by or of another; mechanical or display hand acts by a partner sit
     below.
   - **6 Body Protection**: the disgust reflex and the stretch limit. Sex without a condom is the normal case, so Sex
     moves to 5.5 and the condom is an actlet −0.5.
4. **New actlet groups.**
   - Means (3+ fingers, Large toy, Everyday object, Absurd object) on Insertion and Stimulation.
   - Climax (Orgasm / Squirting) on Stimulation.
   - Sensual on the non-display acts.
   - Finish (Face / Mouth) + Swallowed on the new act **Cumshot** (was Facial and Swallowing).
   - Openings (Same opening / Airtight) on Double Penetration.
   - Wrecked on Gaping; + Toy (double) on Sex; Squirting on Forced Orgasm.
   - Pose actlets renamed Spread · Wide spread · Extreme spread.
5. **Renames.** Body as Playground → Experimenting (consensual; degradation is additionally Control & Dignity).
   Petting → Light Petting (non-genital). Degradation as Theme → Degradation (the level is the same whether or not it
   is the scene's theme). New partner acts: Insertion (4) and Pissing (6, with sides).
6. **Every direction.** The partner hand acts and Stimulation get sides (receiving / giving).

Migration: `scripts/intensity-dimensions-r2b.ts` (dry run by default; `scripts/lib/intensity-migration.ts`); 71 → 51
acts. Only Sex ticks change value (−0.5). Themes of whole sessions or sets are a separate topic.

## Amendment 2026-12-02 — rating from the photo (grilling round 3)

**Target.** Not complete annotation. Two ways in, both kept: (1) the **peak** — per person the photo with her
highest act, found in the set's gallery and rated right (it is the number used); (2) **spontaneous marking** in the
viewer — "it is obvious what happens here", marked now.

**Decisions (slice U1 + U4 built; U2 set panel + gallery and U3 men in the cast follow).**
- A photo is read as **who → what → which direction**. ① The **participants** (women chosen, men counted) decide the
  column (1 Solo · 2 Partner · 3+ Group first, Partner below) and Woman/Man — the column tabs and the Woman | Man
  switch go. ② The act, by ladder. ③ Its **card** whenever it has a direction or refinements: the direction as a
  sentence between two (no hidden default; one side per woman with three or more), each actlet group a fixed line
  with an explicit "—", loose actlets, Control & Dignity (added for the receiving one), the signs per woman, the sum
  with the peak preview — ⏎ sets it all in one transaction (`setPhotoActState`). Research: nested classifications
  (Labelbox, Label Studio), CVAT's attribute mode, synoptic reporting (fixed lines with "—" are missed less).
- **A side no woman takes with a man** (2026-12-03): an actlet of a side group can be marked `notWithMan` (giving
  Cunnilingus — she cannot give it to a man; Blowjob is its own act). With a man as her partner (one woman, men in)
  the picker leaves her only the other side and sets it without asking. Catalog data, not a rule on an act's name.
- **Quick picks = final states** set on photos of the session (as the tile hover reads), stable order, 1–9.
- **Retired:** arming an act and painting with P (every photo needed checking anyway), presets in the catalog and
  in bulk, the rating queue (*Rate these*). Presets, *Same as* and *Like last time* leave the session panel with its
  rebuild (U2); the preset tables are dropped after that.
- **U2 built (2026-12-03):** the panel beside the gallery is photo first — on top each person's peak (value, act,
  the photo it is on, "no photo"), Men on camera, the session's extras folded; below, the viewer's picker for the
  photos selected in the gallery, or the chosen person's acts with their photos. While it is open a click opens the
  viewer with A docked — first built Lightroom style (click selects), changed 2026-12-03 because the same click
  doing two things by panel state confused (the "active vs selected" pitfall); selecting is the checkbox, Ctrl or ⇧. Peak finding: a crown on each person's peak tile, sort *Level*, a person
  focus (others dimmed), All · Rated · Unrated. The act's photo picker (`ActEvidencePicker`) and the tick list of
  every act are gone — one picker everywhere.
- **"In set" derived from the photos (2026-12-03):** an act counts in a set when linked to one of its photos, or to
  no photo at all (then everywhere, flagged "no photo"). The manual *in set / not in set* switch is retired; the
  `SetActExclusion` rows were reported (none on either tenant) and dropped with the preset tables (U2c, 2026-12-03,
  migration `20261203090000_intensity_drop_presets_and_set_exclusions`; the catalog file has no Presets sheet any
  more, an old one is ignored).
- **U3 (2026-12-03), revised:** Men on camera stays in the panel (and *+ Man* in the picker) — the men matter only
  for rating, the cast/credits list people. The info panel's intensity section shows only: each woman's peak with
  ★ this photo, her extras, her acts at their real value; changing is the picker's (one place to edit).
- **Next round (decided 2026-12-03): Relation from the people, not session extras.** Between women the relation
  comes from the Connections (a role → Sibling/Twin, Family, Life partner mapping on the relationship role) and counts
  **only for acts they do together** (both linked to the same partner act on the same photo). Men get a note and a
  relation each (M1 · "the blond one" · Life partner / Anonymous …), the picker records which man per photo act.
  The *Relation* extras retire with a work list.
- **Relation round built (2026-12-03):** `SessionMan` (note + relation per man), `ContributionActMedia.men` (which men,
  empty = all — every rating before), `RelationshipRole.intensityExtraId` (Twin, Sibling → Sibling / Twin; Parent,
  Child, Relative → Family; Spouse, Partner → Life partner; Ex-partner, Friend, work roles → none; the time of the
  relation is ignored). One relation per occurrence — the most points of the men in it and the women doing the same
  act on the same photo; the same math in TS and SQL. Relation extras leave the session extras picker; the script
  `intensity-relation-extras.ts` moves them to the men or drops them where the Connections say it, the rest is a
  work list and keeps counting until done.

## Amendment 2026-12-04 — presentation: Exposure, Details, Region (grilling round 4)
The Pose actlets (Spread · Wide spread · Extreme spread) tried to quantify *exposure* through posture: an extreme
spread turned away exposes nothing, a push-out view from behind exposes everything without spread legs. Framing
(Close-up · Macro) sat on two acts only, though how close the camera is matters for every genital act — extreme
exposure at the edge of a scenic shot crosses far fewer boundaries than a close-up from a few cm. And pose points
shrank by hand as the act rose (Visible .5/1/1.5, Showing 0/0/.5): compensation for measuring the means, not the
outcome. Compared: TNM / Gleason (components carried, the grade derived), BBFC / IARC (strongest issue +
descriptors), Kids-in-Mind / SafeSearch (separate axes), NudeNet / Rekognition (exposure per region), Danbooru
(coarse rating, everything descriptive as tags), film shot sizes, risk matrices, BARS.

1. **The act stays the whole judgment of her stance** (Visible / Showing / Exhibiting are ratable as such). Rejected:
   splitting Display into Exposure × Engagement with the step derived (FACS-like) — the same information within the
   plausible band, at the cost of every tick. **Exhibiting** = visible *engagement* in being seen (not only joy).
2. **Every ladder has a subject** — a region (Display), the opening (Hand, Body limit), the action or its result
   (Stimulation, Partner sex, Disgust, Finish: Exposure means *explicitness*, cf. implied / simulated / explicit);
   none on Nudity, Closeness, Several at once, Control & Dignity.
3. **Presentation, marked per act on the photo:** **Exposure** — how exposed the subject is, 4 grades Restrained ·
   **Clear** (±0, unmarked) · Emphasised · Maximal (rare extremes), anchored per ladder and per Display step, never in
   anatomy words (the Hand ladder) nor posture words; **Details** — the subject's size relative to the frame, 7 sizes
   XXS … XXL judged against the user's icons (film-like anchors as orientation only), unmarked "—" counts as M.
4. **One Exposure × Details matrix per ladder**, the cell added to the act's value on that photo; each starts as the
   Display matrix × a weight (Hand, Body limit ×1; the action ladders ×0.5) and is calibrated on the Level wall. No
   cap per ladder (the matrices are the control; the global Max stays). Display start values (rows Restrained → Maximal,
   columns XXS → XXL): −1 −.5 −.5 −.5 0 0 0 · −.5 −.5 0 0 .5 .5 1 · −.5 0 .5 .5 1 1 1.5 · −.5 0 .5 1 1.5 1.5 2.
5. **Region** on Display, Hand and Body limit, replacing the Anal actlet there — **checkboxes, the highest counts**
   (revised the same day: *Both* was a combination, not a region): Breasts −1 (Display only — she presents them; areola
   and nipple are Details and Exposure of the breasts, not regions) · Pussy ±0 (ticked by default) · Anus at the act's
   old Anal points · Delta (pussy–perineum–anus as one view; ticks Pussy and Anus; Anus's points, a surcharge left to
   the Level wall). `IntensityActletGroup.isRegion` (migration `20261204120000_actlet_group_region`): several per
   photo, of them the highest counts — `markedPoints` in TS, max in SQL. Filtering needs no tags: `actlet:Anus`
   finds Delta photos too. The region says *which* boundary, Exposure *how much*. Crotch Shot (clothed) has Exposure and Details with its own anchors, no Region.
6. **Posture goes to the Composer** (tags on the photo); the Pose and Framing actlet groups are retired.
7. **Migration** (`scripts/intensity-presentation.ts`, dry run rolls back): Close-up → XL, Macro → XXL; Pose →
   provisional Exposure, **value-neutral** (the grade whose M cell in the act's matrix is nearest the old pose points —
   Showing / Exhibiting: Spread, Wide → Clear, Extreme → Emphasised; Visible: Emphasised, Maximal, Maximal; decided
   after the xpulse dry run showed 34 values moving on a guess), flagged unchecked for an Atlas work list, plus the
   Composer tag *spread-legs* on the photo for the person (the Pose actlets carried no tags); Anal → Region Anus;
   every value change reported. The real changes come when the photos are looked at.
Schema: `IntensityLadder.presentation / presentationMatrix / exposureAnchors`, `IntensityAct.exposureAnchors`,
`ContributionActMedia.exposure / details / exposureChecked` (migration `20261204090000_intensity_presentation`). The
same math in TS (`presentationPoints`, lib/intensity-presentation.ts) and SQL (`presentationSql` in tag-predicates).

## Amendment 2026-12-05 — Playing and the plain means (grilling round 5)

A gap check of the acts by *what she touches* × *why* found three gaps the user confirmed: playful touch at the
genitals (Solo), the same with a partner, and the plain means on Insertion / Stimulation (toy at the mouth and a toy
inside but playful are not gaps).

- **Playing** is its own act (Rule A: touching the genitals enters boundary 3, Active Self-Manipulation) on the Hand
  ladder, so Region and the Hand Exposure × Details table come with it. Solo **3** (with Unfolding), Partner **4**
  (with Light Petting and Unfolding; sides ±0, Woman ±0 / Man +0.5; hand or toy only — the mouth is Cunnilingus).
  Means: Finger(s) ±0 · Toy ±0 · Everyday object +0.5 · Absurd object +0.5. Search words in its description: toying,
  teasing, touching herself, playing with herself, toy against.
- **Insertion rises** — Solo 3 → **3.5** (with Stimulation; boundary = entry, not dominance), Partner 4 → **4.5**
  (with Opening): something going in goes further than playing at it. Every Insertion tick gains 0.5.
- **The plain means**: Insertion and Stimulation (Solo + Partner) gain **1–2 fingers ±0** and **Toy ±0** in the Means
  group beside the step-ups (3+ fingers, Large toy, Everyday object, Absurd object); one per photo, "—" stays allowed.
  Means actlets imply Composer tags — 1–2 / 3+ fingers → fingering, Toy → sex-toy, objects on Insertion →
  object-insertion — so rating also tags.
- Applied by `scripts/intensity-playing.ts` (dry run → report, `--apply`); the Region step of the presentation
  migration is shared as `ensureRegionGroup`.
- **Pulling and pain (5b)** — pulling at her labia without opening them is stronger Playing, not a new action:
  the actlet **Playing · Pulling** (Solo +1 → 4, Partner +0.5 → 4.5, under 5). Pain follows the act / sign line:
  what she *wears* (clamps, pegs, weights) is a state on top of her act — the sign group **Pain**, Clamps +1 ·
  Heavy clamps +1.5, like Bondage (an act at 8 would let the maximum swallow the act she does with it, and put every
  clamp photo next to Gangbang); what she *inflicts* on herself with visible effect (spanking, cane, wax) is an action —
  the Solo act **Self-Inflicted Pain** at **8**, the entry of the Pain boundary, on a new ladder *Pain*. Applied by
  `scripts/intensity-pain.ts` (new things only, no value changes).
- **Double (5c)** — in pussy and anus at the same time is more than either: two ticked regions only say which
  boundary (and that both are in view — Delta ticks both), so the Region is not reread as a sum. A loose actlet
  **Double +1** on Insertion and Stimulation (Solo + Partner), on top of the Region's highest (Solo Insertion · Anus ·
  Double = 6, next to Fisting); implies `double-penetration`. Means stays one per photo (the main means).
  `scripts/intensity-double.ts`, no value changes.
- **Seductive (5d)** — *Sensual* (+0.5 on the nudity acts and Crotch Shot) never was a mood: it is her visible erotic
  engagement without the genitals, the nudity ladder's counterpart of Exhibiting. Sensual and naughty are two colours
  of it the user would not tell apart consistently, so one actlet, renamed **Seductive**, its description carrying
  sensual, naughty, inviting, flirty — the picker now searches actlet descriptions too. Rule: a mood counts only as her
  visible engagement; moods of the picture (weird, romantic, dark, artsy) are Mood tags. `scripts/intensity-seductive.ts`
  (rename + saved filters `actlet:Sensual` rewritten; no value changes).
- **Copy to column (5e)** — states like Prolapse and Gaping happen with a partner too, but the picker shows only the
  column of who takes part. Instead of scripted copies the catalogue gains *Copy to column…*: the act's structure
  (level, description, ladder, Exposure words, actlets with points and tags), never its ticks; into Partner the side
  and Woman / Man groups at ±0. The user makes Partner Prolapse / Gaping by hand (same level — from 6 the solo value
  stays; giving lower).


## Amendment 2026-12-06 — spheres, roles and the rating card (grilling round 6)

**Problem.** Rating should be accurate, repeatable and fast. In practice the user wavered between several acts for one
photo: an actlet is a quick click, but changing the act changes the base and costs time. In the copy of xpulse
(2026-12-05: 189 ticks, 374 evidence photos), 40 photos carried two acts of the same ladder for one person. Since only
the highest counts, those are hesitations, not facts: Showing + Visible 9, Insertion + Stimulation 7,
Nude Posing + Visible 7, Implied Nude + Nude Posing 4, Exhibiting + Unfolding 3, Opening + Showing 3. The acts bundled
what is certain to see (what physically happens) with interpretation (how she is about it), and the interpretation
decided the base.

**The base rule.** *What is certain is the base; interpretation is a quick modifier.* Separate bases are right only
where the difference is certain to see; where it flows, it is a step or a modifier.

1. **Sphere (per photo) and Genre (per set).** The top-level division of a photo is its **sphere**, the holistic
   impression the user forms first: **Display** (she shows herself) · **Use** (her body is an object or tool, by herself
   or willingly) · **Sexual** (lust or sexual interaction is the theme) · **Abuse** (done to her). **Genre** is the same
   idea for a whole set (level A, the set as a sequence). It is not built yet and takes over the parked "themes of
   sessions or sets". Placement rules: the sphere follows *her role* in the picture; crossing a natural body limit is a
   change of class, not more of the same; when the crossing itself is the theme (pissing, ATM, prolapse), the photo
   leaves Display and Sexual. Abuse is a **frame**: its own treatment acts are ticked in addition, the base stays in
   Use or Sexual, and the highest value counts.
2. **One common scale.** The value is the burden on the model in every sphere. Boundaries are named per sphere but sit
   on the same scale (same value = comparable burden). Boundaries are no longer floors: every value is a step plus
   modifiers. Interpersonal genital stimulation is its own step value, no longer "3.5 + 1, floored at 5".
3. **Strands and steps.**
   - **Display** is one strand with nine steps. Up to D5 it is judged by *how* she enables the view; from D6 by
     *what and how deep* one sees, hands or not:
     - D1 Dressed 0 · D2 Partial 0.5 (topless or implied nude) · D3 Nude 1 · D4 Showing 2 · D5 Presenting 2.5
       (exposing poses: a held pose or hands improve the view without touching the region) · D6 Revealing 3
       (anything she does directly at the region) · D7 Open 4 · D8 Wide open 5 · D9 Gaping 6.
     - The width of the spread is Exposure, not a step.
     - Exhibiting is absorbed into Presenting.
   - **Use:**
     - **Openings:** Penetrating 3.5 · Stretch limit 6 · Beyond limit 8.5.
     - **On the body:** Playing 3 · Pulling 4 · Deforming 5 · Load limit 6, with fine regions: nipples −1 · outer
       labia −0.5 · inner labia ±0 · clitoris +0.5 · anus +1.5.
     - **Body function** (where the fluid goes): Letting go 5.5 · On her body 6 · On her face 6.5 · In her mouth 7 ·
       Swallowed 7.5; from the anus +1.5, fecal +0.5.
   - **Sexual:**
     - **Stimulation** (Closeness absorbed at the bottom): Touching 1 · Kissing · Petting 3 · Pleasuring 3.5.
     - **Oral:** one base, 5. The target follows from who receives; Blowjob, Cunnilingus, Rimming and Deepthroat are
       names of combinations.
     - **Penetration:** 5.5.
     - **Finish** (place): On the body 5.5 · On the face 6 · In the mouth 6.5 · Swallowed 7 · Inside her 7. Urine sits
       0.5 higher than cum at every place.
   - **Abuse:**
     - Physical: Rough 8 · Marks 8.5 (also self-inflicted).
     - Control: Forced reaction 8, plus Bondage signs. Max stays a session extra, never on a photo.
     - Psychological: Humiliation 9, + dehumanising +0.5.
4. **One pass = one act; acts are transactions with roles.** The people chosen first are exactly those in this act,
   active at the same time; independent acts are separate passes. Each base has a **role schema** (giver / receiver,
   with sex and count). It decides what is offered (anything that cannot go with the people chosen is hidden), the
   direction (asked only where it is ambiguous) and whose value is whose.
5. **The step table.** Each step has **Self · receives · gives · + Man** values. They are prefilled from the old rules
   and editable on the Level wall; an empty cell means the role does not exist. Rules that live outside the table:
   - Giving ≠ receiving in Use (the receiver carries the load). Load modifiers (Means, objects, Exposure × Details)
     count only for the receiver.
   - Region per role: receives full, gives half, both editable.
   - "Several" counts the people in the counter role, staggered: 2 → +1 · 3–4 → +1.5 · 5+ → +2.
6. **Multi-penetration.** Every opening carries what fills it:
   - Base 5.5; anus filled by anything +1.5.
   - A further lower opening filled by an object, by load class: light +0.5 (1–2 fingers, normal toy, plug) ·
     heavy +1 (3+ fingers, large toy) · extreme +2 (huge toy, fist).
   - Further people count via "several". A deep mouth inside it +0.5.
   - Same opening by two men (DVP / DAP) → sphere Use; the second man counts the stretch (+2) and the person (+1).
   - Results: spitroast 6.5 · DP 8 · airtight 8.5 · DVP 8.5 · DAP 9.5.
   - "Double" as a modifier is gone.
7. **Signs, extras, person traits.**
   - Signs: Visibly Aroused and Real Arousal merge into **Signs of Arousal** (physiology; lust as an impression is the
     switch to Sexual). Pain signs gain Weights / Heavy weights.
   - Extras: Man present is removed (someone is always on set; an observer who makes it worse is "Semi-Public /
     observed"). Several partners in turn becomes part of "who". Exclusions per column become per sphere.
   - Standing extras become **Intensity traits of the person**: edited in Edit person next to nationality and
     ethnicity, with a reason, shown in the person header.
   - Exposure × Details matrices per strand: full for Display (from D1) and the Use strands, half for Sexual, none for
     Abuse.
8. **The rating card** (the main UX element; prototype "Rating Card Prototype").
   - **Layout.** Docked left as today; the photo info stays optional on the right.
   - **Who comes first.**
     - Only women marked on the photo are offered; a missing person means the photo's marking is wrong and is fixed
       there.
     - Men are the session's M1, M2 …
     - Selection is a single scrolling line, with the chosen ones on the left.
   - **The rest of the card.**
     - With nobody chosen, only the quick picks show.
     - Then: sphere tabs → base → **Steps | Presets** tabs. Presets are the familiar names fitting the people, sphere
       and base.
     - A search line works across everything, showing incompatible results greyed with the reason.
     - Steps rise top to bottom (switchable). Below them come the modifiers, the direction per woman, the abuse frame
       and the signs.
   - **Quick picks.** One row each with who, act, details and value. They sit under ①, can be folded and open at every
     new rating. Their places are stable.
   - **Suggestion.** The previous photo's state is shown dashed; ⏎ takes it.
   - **Feedback.**
     - Value per woman with a compact derivation; the full one on hover.
     - The anchors of the chosen step appear as a popover over the value.
   - **Actions.**
     - "Set" (next photo in set order) and "Set & stay" (another act on the photo), with Undo.
     - The acts on the photo can be tapped to edit or delete.
   - **Input and labels.**
     - Mouse and stylus; keys are an extra. Long press shows the hover text, and targets grow on coarse pointers.
     - Labels are English and plain; every control has a hover with context.

9. **From the migration report** (xpulse copy, 2026-12-05):
   - **Stimulation gets a Region on Pleasuring:** Pussy ±0 · Anus +1.5 (giver +0.5) · Nipples −0.5 (giver ±0).
   - **Blowjob vs facefuck** is the use factor. Blowjob and Deepthroat are Sexual (she gives).
     **Facefuck** = Use · Openings · Penetrating · Mouth + **Throat** +2 (he leads deep and sets the pace) = 7, with a
     preset. Overdone with visible effects it takes the Abuse frame: heavy saliva, gagging, tears → Rough 8;
     vomiting → Marks 8.5.
     *Amended 2026-12-13:* depth and lead are two extras at the mouth. **Depth · mouth** normal 0 · deep (into the
     throat) +1, whoever leads; **Lead · mouth** (with a penis) she leads 0 · **he leads +1**. Facefuck is the lead
     (he penetrates her mouth and sets the pace), not the depth: O1 receives 5.5 + man 0.3 + he leads 1 = 6.8; with
     the throat 7.8. O1 receives became 5.5 (being entered by another person crosses the step to the counterpart, as
     St4 does) and O1 self 4 (inside is half a step above Pleasuring alone, 3.7).
   - **Experimenting is an attitude**, not an act: a modifier +1 on Openings and On the body (curious, playful trying
     out, up to "does it still fit?"; several things at once may be part of it), plus a preset.
   - Migration by rule:
     - 26 used acts map 1:1. Value changes only where decided (Pissing −0.5, Ass to Mouth −0.5, Experimenting 5 → 4.5,
       Unfolding with Anus +1.5).
     - 30 same-strand doubles are merged to the higher step.
     - 17 two-woman partner acts become one act with both.
     - For the user to look at: the 8 Exhibiting photos (now Presenting) and 7 Insertion + Stimulation photos.

Next: the build in slices. The catalogue, ladders, scenarios and the current picker stay in place until the migration.

**S1 built (2026-12-07):** the catalogue and PhotoAct tables (migration `20261207090000_intensity_spheres`, seeded
with the values above — 11 strands, 36 steps, 23 modifiers with 53 options, 6 fillings, 34 presets), the catalogue
reader and the photo-act service with its role-schema checks. Nothing reads them in the app yet (S2 values, S3 card).

**S2a built (2026-12-07):** the value of a photo act in TypeScript (`src/lib/photo-act-value.ts`) and the session /
set / person aggregation (`photo-act-value-service.ts`); tested against every value decided in this round. The SQL
mirror for the filters (S2b) comes with the views.

**S3 built (2026-12-07):** the rating card in the viewer's rate panel, switched on per browser beside the current
picker ("New card"), saving photo acts; the anchor popover waits for anchors on the new model (S5).

**S6 script (2026-12-07):** `scripts/intensity-spheres-migrate.ts` turns each evidence photo of a ticked act into a photo
act by the round-6 mapping (old act + actlets → strand · step · modifiers · role · fillings), merges the same woman,
photo and strand to the higher step and the same partner act of two women on one photo into one act with both; sessions
that already have photo acts are skipped and listed. The old rows stay until S8. On the xpulse copy (backup
2026-12-05): 382 occurrences → 336 photo acts; 65 of 92 women × sessions unchanged, the shifts are the decided ones
(Pissing 6 → 5.5, ATM 8 → 7.5, Experimenting as a modifier) plus the presentation and signs the comparison left out.

**S5a built (2026-12-07):** the views read a value cache (`PhotoActParticipant.value`) written by the one TS value on
every change that moves it — chosen over an SQL mirror so the rules live once; a Setting `intensity-model` switches the
views per tenant (acts until the migration, then spheres; switching writes every value). Filters, set cards, rated and
the person peak follow; the person Intensity tab and the session / set panels are a redesign still to grill (S5b).

**S5b, panel built (2026-12-07; grilled: panel first, one act per photo for several, acts grouped when nothing is
selected):** the gallery panel and the sidebar summaries read the photo acts in the spheres model; the person
Intensity tab follows after its own grilling.

**S5b, person tab built (2026-12-07; grilled: the tab answers "how far, in which sphere"; profile = strand × steps;
course and ladder kept, translated; the catalogue matrix gives way):** the spheres model is now what every view reads,
except the gallery tiles' crown and focus.


**S5b, tiles (2026-12-07):** the tile pill, crown, focus, Rated / Unrated, the Level sort, the viewer's act pill and the
info panel read the photo acts too — S5 is complete.

**S4 grilled (2026-12-07) — the catalogue editor:**
- Fully structural: strands (sphere, kind, role limits), steps, modifiers with all their flags, options, fillings,
  boundaries, presets and the matrix are edited in the app; every change recomputes the value cache.
- Deleting something in use asks where its acts go ("Move to…", same strand or modifier; an option may go to none);
  a strand in use cannot be deleted.
- Layout: spheres and strands on the left (then fillings, boundaries, extras, signs, relations, Max), the chosen strand
  on the right with Steps · Modifiers · Presets · Matrix · Roles.
- Saving is inline; a toast names the impact (how many acts changed value) with Undo.
- A preset is recorded in the real rating card with sample people; its limits (when the name is offered) are a row of
  their own with a fit grid women × men. Presets keep names; a rename rewrites them.
- In the spheres model the old board is folded away as legacy until S8.
- Export / import covers the spheres catalogue by names (adds and updates, never deletes, preview first).

**S4a / S4b built (2026-12-07):** the editor with strands, steps, roles, fillings and boundaries (S4a), then modifiers
and options (S4b). Preset payloads name modifiers and options; since names such as Region repeat across strands, a
rename rewrites only the strand's own presets.

**S4c built (2026-12-07):** presets are recorded in the rating card's own zones with sample people; a recorded preset
names a modifier only where it departs from its defaults, and every seeded preset records back to the same card
state. The matrix and the Exposure texts are edited per strand.

**S4d built (2026-12-07):** the spheres catalogue moves as JSON by names (not Excel: it is nested — strands with steps,
modifiers with options, presets); ranges by step code, "only with" by [modifier, option]. The import is previewed,
fingerprinted, never deletes, and keeps the steps and modifiers the file does not name after the file's own. S4 is
complete.

**S7 built (2026-12-07):** intensity traits are edited under Edit person (Origin) with their reason, shown as a pill
next to the flag in the header (the reason on hover) and listed read-only on the Intensity tab; the per-session off
switch stays.

**Preset fix (2026-12-07):** applying a preset cleared a "several" modifier's default for each option it named, so
Region Pussy + Anus came back as Anus alone; a named modifier is now cleared once. A recorded preset also keeps
Exposure × Details, the abuse frame (by strand name and step code) and each woman's own options and place; a preset
without them (the seeded ones) leaves the card's own as they are.

**Tenths (2026-12-07, user: the many details are pressed into 0–10):** the scale stays 0–10 — ×10 would only rename
it, and a 0–100 judgement would be false precision, since a rating never types a number. Instead the catalogue's
values (steps, options, fillings, matrix, extras, signs, relations) go in 0.1 steps, a photo act's value is rounded
to one decimal and shows it where it has one. Open, to watch with more ratings: whether values crowd under the
cap (then the way modifiers add up needs a look, not the resolution). The old act levels keep their half steps.

**Objects and the anus (2026-12-07, user: geometry, form and texture of toys and objects carry much of the
insertion's burden).** Grilled against a load-index table the user found (diameter, form, texture, 0–10 each).
- **The object replaces the size options.** The Means options of Openings and Stimulation (Toy / Large toy /
  Everyday / Absurd object, fingers) and the Penetration fillings (Toy / Large / Huge / Fist) become one **object
  catalogue**. Its entries are researched, grouped for the picker, and include fingers and fist as Body entries. The
  steps (Stretch limit, Beyond limit) stay her relative limit; the object is absolute.
- **Load index BI = D + 0.2·(F−1) + 0.1·(T−1)**, at most 10. The source's weighted mean (0.5D + 0.3F + 0.2T) was
  rejected: it rates a 7.5 cm smooth toy "medium".
  - D comes from the diameter at the thickest point, against a cm table **per opening**: vaginal, anal (D 10 from
    about 6 cm) and mouth.
  - Form and texture have five grades each (counted as 1/3/5/7/9); ten grades would be false precision on a photo.
- **BI → points by a class table**: up to 4 → 0 · Medium +0.5 · High +1 · Very high +1.5 · Extreme +2. All of it is
  one editable scale (Setting `intensity-object-scale`); saving it writes every value again.
- **Weird** is a second, mental axis on the object (normal · strange +0.5 · absurd +1 · ridiculing +1.5), apart from
  the BI. Humiliation as the purpose of the act stays the Abuse frame.
- **The anus, graded:** the flat +1.5 (in 8 places, and fixed in code for a penetration) mixed taboo with stretch and
  ignored size. Now:
  - the stretch comes from the object through the anal D table;
  - the Anus options are graded per strand by what happens: Showing +0.5 · On the body +0.5 · Stimulation +1 ·
    Openings +1, the others as they were;
  - a penetration's anus points are catalogue data (`IntensityStrand.anusPoints`, 1.5).
- **Rejected after discussion: habituation.** The idea was that the taboo fades once she has crossed it, by the order
  of her sessions or a "First time" marker. Dropped as too much machinery for its gain. The database never holds all
  of a model's sessions, so "first" would be guessed.
- **Anal focus** takes its place. It is a toggle (+0.5) in each strand with Region Anus, offered only with Anus, and
  in a penetration only while the anus is filled (`IntensityModifier.requiresOpening`). It marks an act that centres
  on her anus.
- Deferred:
  - a man's size through the same D table;
  - a per-act weird override;
  - reference photos of an object.

The data step is `scripts/intensity-objects.ts`. Its dry run rolls back and lists every value that moves.

## Amendment 2026-12-09/10 — scene calibration

A research pass mapped about 190 scenes of nude photography and the adult industry into the spheres catalogue and
compared each with a target level read from the scale's meanings. An optimiser then tuned the catalogue in tenths
against those targets, checked against blind best guesses and a logic check: a scene that contains another must not
be lower. Decisions:

- **Boundaries name a strain, not an act.** A boundary describes what is crossed or given up, never an act. "B7 names
  anal sex" is no target; slaps and breath play cross Pain (8), not Integrity (8.5). Integrity stays at 8.5.
- **The 0.5 grid is lifted.** Scale levels and boundaries take tenths; the grid was only set by eye. One ladder
  stays: global and sphere boundaries move together.
- **The cap is Max − 0.2** (9.8), not half a step.
- **The anal premium lives on the step** (`IntensityStep.anusPoints`). In the low Display steps the anus in the
  picture is a premium of its own; in the high ones none unless the anus is the focus (Anal focus); in Use, Sexual and
  Abuse it stays. The site points at the anus go to 0; the overlapping Region/Target Anus options keep only a small
  rest.
- **A step can already be the size** (`includesSize`): Stretch limit and Beyond limit take no object load.
- **The abuse frame is also a surcharge** (`IntensityStep.frameSurcharge`): value = max(frame, act + surcharge).
  Tied-up sex lies above sex; a tied-up pose alone stays at the frame.
- **Control is a ladder by strain:** C0 Restrained (freedom of movement given up, play) · C1 Forced reaction · C2 No
  stop. Each has a value for "self" too. Playful tickling is no Control at all.
- **New factors:** Finish option *Passed on* (cum swap), Penetration option *In a group* (an orgy), the insert extra
  *Gagging / sloppy* (the body's reflex overridden; she leads — when he leads it is the B1 frame).
- **Presentation may cross a boundary.** An extreme exposure at Maximal × XXL — she opens herself — sits with the
  first penetrations (6); posing without hands stays below Interpersonal (4.5); held wide open stays at or below
  Dilation (7).

The data step is a dry-run script that writes the decided catalogue on dev and reports every value that moves; it is
applied only on the user's go.

