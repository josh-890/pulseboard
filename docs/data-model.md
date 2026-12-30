# Pulseboard — Data Model Reference

> **`prisma/schema.prisma` is the source of truth.** This document explains the
> *concepts* and the cross-model relationships that aren't obvious from the
> schema alone. Field-level details (types, defaults, `@map`, `@@index`) live
> in the schema — read it directly.

## What Pulseboard tracks

Pulseboard is a personal information management tool for tracking people in
art/creative production. The model is built around two axes:

- **Identity & relationships** — Who someone is, what names they go by, who
  they work with, what organizations and projects they belong to.
- **Development over time** — Physical attributes, identities, intensity and
  career markers all change. The model captures *deltas* and *events*
  (Phase A–D of the temporal redesign — see `docs/adr/0001`–`0004`).

---

## Domain glossary

The canonical glossary lives in `CONTEXT.md` (project-root). The entries most
relevant to the data model:

- **Person** — The thing being tracked. Has aliases, an ICG id, demographic
  fields, and `activeFrom`/`retiredAt` career markers. *Never* `firstName` /
  `lastName` — display name comes from the `isCommon` alias.
- **PersonAlias** — Names. Exactly one `isCommon` (display name) per person.
  At most one `isBirth`. Flags are independent.
- **Era** — A *curated phase* of a person's life. Ordered list of Eras per
  person; one is `isBaseline` (dateless, "time zero"); others have a
  `date`/`datePrecision`. Auto-created eras start with `isDraft: true` until
  a user curates them. *Eras are folders, not date ranges* — see ADR-0001.
- **ScalarDelta** — One typed scalar change to a Person attribute, filed into
  an Era. Carries its own date and a per-delta **change-kind** (`cause`:
  NATURAL / AUGMENTATION / REDUCTION / REVERSAL / OTHER) that drives the derived
  `AttributeStatus` (NATURAL / ENHANCED / REDUCED / RESTORED) for status-bearing
  attrs — ADR-0007/0018. Replaces the legacy `PersonaPhysical` table.
- **Event** — A dated, typed log entry on a status-bearing entity
  (`BodyMarkEvent`, `BodyModificationEvent`, `CosmeticProcedureEvent`,
  `DigitalIdentityEvent`, `InterestEvent`,
  `RelationshipEvent`, `BodyMarkEvent`). The entity's `status` column is a
  *projection* of its event log — re-derived in the same tx as every event
  mutation (ADR-0002). Events are linked to the Era that hosts them.
- **Fold** — The pure reduction `(eras + deltas + events) → current state`.
  Canonical sort order pinned in ADR-0001 § fold sort order. Lives in both
  TS (`foldScalarDeltas`) and SQL (`app_recompute_person_current_state`) —
  same outcome, opposite literal sort direction.
- **PersonCurrentState** — Cache table holding the folded current physical
  state. Recomputed in-transaction with every fold-input mutation
  (ADR-0003). Replaces the old `mv_person_current_state` materialized view.

---

- **Stub** (ADR-0032) — `ArchiveFolder.stubSince` (+ `stubReason`, `stubNote`):
  the archive *copy* is a deliberate placeholder, upgraded in place later. Not
  `Set.isComplete`, not `ArchiveStatus.INCOMPLETE`. `stubDiskState` remembers what
  `.pb\STUB` said at the last reconciliation; `stubEndedAt` raises the
  re-import offer after a stub ends.

## Production layer

The work-recording layer connecting people to released material:

```
Network ──< LabelNetwork >── Label
                              │
                          Channel ──< ChannelLabelMap (evidence) >── Label
                              │
                            Set ──< SetMediaItem >── MediaItem
                              │           │
                              │      ┌────┴── Session (PRODUCTION)
                              │      │
                       SetParticipant     SessionContribution
                              │              │
                            Person ─────────┘
```

- **Channel.labelId** (nullable FK, ADR-0020) — a Channel's single **owning
  production Label** and the **denormalized authoritative owner pointer**.
  Backfilled from, and dual-written alongside, the highest-confidence
  `ChannelLabelMap`; the deterministic formalization of the old
  `findFirst(confidence desc)`. `ChannelLabelMap` is **kept as the full channel↔label
  association table** (owner row at `confidence 1.0` + any secondary/cross-label
  evidence) — *not* demoted to evidence-only. The owner FK is the join key for archive
  matching, dedup, and the set-merge guard (see `docs/channel-label-archive-plan.md`).
