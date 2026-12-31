# ADR-0043: Composer facets — body-part facets, context relevance, person lanes, shot tiers

- **Status:** Accepted (R1 core, R2 starting table, R3 workbench, R4 management built 2026-11-22)
- **Date:** 2026-11-22
- **Refines:** ADR-0042

## Context

The Composer's Figure refinement was a flat list of named poses. The user's sketch of nine sitting poses showed
where that breaks:
- six of the nine were combinations of existing tags;
- three needed building blocks that were missing (one knee up, legs stretched out, a raised seat / hanging
  legs);
- one was not sitting at all (a squat).

Detail photos (close-ups, macro) need different facets entirely: the region, the feature on it, the surface.

The research behind the decisions:
- **Danbooru** divides its posture group by body part: positions, rest points, head, torso inclination,
  arms/hands, hips, and legs split into leg location, knee location and foot position. Its `…_focus` tags name a
  photo's body-part subject.
- **Yoga-82** groups 82 poses under 20 classes by what the legs and spine do.
- **OWAS** codes a posture as back × arms × legs.
- **BAP** codes each body part on its own.
- **For maintaining the relations:**
  - feature models (FeatureIDE) give one-of / any-of groups and requires/excludes edges;
  - SAP variant tables and DMN decision tables keep dense compatibility as a matrix with a hit policy;
  - PoolParty/SKOS shows a relation graph around one concept.

## Decision

1. **Facets per body part, one total set for the whole body.** A value such as `knee-up` is one tag whatever the
   base posture.
2. **Relevance per context, in three levels:**
   - **typical**: shown first;
   - **possible**: behind "more …", or shown at once when nothing in the facet is typical;
   - **impossible**: hidden. Values already held always show.

   Contexts are any tags (base postures, framing, regions). Within one context the most specific row answers
   (value → facet → path). Across the contexts present, the **strictest level wins**. No row means possible.
   So a framing hides facet by facet, and a region can bring a facet back that the framing leaves alone
   (`tag_relevance`).
3. **The choice per facet** (`tag_group.composerChoice`) is ONE or MANY. It is separate from `isExclusive`, which
   is per photo: a duo may hold two values of a ONE facet. A ONE pick replaces; Shift adds.
4. **Combinations** (named forms such as seiza) are tags with several parents (ADR-0042). When all the parts are
   chosen, the Composer suggests them. Taking one replaces the parts; nothing is merged automatically.
5. **Person lanes.** Tags stay on the photo, and `media_item_tag_person` records whom each describes.
   - A person's remove keeps the photo tag while someone else holds it; the last one takes it with it.
   - A photo-level remove takes every attribution with it.
   - Paths are marked `personal` (Figure, Expression, Clothing); Camera stays on the photo.
6. **Focus flow:** a ONE facet collapses after a pick, and focus moves to the first facet with something
   typical and nothing chosen.