- **Brand mark** (2026-11-08) — `Channel`, `Label` and `Artist` each carry `logoKey?`
  (an uploaded logo — an artist's portrait — in MinIO, `brand/{kind}/{id}-{ts}.webp`),
  `markFont?` and `markColor?` (override keys of `src/lib/brand-mark.ts`; null = the pick
  generated from the name). Networks are kept but no longer shown in the UI.
- **Channel** also has `rating Int?` (your liking 1–5; `tier` stays — production quality),
  `profile String?` (markdown), `closed Boolean`. Channels, labels and artists carry tags
  through `channel_tag`, `label_tag`, `artist_tag` (CONTENT and ANY domains).
- **Label** has `rating Int?` and `notes String?`; its `description` is the page's About text.
- **Artist** has `website`, `rating`, `notes` (its `bio` is the About text) and **ArtistAlias**
  (`artist_alias`: `alias`, `aliasNorm`, unique per artist). A behind-camera credit whose
  normalised name equals exactly one artist's name or alias links to them on import.
- **Session** (`SessionType`: REFERENCE / PRODUCTION; `SessionStatus`: DRAFT /
  CONFIRMED). REFERENCE sessions are auto-created per person via the
  `personId @unique` field — never manually created/edited/deleted/merged.
- **Set** has no `sessionId` — connected via the `SetMediaItem` bridge plus
  optional `SetSession` links (compilation sets span multiple sources).
- **SetCreditRaw** — Raw credits from imports awaiting resolution
  (`UNRESOLVED` / `RESOLVED` / `IGNORED`).
- **SessionContribution** + **SetParticipant** both carry
  `confidence ParticipationConfidence` (CONFIRMED / PROBABLE / POSSIBLE) and
  `confidenceSource ConfidenceSource` (MANUAL / CREDIT_MATCH / IMPORT).
  Resolving a credit promotes confidence to CONFIRMED + CREDIT_MATCH.
  SetParticipant mirrors the highest confidence of its linked contributions.
- **ContributionRoleGroup.kind** `RoleGroupKind` (ON_CAMERA / BEHIND_CAMERA) and
  **ContributionRoleDefinition.presence** `RolePresence` (LEAD / SUPPORT, default LEAD) — ADR-0037: code
  reads these, never a group's name. On-Camera holds *Model* (LEAD) and *Appearance* (`crd_appearance`,
  SUPPORT — someone only appearing: no intensity, shown on an image only where marked, "Appears in").
- **SessionContribution.eraId** (nullable) — ADR-0004: optionally links the
  contribution to the Era the person was in at the shoot. Drives the
  appearance-at-shoot snapshot via point-in-time fold. Authored here (not on
  SetParticipant) because a session is one shoot = one point in time = one
  Era, whereas a compilation Set can span several Eras within it.
- **Shopping List fields** on **Set** and **StagingSet** (2026-12-30, migration
  `20261230090000_shopping_list_bought`): `mediaQueueAt` (on the list), `mediaPriority` (1 = ★ "must buy"; the
  retired P2 / P3 read as no star), `purchasedAt` (ticked "bought" — waits for the archive; carried to the Set at
  promotion) and `shoppingDoneAt` (left the list because the archive has it — `settleShoppingEntry`; shown under
  "Recently done" for 14 days).

---

## Identity layer

```
Person ──┬── PersonAlias ──< PersonAliasChannel >── Channel
         ├── PersonRelationship (× 2 sides) ──< RelationshipEvent
         ├── Era[]  (one isBaseline, others curated/draft)
         ├── PersonDigitalIdentity ──< DigitalIdentityEvent (Era)
         ├── PersonInterest ──< InterestEvent (Era)
         ├── PersonEducation, PersonAward
         ├── PersonResearch, PersonTag
         ├── BodyMark ──< BodyMarkEvent (Era)
         ├── BodyModification ──< BodyModificationEvent (Era)
         ├── CosmeticProcedure ──< CosmeticProcedureEvent (Era)
         └── PersonCurrentState  (cache row, 1:1)
```

**Contacts** (`Contact`, table `PersonRef`, ADR-0022) are known-but-not-developed people,
keyed by an optional unique ICG-ID. ADR-0038 makes the person catalogue their register:

```
Contact (PersonRef) ──< ContactChannelAlias   (channelName as written; linked to a Channel
                                                only through Channel.importAliases, when read)
CatalogueSet  (coverId PK, date, altDates[], channelName, title, isVideo, castIcgIds[] GIN,
               disagreements)  — reference knowledge, never a staging set
```

Catalogue fields on a Contact are read-only evidence from her own file: `catalogueName`,
`aka[]`, `birthYear`, `nationality` (IOC), `catalogueDate`, `goneFromCatalogueAt`.
`nameSetByUser` (true for a hand-made Contact) keeps `name` from being changed by a file or an
import. `searchNorm` (name, AKA, channel aliases, ICG-ID, normalised; trigram GIN) is the
search key. Measured on a full-size xpulse copy (S1, 2026-10-28): 39k Contacts 20 MB, 223k
aliases 41 MB, 985k sets 159 MB.