7. **Visuals:**
   - the example framing is set per facet (`tag_group.framingFill/Top/tileAspect`, inheriting the path's);
   - an optional uploaded line drawing per value (`tag_definition.drawingKey`).
8. **Shot tiers through relevance, not code:**
   - Figure (wide-shot, full-body, cowboy-shot);
   - Partial view (upper-body, lower-body, portrait, close-up), led by Region;
   - Detail (detail, macro): Region, Feature, Surface, optics.
9. **Region is a maintainable facet** (face, midriff, back, legs …, refined through parents). A region may link
   to the code catalogue (`tag_definition.regionCatalogId`).
10. **The Detail tier bridges to the person archive.** It offers the person's body marks in the region and uses
    the existing detail-assign route.
11. **Everything is maintained by the user** in Settings → Composer (R4): a tree, the relevance matrix, a
    relationship view, "+ value" in the workbench. As built: order by ↑ ↓ buttons rather than dragging
    (keyboard-reachable); relations are linked through a search picker, not by dragging edges; a line drawing is
    rendered to WebP on upload, so no SVG (and no script in one) is ever served.

12. **Facet defaults** (added while building R3): `tag_group.composerDefault` is a facet's level where no
    context present has a say. Seat, Lying orientation, Named forms and Region default to impossible, so they
    are asked only once a context asks for them (sitting, lying, a close shot). This is the "facet default row"
    of the matrix; a rule derived from the rows alone ("a facet some context forbids waits") hid too much,
    because the framing forbids body facets without ever asking for them.
13. **The shot leads:** the section named `Framing` (named `Shot` until 2026-11-22; the old name is still honoured) is drawn as a row above the tabs.

## Consequences

- One additive migration (`20261122150000_composer_facets`).
- `applyComposition` takes an optional person and returns attributions.
- A tag merge carries attributions and relevance.
- A tag or group delete clears its relevance rows (`targetId` has no foreign key).
- The `REFINEMENT` section kind is retired in R3, in favour of a named-forms facet plus relevance.

## Amendment 2026-12-05 — Pose figures

**Context.** Posture values want a picture that reads the same for every value: a photo example carries the
model's body, clothes and the shot; an uploaded drawing depends on how carefully it was drawn. Researched
(2026-12-05): real silhouettes (segmentation + Potrace) are automatic but keep clothes, hair and body shape, and
lose limbs in front of the torso — crossed arms and arms at the sides look alike; 3D body models (SMPL-X) are heavy
(Python / GPU, non-commercial licences); 3D posers are not tracing.

**Decision.**
1. A value may carry a **pose figure**: joints traced on one of its photos (`tag_definition.poseFigure`), drawn as
   a standard pictogram — head circle, filled capsule limbs, a torso hull of fixed thickness, all in ratios of the
   figure's own torso length (Aicher-like), fitted into a safe zone. Same build whoever is in the photo.
2. Depth by layers: the arm and leg in front are cut free from what lies under them by a gap; the ones behind are
   lighter. "In front" is chosen per arm / leg (her left · her right · both).
3. Stored as **data**, drawn as inline SVG in the text colour — it follows dark mode, and a style change re-draws
   every figure without re-tracing (not rasterised like the line drawing).
4. Joints are proposed by **MediaPipe Pose Landmarker in the browser**, self-hosted (model checked in, wasm copied
   from node_modules at build) — no photo leaves the machine; no person found → a standing template. The user
   corrects by dragging (keyboard too).
5. On the tile the pose figure comes first, then the drawing, the example, a camera pictogram.

**Consequences.** Migration `20261205120000_tag_pose_figure`; dependency `@mediapipe/tasks-vision`; the model
(~9 MB) in `public/mediapipe/`. A figure is 2D: foreshortening is not shown, and detection is weaker lying or
kneeling — those are corrected by hand.

## Amendment 2026-12-05 (later) — Pose sketch library

**Context.** The pose figure hung on one value. The user wants it the other way round: like a flag illustrates a
nationality, **sketches illustrate pose / posture tags** — to understand them and to pick them faster when tagging.
An external library would do if one were complete and uniform; none is, so we make our own. Poses are noticed
on arbitrary photos and often have no name yet.

**Decision.** (supersedes points 1 and 3 of the amendment above on where a figure is kept)
1. Sketches live in their **own library** (`pose_sketch`): figure, optional working title and note, the photo
   it was traced on as **provenance only** (no example, no tag on the photo; the sketch outlives the photo).
2. Tag ↔ sketch is **many-to-many** (`pose_sketch_tag`); per tag one **primary** (★) — the figure on its tile;
   the others show in its card. One sketch "kneeling, arms up" illustrates `kneeling` and `arms-up`.
3. **One group per sketch: a Base posture value** (the Composer's section `Base posture`), proposed from linked
   tags; none = **Unsorted**, the inbox.
4. **Trace pose** in the photo viewer (any photo); the library is the tab **Sketches** in Settings → Composer; a
   value's panel links and traces too.
5. **Props:** a **Block** (axis-aligned rectangle) and a **Line** (any angle) sketch the seat, bed, floor or
   wall — light grey, lowest, cut by the figure's gap, trimmed to the figure's extent plus a margin so the
   figure keeps its size. Nothing more (no circles, no polygons) until missed.

**Consequences.** Migration `20261205180000_pose_sketch` moves the per-value figures into primary sketches and
drops `tag_definition.poseFigure`. A tag merge carries links and the group.

## Amendment 2026-12-05 (night) — The pose figure, version 2

**Context.** Trying real poses: the arm/leg-in-front switch was too coarse; a torso turned into depth (kneeling,
facing the camera) broke the build, because the scale came from the traced torso; a bent back could not be shown;
hands, feet, pussy and anus were wanted as optional details; symmetric poses wanted one side mirrored; guessed parts
behind the body confused more than they helped; the head ring made the build differ from sketch to sketch.
Professional pictogram systems (ISO 3864-3 Annex A, ISO 22727 Annex C, Aicher) build figures from parts of fixed
length rotated about pivots and pick the view where the pose reads — they do not foreshorten.

**Decision.** Figure data version 2 (`v: 2`; version 1 is upgraded on read, no migration):
1. **Depth per segment** (upper arm, forearm, hand, thigh, shin, foot; head) on four levels around the torso:
   ++ in front of all, + in front (gap), − behind (lighter), −− far behind (lighter still); arms over legs within a
   level. One setting per limb, unfoldable per segment; a click on a segment in the tracer cycles it.
2. **Hidden segments** — not drawn; their joints still place what hangs from them.
3. **Details**, all off at first: hands (wrist → fingertips), feet (ankle → toes), pussy (a short line along the
   body's axis), anus (a dot) — the last two cut out of the figure where they lie on it, filled where they do not.
4. **Scale from the limbs**: each visible segment's length ÷ its standard length (anthropometric tables) estimates
   the torso; foreshortening only shortens, so the second largest estimate is taken. The head ring only shows the
   result; **Scale by hand** brings it back for poses where every limb is foreshortened.
5. **Mid-back point** — the torso bends through it (two hulls).
6. **Norm lengths** (on for new sketches): every segment at its standard length, only its direction traced; a
   segment traced to nearly nothing stays short; widths keep their share, capped. Props shift with the figure,
   never bend.
7. **Symmetry**: arms / legs mirrored at their own anchors across a symmetry line that starts on the body's axis,
   can be dragged or set **vertical**; either switch makes the torso symmetric too (shoulders and hips mirrored;
   head, mid-back, pussy, anus on the line).
8. **Construct, not trace**: hide the photo, start from a pose (standing front/side, sitting, kneeling, lying,
   all fours — side views).

**Consequences.** The camera's view is not part of a pose: a sketch shows the view in which its point reads best.

## Amendment 2026-12-06 — Pose sketch sets

**Context.** With the tracer in hand the question was which sketches make sense. The camera's view and framing are
not part of a pose, so each sketch can be drawn in the view where its point reads best; the Composer works down from
a Base posture into refinements. Sketches traced from different photos differ everywhere, so siblings (legs apart /
together) were hard to compare.

**Decision** (grilled with the user):
1. A sketch shows only the **difference** to its section siblings; everything else stays neutral. Sketched: Base
   posture, Torso, Legs, Arms, Head, Seat, Orientation, Rest point; Named forms as whole free sketches. Motion,
   Discipline and the other paths get none.
2. **The tile follows the chosen Base posture**: a value's tile draws its linked sketch grouped under the posture
   chosen on the photo (exactly one), else its ★. A tile showing its ★ under a chosen posture carries a dot —
   **derive a variant** for that posture.
3. **The view is set by the refinement's section** (`composer_section.view`: front for left / right planes — Legs,
   Arms, Hands, Head; side for forward / back — Base posture, Seat, Orientation, Rest point, Torso; null = no
   variants). Settable per section; a suggestion, not a lock.
4. **Emphasis**: the parts a section's values differ in are drawn in an accent colour (Legs → legs, Arms / Hands →
   arms, Head → head, Torso → torso); opacity stays depth. A link can set its own emphasis by hand.
5. **Base sketch and variants**: per Base posture × view one **base sketch** (`pose_sketch.kind = 'base'`, partial
   unique index). A **variant** (`kind = 'variant'`, `parentId`) is derived from it and stores only its
   **overridden parts** (head, torso, each limb, props, details) — limbs as offsets from their shoulder / hip, the
   torso from the base's hip centre, the head from the shoulder centre, all in the base's torso lengths. It is
   composed on read, so a corrected base sketch carries every variant (live derivation). A part touched in the
   tracer becomes the variant's own; **reset** gives it back to the base. A photo is only an underlay. Free sketches
   (traced on a photo) stay as before; one can be promoted to a base sketch. A base sketch with variants cannot be
   deleted or moved until they are detached (they become free sketches with their figure as drawn).
6. **Gaps**: tags on photos are not reliable enough to say what is needed, so under each base sketch the library
   shows a **placeholder** for every value of the sections drawn in its view that the Composer shows under that
   posture (relevance), minus drawn variants and **Doesn't fit** dismissals (`pose_sketch_dismissal`, restorable).

**Not now** (noted): a composite figure of several chosen refinements; greying out "doesn't fit" tiles in the
Composer; a back view.

**Addendum (same day) — the view per facet and per value.** The section was too coarse: Knees, Feet and Torso shape
each hold values of both planes (knee-up vs knees-together-feet-apart, tiptoes vs pigeon-toed, slouching vs
contrapposto). The view is now resolved narrowest-first: the **value's** (`tag_definition.composerView`), else the
**facet's** (`tag_group.composerView`), else the section's; `none` = no variants, null = inherit. Seeded: Knees and
Feet from the side; knees-together-feet-apart, knees-apart-feet-together, pigeon-toed and contrapposto from the front.
Variants drawn in a view their value no longer has are removed by the migration (knee-up, knees-up) and drawn
again. Emphasis also reads the facet's name first (Leg position, Knees, Torso shape), then the section's.
Later the same day legs-up, legs-out and legs-over-head were set to the side as well (migration
`20261206200000_pose_view_floor_legs`); floor-sitting variants (v-legs, split, legs-up, legs-out under sitting) take
the block away and set the hips on the floor line.

**Addendum — presentation poses and presets with a sketch.** Common presentation poses (glamour, boudoir, pin-up,
adult) were drawn as free sketches (`scripts/create-presentation-sketches.ts`). A pose that is a named form is linked
to it (yokozuwari, hugging-own-legs, top-down-bottom-up, m-legs). A pose that is only a combination of existing
values gets no new value: it becomes a **Composer preset with a sketch** (`composer_preset.sketchId` → pose_sketch,
SET NULL) — the preset menu shows the figure, and one click tags the whole pose.


**Addendum (2026-12-31) — the paths are the tag areas of every view.** The user found /tags unreadable (82 groups open
at once, 87 % of the tags unused, no pictures) and asked for consistency between the views. Decided: the Composer's
paths and sections are THE area structure everywhere — the Tags page (master-detail: area › section left, picture tiles
right, the managing rows behind *Edit*) and Settings › Tags list the groups under area headings in area order (the tag
palette and the facet panel keep their own order until the user has looked at them separately) (pure `src/lib/tag-areas.ts`, read by `getTagAreas`); groups in no section come
last under *Without area*. A section can stay out of the Composer (`composer_section.inComposer`, migration
`20261231090000_tag_areas`, which also makes `composer_section_group.groupId` unique — one home per group); the Composer
reads only `inComposer` sections and the paths that keep one (`getComposerCatalog({ all })` for Settings). New areas
and sections for the groups that had none by `scripts/tag-areas-2026-12.ts`: Workflow & judgment, Scene, Appearance,
Person (Signs as *Signs (to place)*), Clothing › Outfit (set) and Accessories; order Workflow & judgment · Scene ·
Figure · Clothing · Camera · Expression · Appearance · Detail · Acts · Person (the Composer keeps its own order — the user, the same day). Settings › Composer is now called
**Tag areas**.

**Addendum (2026-12-31, later) — relations on /tags.** The user missed hierarchy in the Edit view: 50 tags have a parent
in another group and 84 further parents (`tag_extra_parent`) exist — the tree showed neither. Decided after a comparison
(Danbooru implications, Hydrus tag parents, SKOS / MeSH polyhierarchy, Lightroom / Eagle strict trees): the tree keeps
one relation, *kind of* (parent in the same group); what it cannot show is a chip / tile line (pure `unshownParents`,
`src/lib/tag-relations.ts`); an inspector in the Edit view edits Kind of · Implies · Implied by · Aliases
(`setTagExtraParentsAction` → `setExtraParents`); a clean-up filter *Several parents*; the drop dialog offers *also
implies*.