`Era` is the per-person *timeline spine*: every event log row references one
(`eraId`). The fold walks all deltas/events for a person, sorted by their own
date, with the Era providing only its anchor date as fallback.

### Watchlist scan workflow (ADR-0012)

`PersonDigitalIdentity` carries two scan columns: `scannedThroughAt` (the scrape
date of the newest import landed from that page — monotonic, null = never) and
`excludeFromScan` (drop a dead page from scan rounds without deleting it).

`ScrapeSource` is the platform registry (subsumes the legacy `DOMAIN_TO_PLATFORM`
map): `key` (unique), `displayName`, `domains[]` (URL → platform resolution),
`isScannable` (appears in scan rounds + stamps scan dates), `fileName` (per-platform
scan file), and `lineFormat` (`URL_ONLY` vs `ICGID_URL`). Per-priority scan
cadence lives in the key/value `Setting` store (`scan-cadence-{HIGH|NORMAL|LOW}`).
The **needs-rescan** signal is derived (not stored): an archive-born `StagingSet`
(`importBatchId IS NULL`) newer than the person's newest `scannedThroughAt`.

---

## Media layer

```
MediaItem ──< PersonMediaLink >── Person     (usage / category / slot)
   │     ──< SetMediaItem      >── Set
   │     ──< MediaCollectionItem >── MediaCollection (user album)
   │     ──< MediaItemTag        >── Tag
   │     ──< ContributionActMedia >── ContributionAct (evidence, ADR-0036)
   │     ──< MediaItemHiddenPerson >── Person (a lead not shown, ADR-0023)
   │     ──< MediaItemShownPerson  >── Person (support shown, ADR-0037; `focus` = the focus, ADR-0039)
   │     ──< MediaItemBackgroundPerson >── Person (a lead only in the shot, ADR-0039)
```

- Who an image shows: its session's leads minus `media_item_hidden_person`, plus its session's support
  where `media_item_shown_person` has a row, plus `PersonMediaLink` (`imageShownIds` / SQL `imageShows`).
- Who an image is about (ADR-0039): the shown leads minus `media_item_background_person`, plus shown support whose
  `media_item_shown_person.focus` is true (`imageFocusIds`). Only the person showcase reads it.

- `PersonMediaUsage`: PROFILE / HEADSHOT / DETAIL / PORTFOLIO. DETAIL media
  links via `categoryId` to a `MediaCategory` (admin-configurable; categories
  with `entityModel` drive body-mark / body-mod / procedure linking).
- Cover photo is `Set.coverMediaItemId` / `Session.coverMediaItemId` (nullable); it may point at a photo or
  at cover art. `Set.coverIsProvisional` = the occupant is a stand-in; `Set.coverIsChosen` = picked by hand,
  never replaced by an arrival (ADR-0040 addendum; otherwise the better-ranked file wins, `coverRank`).
- `MediaItem.role` (`MediaRole`: PHOTO | COVER_ART, ADR-0040) + `artInPhotos` — cover art (the publisher's
  cover: the transferred staging cover, a set upload named `Title-c.jpg`) sits in the cover slot outside
  the photos unless `artInPhotos`; "photos" = `role = PHOTO OR artInPhotos` (`src/lib/media-role.ts`).
  Index `(sessionId, role)`. `SetMediaItem.isCover` (never read) was dropped.
- `MediaItem.tone` (`MediaTone`: COLOR | MONO, ADR-0041), `chroma` (Float, color left once the tint is
  removed — `src/lib/image-tone.ts`), `toneIsManual` (decided by hand, wins). Null tone = not measured yet.
  Index `(tone)`. A set's / session's tone (color only · B&W only · mixed) is computed live over its photos.
- `ArchiveFolder.discoveredAt` — when a scan first found the folder (null for folders
  found before 2026-10-11). `AgentRun` (`agent_run`) — one reported run of an agent
  (agent, startedAt, finishedAt, ok, dryRun, summary, details JSON); the dashboard.
- `Set.firstMediaAt` — when the set first received an image, by any route (trigger
  `set_media_item_first_media` on `SetMediaItem` insert, UTC); never cleared. The
  staging cover copied in at promotion (`MediaItem.isTransferredCover`) does not count. With
  `archiveUploadStartedAt` / `archiveUploadDoneAt` / `archiveUploadFailed` it drives
  the archive upload agent's queue (only sets that never had images).

---

## Tagging (ADR-0033)

```
TagGroup (domain · typicalLevel? · kind · isExclusive · color)
   └──< TagDefinition (parentId? → TagDefinition · typicalLevel?) ──< TagAlias
            ├──< PersonTag    >── Person
            ├──< SessionTag   >── Session
            ├──< SetTag       >── Set
            ├──< MediaItemTag >── MediaItem
            ├──< ProjectTag   >── Project
            └──< ArchiveFolderTag >── ArchiveFolder   (ADR-0034)
```

- `TagDomain` (`PERSON | CONTENT | PROJECT | ANY`) is the hard rule: which entities
  a group's tags may sit on. CONTENT = Session, Set, MediaItem.
- `TagLevel` (`SESSION | SET | MEDIA_ITEM`) — typical level inside the content
  chain; ranking hint only. Tag value overrides the group's.
- `TagGroupKind` (`DESCRIPTIVE | WORKFLOW`) — workflow markers never inherit.
- `TagDefinition` is unique by `(groupId, name)` and `(groupId, slug)`. `parentId`
  is the first parent; `TagExtraParent` (`tag_extra_parent`: tagId, parentId,
  sortOrder) holds further parents (ADR-0042). Together they form an acyclic
  implication graph — a filter on any parent finds every tag implying it.
  `TagAlias.slug` is globally unique (Danbooru spellings: `danbooru-<slug>`).
- **Tag Composer (ADR-0042):** `TagConfusable` (`tag_confusable`, a pair stored
  once, A < B) — "do not confuse with". `ComposerPath` (name, sortOrder,
  tileAspect, pinned) ──< `ComposerSection` (name, `kind` TILES | REFINEMENT |
  MATRIX, passable) ──< `ComposerSectionGroup` >── TagGroup. `TagStateRule`
  (one per state group: genericTag, namePattern `torn-{x}`) ──<
  `TagStateRuleTarget` (a garment group or a garment tag, nameOverride for
  irregular names like `panty-pull`). `TagExample` (`tag_example`: tagId,
  mediaItemId, boxX/Y/W/H — the subject box drawn — and cropX/Y/W/H — the
  crop the path's framing rule makes from it — as fractions, isTitle, sortOrder; unique per
  tag + photo; ≤ 5 per tag, enforced in the service) — the tag's tile picture.
  `ComposerPreset` (`composer_preset`: name unique, adds/removes text[] of tag
  ids, sortOrder) — a named composition; ids of deleted tags drop out on read.
- **Composer facets (ADR-0043):** `TagGroup.composerChoice` (ONE | MANY, per
  person — not `isExclusive`, which is per photo), `framingFill/framingTop/tileAspect`
  (example framing per facet). `TagDefinition.drawingKey` (uploaded line drawing), `TagDefinition.detailsSize` (a framing tag's intensity Details size 0–6, 2026-12-13),
  `regionCatalogId` (Region tag → body-region catalogue). `ComposerPath.personal`.
  `TagRelevance` (`tag_relevance`: contextTagId → targetKind PATH | GROUP | TAG +
  targetId, level TYPICAL | POSSIBLE | IMPOSSIBLE; unique per context + target;
  no FK on targetId — deletes clean up). `MediaItemTagPerson`
  (`media_item_tag_person`: mediaItemId + tagDefinitionId + personId) — whom a
  photo tag describes; requires the photo tag, the last one removed takes it.
- `TagSlotSet` (name, `isActive` — at most one) ──< `TagSlot` (position 1–9 → TagDefinition):
  quick-tag key bindings. Deleting a tag or set cascades to its slots; merging repoints them.
- `SavedFilter` (scope, name, params, pinned): saved browser views; scope `media` rows are
  Smart Collections (an image tag query, evaluated live — no stored members).
- Join rows carry `source` (`MANUAL | IMPORT | AUTO`). They are the only store —
  there is no copied `tags` array on any entity.
- Inheritance (computed, never stored): Session → Set (via `SetSession`),
  Session → MediaItem, Set → MediaItem (via `SetMediaItem`); nearest level wins
  inside an exclusive group.
- `ArchiveFolderTag` (ADR-0034): tags of an archive folder before promotion
  (CONTENT/ANY only, no inheritance). Once a CONFIRMED link joins the folder to a
  Set the tags live on `SetTag` instead. Sync state on `ArchiveFolder`:
  `tagsDiskSeen` / `tagsDiskState` (tag ids the `.pb\#…` files carried at
  the last reconcile), `tagsSyncedOwner` (`folder` or the set id the state was
  compared with), `tagMarkersUnknown` / `tagMarkersConflicts` (markers the app
  could not place).

---

## Catalog & reference data

- **PhysicalAttributeGroup** / **PhysicalAttributeDefinition** — typed catalog
  of scalar attributes. `ScalarDelta.attributeDefinitionId` points here.
  Definitions are seeded; users can add more.
- **MediaCategoryGroup** / **MediaCategory** — admin-configurable in Settings.
- **color_catalog** — hair/eye/skin lookup tables for normalized search;
  `lookup_hair_hue()`, `lookup_eye_shade()`, etc. SQL helpers.
- Skills (`SkillGroup`, `SkillDefinition`, `PersonSkill`, `PersonSkillEvent`, `SkillEventMedia`, `ContributionSkill`) were retired 2026-10-22 (ADR-0036, slice 5): abilities became "Person traits" tags, intensity replaced the rest.
- **IntensityScaleStep** (ADR-0036) — what an intensity value means: `value` (0–10 in 0.5 steps, unique), optional `title` + `description` (a row with neither is deleted).
- **IntensityScenario** / **IntensityAct** (ADR-0036) — the intensity catalog: ordered scenarios (columns), each with
  its own acts carrying a `level` (Float, 0–9.5 in 0.5 steps) and a `sortOrder` — the manual order within its cell
  (scenario × level), from 0 (2026-10-23, the board).
- **IntensityScaleStep** — a value's title and description; values from 0 up to the tenant's Max (Setting
  `intensity-max`, whole 3–20, default 10; the cap is Max − 0.5).
- **IntensityBoundary** — a named line between two levels (2026-10-23): `value` (unique, the value crossed — the seam
  just below it, 0.5 steps, ≤ Max), `title`, `description?`.
- **IntensityExtraGroupScenarioOff** / **IntensityExtraScenarioOff** — scenarios a group's extras, or an extra without
  a group, do not count in (2026-10-23; none = everywhere; cascade both ways).
- **IntensityExtraGroup** / **IntensityExtra** — extras add `points` to an act's level; at most one per group;
  exactly one `isMax` extra (partial unique index) sets 10.
- *SetActExclusion* and *IntensityPreset* / *IntensityPresetAct* / *IntensityPresetExtra* — dropped 2026-12-03
  (migration `20261203090000_intensity_drop_presets_and_set_exclusions`): "in set" is derived from the photos (an act
  counts in a set when linked to one of its photos, or to none), presets are retired (rating starts from the photo).
- **SessionMan** (2026-12-03) — a man on camera told apart: `sessionId` (cascade), `position` (1 = M1, unique per session,
  ≤ `Session.menOnCamera`; fewer men drop the rows beyond), `note?` (≤60), `relationExtraId?` → an `IntensityExtra` of
  the *Relation* group (SetNull). Not a person. **ContributionActMedia.men** (`Int[]`, 2026-12-03) — the men taking part in
  the act on that photo by M-position; empty = all of the session's. Their relation (most points) lifts that occurrence
  where a man takes part. **RelationshipRole.intensityExtraId?** (2026-12-03) — what a Connections role is worth between
  two women in an act they do together (an extra of the Relation group; SetNull). The relation on one occurrence = the
  most points of the men in it and the women doing the same act on the same photo (`relationPoints` /
  `menRelationCandidates` in TS, `relationSql` in `tag-predicates.ts`).
- **ContributionExtra** — an extra set for a person in a session (`SessionContribution`, cascade).
  **ContributionAct** — an act ticked for a person in a session, unique per (contribution, act) (`presetId` dropped
  2026-12-03).
  **SessionContribution.intensityReviewedAt?** — the person's intensity there was confirmed as checked; a copy cleared it (unrated / to review / done are derived).
  **ContributionActExtra** — an act's departure from the inherited extras (`mode` ADD | DROP). Values are computed.
  **ContributionActMedia** (slice 3b) — a photo as evidence for a ticked act: PK (contributionActId, mediaItemId), both FKs cascade; only photos of the act's session (checked in the service). `isAnchor` (2026-11-29) — a reference photo of its band in the Intensity Atlas (the act with exactly the link's marks; ≤3 per band, checked in the service). `exposure` (Int?, 0–3: Restrained, Clear, Emphasised, Maximal; null = Clear), `details` (Int?, 0–6: XXS … XXL; null = not said, counts as M), `exposureChecked` (false where carried over from a Pose actlet) — the act's presentation on the photo (2026-12-04, ADR-0036 round 4); counted through **IntensityLadder.presentationMatrix** (Json 4 × 7, used when `presentation`), anchored by `IntensityLadder.exposureAnchors` / `IntensityAct.exposureAnchors` (4 texts). `IntensityActletGroup.isRegion` (2026-12-04) — the Region: several of its actlets on one photo, the highest counting (not one per photo like other groups).
- **IntensityActlet** (2026-11-29) — a refinement (0) or bonus of one act: actId (cascade), name (unique per act), description, `points` (0.5 steps, negative too), groupId → **IntensityActletGroup** (actId, name; at most one of a group per photo; SetNull), sortOrder, `notWithMan` (2026-12-02: a side no woman takes with a man — giving Cunnilingus; the picker then sets the other side). **IntensityActletTag** (actletId, tagDefinitionId; both cascade) — tags it implies for search, never written to photos.
  **ContributionActActlet** (contributionActId, actletId) — an actlet ticked on a person's act in a session (cascade both). **ContributionActMediaActlet** (contributionActId, mediaItemId, actletId) — an evidence photo shows the act with the actlet; composite FK onto ContributionActMedia (cascade), so unlinking the photo takes the mark.

---

## Views & SQL functions

| Object | Type | What it does | Refresh trigger |
|---|---|---|---|
| `v_person_list` | view | List page rows: commonAlias, birthAlias, currentAge, careerStartAge, activeBodyMarkCount, setCount | live |
| `v_person_work_history` | view | Person × Set joins with ageAtRelease | live |
| `v_person_body_events` | view | UNION of body mark / modification / procedure events with ageAtEvent | live |
| `mv_dashboard_stats` | mv | Entity counts | `refreshDashboardStats()` on bulk ops |
| `mv_person_affiliations` | mv | Person → label set counts | `refreshPersonAffiliations()` |
| `PersonCurrentState` | table (cache) | Folded current physical state per person | `app_recompute_person_current_state(p_id?)` in every fold-input tx |
| `compute_age_at(birth, prec, evt, prec)` | function | Returns text with `~` prefix for imprecise ages | — |
| `app_recompute_person_current_state(p_id?)` | function | Canonical SQL fold (mirrors `foldScalarDeltas` TS) | called by services |

---

## Temporal uncertainty

Every date field carries a precision and (where applicable) a modifier:

- **DatePrecision**: `UNKNOWN` / `YEAR` / `MONTH` / `DAY`. Convention:
  `UNKNOWN` → date is null; `YEAR` → `YYYY-01-01`; `MONTH` → `YYYY-MM-01`;
  `DAY` → exact date.
- **DateModifier**: `EXACT` / `APPROXIMATE` / `ESTIMATED` / `BEFORE` /
  `AFTER`. Display via `getModifierSymbol()` → `""`, `"~"`, `"est."`,
  `"before "`, `"after "`.

Fields with both: `birthdate`, `activeFrom`, `retiredAt`, `Era.date`,
`ScalarDelta.date`, `BodyMarkEvent.date`, `BodyModificationEvent.date`,
`CosmeticProcedureEvent.date`, `DigitalIdentityEvent.date`,
`InterestEvent.date`, `Session.date`,
`Set.releaseDate`, `PersonAward.date`, `RelationshipEvent.date`,
`PersonEducation.startDate`/`endDate`.

Plausibility rules (soft, never block saves) live in
`src/lib/services/plausibility-service.ts`. Surfaced on the Overview "Data
Quality" card.

---

## Delete model

**Hard-delete only.** No `deletedAt` columns anywhere. Cascade helpers in
`src/lib/services/cascade-helpers.ts` orchestrate the FK chains in a single
`$transaction` (e.g. `cascadeDeleteSet`, `cascadeDeleteSession`,
`cascadeDeleteEra`). Every cascade helper takes a
`TxClient` and is composable.

---

## Where to look next

- `prisma/schema.prisma` — every field, type, default, index, FK.
- `CONTEXT.md` — domain glossary.
- `docs/adr/0001`–`0004` — design decisions for Era/Delta/Event/Fold/Cache
  and Era-linked participation.
- `docs/temporal-model-migration-plan.md` — phases A–F, history of the
  redesign.
- `docs/architecture.md` — system map (routes, services, actions, data
  flows, invariants).

## Intensity spheres (ADR-0036 round 6, S1 2026-12-07)

Built next to the scenario/act model (which stays until the migration):

- **Catalogue:** `IntensityStrand` (sphere `DISPLAY | USE | SEXUAL | ABUSE`, kind `STEPS | OPENINGS | PLACES`, matrix 4×7 with its default pair `defaultExposure` / `defaultDetails` (Clear × M = 1 / 3 until chosen), role-schema limits) → `IntensityStep` (code, name, `valueSelf / valueReceives / valueGives` — null = role absent —, `manBonus`, `bothAllowed`, `needsOthers`, `IntensitySphereBoundary`) · `IntensityModifier` (TOGGLE / ONE / MULTI, `load`, `giverOnly`, `perPerson`, `stepIds` — empty = all, `conditions` Json — option / opening / man, all must hold (2026-12-08), `required`) → `IntensityModifierOption` (`points`, `pointsGiver`, `pointsReceiver`, `pointsGiverMan`, `needsMen`; implied tags `IntensityModifierOptionTag`) · `IntensityFilling` (load points) · `IntensityPreset` (name, aliases, strand, step, payload, people limits) · **contact model** (2026-12-09, building): `IntensitySite` = the **port** of the scene-description model (owner WOMAN/MAN/BOTH, `opening` for loads, `area` = body area Head / Upper body / Pelvis / Limbs, `closeness` NONE / INTIMATE / GENITAL — drives the Nähe rule, `depthReach[]` shallow first, `fluids[]`; S1 2026-12-14; `focusPoints` — its value as the photo's focus, null = "?", S2c) × `IntensityAction` (`fills`, `instruments`, `familyId` → `IntensityActionFamily` (name, description, `rule` SHOW / CONTACT / INSERT / MANIPULATE / FLUID / AUDIENCE / NONE — what the code derives; `details[]` — what a sentence's "+" menus offer, 2026-12-15; a verb's `detailsOn[]` / `detailsOff[]` switch single ones), `manners[]`) via `IntensitySiteAction` (receiving: points, pointsGiver) and `IntensitySiteMeans` (the port does the action as a means, `sizes[]`, no points) · `IntensityActionExtraGroup` → `IntensityActionExtraOption` (points, pointsGiver; `siteIds`, `withWhat`, `stepIds` — only at these steps of the derived act, S2c) · `IntensityMood` (name, description — a frame per woman, S2c 2026-12-14) → `IntensityMoodPoints` (per strand: `points` null = "?", `stepIds`) · `IntensityPlayedRole` (sideA / sideB, `leads` A/B — a played role pair, value 0, S2a) · `IntensitySentenceName` (S4b 2026-12-15: a name as a pattern on the canonical sentence — `actionId`, `fromSiteIds`, `sizes`, `object`, `toSiteIds`, `leads`, `otherPerson`, `depth`, `gradeStepIds` (solo names, 2026-12-15); aliases; list order; no points) · `IntensityAction.inverseOfId` / `inverseAtSiteIds` / `inverseDepth` (a verb told from the other side) · `IntensityPose` (2026-12-15: an industry pose name, `tagIds` of the posture tag groups — one of within a group, all groups; no points) · **scene description** (S2a 2026-12-14, empty until the switch): `SessionScene` (session, `number` — 1 = the default, made on need, `name`, `publicId`) → `SceneAbsent` (woman or M-position), `ScenePlayed` (role pair, A and B as woman or M-position), `SceneMood` (woman → mood), `SceneAssignment` (photo → Szene; none = Szene 1); `Session.scenePublicId` (the public frame by default); `PhotoDescription` (the Bildbeschreibung — of a photo `mediaItemId` or of a Szene `sceneId`, one of the two; focus woman · port, `exposure` / `details` / `exposureChecked`, `publicId`, `templateId`, `anchors[]`, `sitsOff[]`, `stale`) → `DescriptionPerson` (woman or M-position: `aroused`, `visibleSigns`, `moodId`, `abuseStepId`) and `DescriptionSentence` (from woman / M-position / `fromSomeone` / nobody + means port `fromSiteId`, `objectId`, `size`, `fluid` → to woman / M-position + port `toSiteId`; `actionId`, `leads` SOURCE/TARGET/BOTH, `depth`, `manners[]`, `result`, `gradeStepId`, `extraOptionIds`, `sits`) · `PhotoAct.descriptionId` (a derived cache row) · `PhotoActContact` (actor / target = contribution or M-position, site, action, object or instrument, extra option ids) · `PhotoAct.inTurn` · `IntensityStrand.usesContacts` · Setting `intensity-connection-bonus` · `IntensityObjectGroup` (`parentId` — a tree up to 3 levels, 2026-12-08) → `IntensityObject` → `IntensityObjectExample` (2026-12-08: up to 3 own photos with a square crop, first = picture; cascade with the object and the photo; not in the transfer) · `IntensityExtraSphereOff`.
- **Ratings:** `PhotoAct` (session, photo?, strand, step?, exposure, details, abuse frame step + dehumanising, mouthDeep, isAnchor) → `PhotoActParticipant` (contribution, role `SELF | RECEIVES | GIVES | BOTH`, place step) → `PhotoActParticipantOption` · `PhotoActMan` (M-position) · `PhotoActOption` · `PhotoActFill` (opening `PUSSY | ANUS | MOUTH`, man position or filling). Cascades with the session, the photo and the contribution; catalogue references are RESTRICT.
- `PersonIntensityExtra.reason` (intensity traits of the person).

**Value cache (ADR-0036 round 6, S5, 2026-12-07):** `PhotoActParticipant.value` (Float?) — her value of the act,
written by `recomputeSphereValues` from the TS value; read by filters, set cards, rated and peaks when the Setting
`intensity-model` is `spheres`.


## Scale calibration (2026-12-20, building)

The intensity scale's boundaries placed by perceived load instead of by feel (study: the Intensitätsskala-Studie artifact).
Each boundary is described by a **profile** over consequence attributes; paired comparisons ("which weighs heavier for a
model, and how much") give the weights of the attributes' levels (Bradley-Terry) and the boundaries' values, anchored at
0 and Control 10. Distances come from the fit, never from the level ordinal.

- `ScaleVersion` (`name` unique, `isCurrent`, `frozenAt` — set at the first judgment; afterwards the version is
  immutable, a change is a new version) → `ScaleAttribute` (`key` E M I S U G X W A D O, `name`, unique per version) →
  `ScaleLevel` (`ordinal` 0…n unique per attribute, `name`).
- `ScaleProfile` (`kind` BOUNDARY / ANCHOR / SYNTHETIC; `boundaryId` → `IntensitySphereBoundary` (SetNull) — a boundary
  may have several, Body protection: O2 and K2; `referenceTemplateId` → `DescriptionTemplate` (SetNull), `label`,
  `vignette`, `priorValue` / `priorRationale` — the literature-based prior behind the recommendation, 2026-12-20) →
  `ScaleProfileLevel` (profile × attribute → level; a missing attribute = "–", counts as 0; the level must
  belong to the attribute — checked in code).
- `ScaleJudgment` (`round` 1 boundaries · 2 partial profiles · 3 anchors and repeats; left / right profile, `choice`
  −1 / 0 / 1, `strength` 0 barely · 1 clearly · 2 much, `ms`, `repeatOfId` for test-retest, `recommendedChoice` /
  `recommendedStrength` — the recommendation shown when answering).
- `ScaleFit` (`method`, `judgmentCount`, `result` Json — values, level weights, consistency, rarity check); immutable,
  taking values into the catalogue names the fit.
- `ScaleJudgmentRevision` (2026-12-20: an answer changed to resolve a contradiction — `oldChoice` / `oldStrength`,
  `newChoice` / `newStrength`, `reason` CYCLE · REPEAT · STRENGTH; cascades with the judgment) · `ScaleIssueAccepted`
  (a contradiction kept as intended: `kind`, `key`, unique per version).
- v2 (2026-12-21): `ScaleAttribute.nominal` — categories without an order (H attitude): each level its own weight, no
  level dominates another. `ScaleProfile.kind` **PLACED** — a profile the user places on the ruler: a real photo
  (`mediaItemId`, `contributionId` = the woman on it; both SetNull) or a vignette; its levels are prefilled from the
  description and corrected by the user. `ScaleRating` (`profileId`, `value` 0 … 10 in tenths, `repeatOfId` for
  test-retest, `ms`) — the value set on the ruler; the fit reads it like a weighted anchor.
- `ScaleLevelExample` (2026-12-22: `levelId` → `ScaleLevel`, `profileId` → `ScaleProfile`, both Cascade; `anchor`
  G1 · G2 · G3 for VP, A1 · A2 for VA — `src/lib/scale-anchors.ts`; unique per level × anchor × profile) — a placed
  photo as the example of an opening stage 1–3 for one anatomy anchor; at most two per stage and anchor, one anchor per
  photo and axis, dropped when the photo's stage changes (service).
- Sort by axis (2026-12-28, migration `20261229090000_scale_sort_by_axis`): `ScaleLevel.target` (Int?, the bucket's
  target count, null = 5) · `ScaleProfileLevel.byRule` (Boolean, default false — set by a rule of
  `src/lib/scale-rules.ts`, not by the user). Since then a level of 0 the user sets is stored as a row: no row = not set.
- Everything inside the calibration cascades with its version.

## Scene description (ADR-0044, 2026-12-14/15)

- **Source:** `PhotoDescription` (session, photo? or Szene, focus, exposure, details, exposureChecked, public, `templateId` → `DescriptionTemplate`, anchors, sitsOff, stale) → `DescriptionPerson` (woman / man: aroused, visibleSigns, mood, abuse step, markIds, marksOff) and `DescriptionSentence` (from person / someone / nobody, means port, object, size, fluid, to person, port, action, leads, depth, manners, result, grade step, extra options, sits).
- **Cache:** `PhotoAct.descriptionId` / `templateId` (the derived acts; `presetId` only on the old model's), `PhotoActParticipant` aroused / moodId / markIds, `PhotoAct` focus / publicId.
- **Szenen:** `SessionScene` (number, name, publicId) → `SceneAbsent`, `ScenePlayed`, `SceneMood`, `SceneMark`, `SceneAssignment` (photo → Szene; none = Szene 1); `Session.scenePublicId`.
- **Catalogue:** `IntensitySite` (ports: closeness, opening, depthReach, depthPoints, depthAnchor, fluids, focusPoints, `side` LEFT | RIGHT | BOTTOM — its place on the person's block in the node view, layout only), `IntensitySiteAction` (takes, points), `IntensitySiteMeans` (does, sizes), `IntensityActionFamily` (rule incl. CONTROL, details), `IntensityAction` (family, manners, inverse, details on/off, `bringsAbuseStepId`), `IntensitySentenceName`, `IntensityPose`, `IntensityMood` → `IntensityMoodPoints`, `IntensityMark` (`bringsAbuseStepId`) → `IntensityMarkPoints`, `IntensityPlayedRole`, `DescriptionTemplate` (draft, targets, tagIds, presetId); references in Setting `description-template-values`; the model in Setting `intensity-model` = `description`.
