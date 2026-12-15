# Pulseboard

Pulseboard tracks people in art/creative production — their profiles, work history, inter-personal connections, and how their attributes develop over time.

## Language

### People & temporal model

**Person**:
The real human being. Owns only **core identity fields** that are structurally wired into the rest of the system — date of birth (the temporal floor, used by every age computation and as the fold's baseline anchor) and system identifiers. All other attributes — eye color, height, hair color, weight, build, body marks, etc. — live in the catalog-driven changing-attribute system regardless of how often they actually change.
_Avoid_: model, talent, subject (when the Person entity is meant).
_Migration in flight_: `Person.eyeColor` and `Person.height` are slated to move off the Person row into the delta spine — they were modeled as static columns historically but conceptually belong in the catalog. The schema still carries them as columns today.

**ICG-ID** (`Person.icgId`, unique + mandatory; also `Contact.icgId`, optional):
The canonical person key, and the **only** thing the import matcher matches on — exact, never fuzzy. Two kinds share one shape (ADR-0026):
- **External ICG-ID** (`XX-NN<S>`, e.g. `CX-82HO`) — mirrors an outside database, so it is a free guaranteed-unique join key. Every imported ID is one of these.
- **Self-assigned ICG-ID** (`XX-NN@RRR`, e.g. `JD-95@K7R`) — minted here for a person **absent from the external database**, marked by a reserved `@`. Because that database only ever emits `[A-Z0-9]`, the two namespaces are provably disjoint: no ID it can issue in future can collide with one minted here.

Prefix = initials of the first two words of the common name (`X` for a missing second word); digits = last two of the birth year, `00` when unknown. Both are **minted once from what was known at first sighting and never re-derived** — `AX-0025` belongs to Anna-Leah (b. 1985) and `CX-00L3` to Katya Clover (renamed since). Origin is read off the ID, never stored, so replacing a minted ID with the real external one moves the person between buckets automatically.
_Avoid_: "generated ICG-ID" for the self-assigned kind (every ICG-ID is generated somewhere — the distinction is *by whom*); treating `@` as decorative; deriving a birth year from an existing ID (the `00` sentinel persists after the year is learned).

**Era** (code model & DB table: `Era`):
A **phase** of a Person's development. Eras are **emergent**, not pre-planned — the user records changes first, and Eras are named retrospectively as labels for clusters of related changes ("2019 — went blonde, added sleeve tattoo"). Two states:
- **Draft** — auto-assigned by the system from incoming deltas (clustered by date proximity). Membership is **non-sticky**: editing a delta's date may re-cluster it into a different draft Era.
- **Curated** — the user has named it (promoting a draft, or creating one explicitly). Membership is **sticky**: editing a delta's date does not move it out of a curated Era.

An Era's temporal extent is the auto-derived range of its members' dates, so Eras *can overlap*; overlap is allowed but flagged for manual tidy-up. Eras form the sequence shown on the Person's development timeline.
_Avoid_: "Persona" (the legacy code-model name — fully replaced in May 2026); "change-point" (an Era is a span, not a single instant).
_Synonym_: Phase.

**Draft era** (revised 2026-05-23):
An Era auto-created from one or more deltas (record-a-change, quick edit, import) and not yet named/curated. Differs from a curated Era in two ways: (1) no user-given name, and (2) **non-sticky** membership — date corrections on its deltas re-cluster freely. Promotion to a curated Era happens when the user names it; from that moment sticky membership applies.

**Baseline**:
The first Era for a Person — "time zero". It holds the **starting value of every changing attribute** (the values formerly called "natural" hair color, breast size, etc.); the fold begins here. Exactly one per Person, auto-created, cannot be deleted. It carries **no date of its own** — it is always folded first by virtue of being the baseline; wherever a concrete date is needed (timeline edge, point-in-time fold) the Person's birthdate is used. `Person` itself carries only truly-static attributes (date of birth, eye color, height).

Baseline values are **best-guess**, not verified. Import-fed observations land on baseline by default — accepting the risk of mis-attribution for persons who have changed since the source observation, in exchange for a populated profile. Mis-attribution is corrected by **manual curation** when the user notices. The one exception is the **source-explicit-status** carve-out: when the import file itself signals a non-natural state (e.g. `breastDescription="enhanced or fake"`), the value does *not* go to baseline — it routes to a separate undated-changes Era with the appropriate `cause`. If no separate natural value is available in that case, baseline simply has no entry for that attribute and is surfaced as **unknown** so the gap can be searched and filled later. See ADR-0008.

**Static attribute** (revised 2026-05-23):
Static-ness is a **policy on the attribute definition**, not a storage location. Every catalog attribute carries a **mutability policy** that drives its UI and validation: a "never changes" attribute (eye color) is shown with inline edit and warns if a second value is filed; a "volatile" attribute (weight) leads with the record-a-change affordance. Storage is uniform across all of them — one delta stream, with truly-static values stored as a single delta at Baseline. The only fields exempt are the **core identity fields** on **Person** itself (date of birth, system identifiers), which exist for *system* reasons, not because they "don't change much".

**Mutability policy** (added 2026-05-23):
Three levels, attached to each scalar attribute definition. Drives UI affordance + validation only — never modifies stored history. Reclassification (e.g. `RARELY_CHANGES → VOLATILE`) takes effect immediately for new authoring and leaves existing deltas untouched.
- `ALWAYS_STATIC` — UI: inline edit only, no record-a-change affordance. Validation: soft warning if a second non-baseline delta is filed. *Examples: handedness, eye color, Brushfield spots.*
- `RARELY_CHANGES` — UI: inline edit plus record-a-change in a secondary menu. No validation warnings. *Examples: build, face shape, inseam, hair pattern.*
- `VOLATILE` — UI: record-a-change is the primary affordance; current value plus trend shown alongside. No validation warnings. *Examples: weight, hair color, hair length, body fat.*

**Changing attribute**:
A Person attribute that develops over time. Two kinds:
- **Identity-bearing** — a specific object you edit over its lifetime (a particular tattoo, piercing). Modelled as a persistent parent record plus an **Event** log.
- **Identity-less (scalar)** — a value that simply differs over time, with no object identity of its own (weight, hair color, build). Modelled as **scalar deltas**, each targeting an **Attribute definition**.

**Delta**:
A single, independently-dated recorded change to one changing attribute, relative to the state immediately before it. Every delta — whether an **Event** on an identity-bearing attribute or a **scalar delta** — has the uniform shape *(Era, what it targets, value, its own date)*. The current state of a Person is the **fold** of the Baseline plus every delta in chronological order. In the UI a delta is surfaced to the user as a **Change** ("Tattoo added", "Hair → Blonde").

**Event**:
One delta in the lifecycle of an identity-bearing changing attribute (`added` / `modified` / `removed`). Whether the attribute is present *now* is derived from its last Event by date — there are no separate validity-interval fields.

**Attribute definition**:
A catalog entry (admin-configurable) describing one trackable scalar attribute — its name, value type (numeric, single-select, etc.), unit, and allowed values. Every scalar delta targets an Attribute definition; the catalog is the single registry of what scalar attributes exist.

**Attribute status** (revised 2026-06-19, ADR-0018):
A *derived* property of a changing attribute — `NATURAL`, `ENHANCED`, `REDUCED`, or `RESTORED`. Derived from the **change-kind** stored per delta in `cause` (`NATURAL` / `AUGMENTATION` / `REDUCTION` / `REVERSAL` / `OTHER`; legacy `SURGICAL` survives for body events) via the Fold:
- `NATURAL` — no surgical-kind delta in the attribute's history.
- `ENHANCED` — the winning delta is `AUGMENTATION` (or legacy `SURGICAL`).
- `REDUCED` — the winning delta is `REDUCTION`.
- `RESTORED` — the winning delta is `REVERSAL` (explant), or a surgical kind exists in history but a later natural delta overrode it.

Change-kind is a **per-attribute** property (PROV/CQRS/EMR: semantics belong on the specific change, not the change-set). It is authored via an **inline "Kind" picker** on the status-bearing field (breast size), never a change-set-wide control, and applies only to that delta — never bled onto unrelated attributes.

Cached per attribute in `PersonCurrentState.attributeStatuses` for query (filter: "all persons with reduced breast status"). Hero/grid display: `NATURAL` renders as plain value; the others render as `B (Natural) → D (Enhanced)` / `D (Natural) → B (Reduced)` with a status label per value pill.

**Status is gated by `PhysicalAttributeDefinition.statusBearing`** (Boolean, default `FALSE`). The status vocabulary only makes semantic sense for attributes that can be surgically altered (breast size; potentially face attrs). For non-status-bearing attrs (weight, hair color, build, all body measurements, etc.) the UI surfaces — Pattern Y, status sub-filter in the sidebar, the inline Kind picker — are hidden. The `cause` column on `ScalarDelta` and the fold-derived `attributeStatuses` cache column remain populated uniformly; gating is a UI/UX policy, not a data constraint (same pattern as `mutability` per ADR-0005). See `docs/adr/0007` + `docs/adr/0018` and `project_status_bearing_eligibility.md`.

_Historical note_: until 2026-05-24, status was derived from the presence of a `CosmeticProcedure` record targeting the attribute. ADR-0007 dropped the `CosmeticProcedure` entity and moved causation onto the delta itself.

**Fold**:
The computation that replays Baseline + every delta — gathered across all Eras and **sorted by each delta's own date**, ignoring Era boundaries — to produce a Person's **current state** (or their state at any chosen point in time, via an `asOf` cut-off).

**Current state**:
The result of the Fold as of *now* — a Person's present hair color, weight, active body marks, etc. It is a derived value, never authored directly; it is served from a per-person cache kept correct within each mutation's transaction.

**Era-linked participation**:
A person's participation in a shoot (`SessionContribution`) optionally references the **Era** the person was in at that time. This anchors their *appearance at the shoot* — the Fold computed `asOf` that Era — and lets an Era list the sessions and sets that occurred during it.

### Production & publication (added 2026-06-23)

The ladder runs **Channel → Label → Network**, and it separates **production** (where media is *generated*) from **publication** (where media is *released*). The pivot fact: **a Session produces; a Set publishes.**

**Session** (code model & DB table: `Session`):
The **production unit** — one shoot, a point in space and time, which *owns* the media generated there. Production-level. Ties to its **Producer** — exactly **one** producing Label — via `Session.labelId` (singular; **there is no co-production**). A session's media can be published many different ways (see **Set**).
_Snapshot semantics (2026-07-04):_ `Session.labelId` is **seeded** from the channel's owning Label when the session is generated (the bottom-up set→channel→session flow), then becomes an **independent, hand-correctable production fact**. It is a snapshot, not a live reference — re-pointing the channel's owner later (see **Label**) does **not** rewrite it.

**Producer vs Publisher** (added 2026-07-04):
Two orthogonal axes, deliberately not synced:
- **Producer** — *who made it.* The Session's single Label (`Session.labelId`). Production truth.
- **Publisher** — *who released it, and where.* Reached from the Set via its Channel's current owner (`Set → Channel → Channel.labelId`); **derived, never stored on the Set**.
In the normal case they coincide (the set is published through a channel owned by its producer). When they **diverge** — a producer's session published through *another* Label's channel — that is **cross-label publication** (a publication/licensing fact), surfaced as **"Produced by X · Published via Y"**. It is **never** modelled as co-production; the two labels stay truthfully separate (producer via the session, publisher via the channel).
_Avoid_: "co-production" (retired — there is one producer per session); fabricating a production link to represent a cross-label *publication*.
_Retired:_ `SetLabelEvidence` — a set's labels are fully derivable (producer via session, publisher via channel), so the soft Set→Label evidence table is no longer used.

**Staged set vs. Set — who owns what after promotion** (sharpened 2026-08-10):
Two records, deliberately. A **StagingSet** is the import's receipt and the work item: what the source delivered (raw participants, `externalId`, batch/item provenance, duplicate flags), alive until promoted or skipped. A **Set** is the curated record. **Promotion moves ownership**: the cast becomes `SetParticipant` (via sessions), and the **archive link moves from the StagingSet to the Set** — `StagingSet.promotedSetId` is all that ties them afterwards. So decisions before promotion belong in the staged-sets browser, and everything after belongs on the Set. A promoted row in that browser is a receipt with a link: it may *name* a waiting archive suggestion, but it does not act on it.
_Avoid_: reading a promoted staging set's archive state from its own `archiveLinks` (they are empty — that is how a HIGH-confidence suggestion came to display as "not in archive"); offering the same write in both places.

**Cover art vs. photo; the cover** (ADR-0040, 2026-11-18): every file is a **photo** or **cover art**
(`MediaItem.role`). Cover art is the publisher's cover — a different kind of picture from the set's own —
and stays out of the photos (grid, counts, showcases, filters, pickers) unless let in (`artInPhotos`).
**The cover** is a pointer and may be either: cover art, or a photo picked when a set has none (it stays a
photo).

**Publisher cover vs. stand-in cover** (sharpened 2026-08-16, ADR-0031):
Promotion carries the staged set's cover into the Set, but two unlike images come down that one path. A **publisher cover** came with the import: cover art, a *different photograph* from anything in the set, and the picture the transfer exists to preserve. A **stand-in** is the 512 px thumbnail the app made of a folder's own image so a set developed from an orphan folder shows something; once the folder is uploaded, the same picture is in the set at full size. Only a stand-in is provisional (`Set.coverIsProvisional`) — it holds the cover slot until a real image of the set arrives, then steps aside. Origin decides this, and origin is a fact in the data (the `archive/` vs `staging/` key), never a guess from the image's size.
_Avoid_: calling every transferred cover a duplicate — measured on xpulse, the nearest set image is 14–19 bits away in dHash, where the same picture scores 0–6; letting an upload displace a cover somebody chose.

**Set** (code model & DB table: `Set`):
A **publication** — a *packaged subset* of a Session's media, released via **one Channel** on a publication date. **Publication-level, not production-level.** One Session → many Sets: different subsets on different dates, subsets via different channels of the same label, or *the same subset* via different channels. Carries its publication Channel as a hard FK (`Set.channelId`). Because the underlying media is owned by the Session, two Sets publishing the same subset are two *publications* of **one** body of production media — not duplicated media.
_Avoid_: treating a Set as the production object (that is the Session); equating "two channel releases of the same shoot" with "two productions".

**Channel** (code model & DB table: `Channel`):
A **publication frontend** — the distribution site/imprint a Set is *released through*, named at the source platform's granularity (HANDSONHARDCORE, DDFBusty). Fine-grained, **publication truth**, and the only attribution that comes free from import files. Crucially it is **the one hard, leaf-resolvable signal**: coming up from the published media, the Channel is the *first* thing known (the first entry and first sort key). One Channel is *part of* one Label.
_Avoid_: "label"/"studio"/"producer" (those are the Label) — a Channel is a storefront, not a maker.

**Label** (code model & DB table: `Label`):
The **production entity** — the studio/brand whose Sessions generate the media (DDF), grouping the Channels it publishes through. **Emergent, like an Era**: a brand-new Channel **spawns a stub Label** (1:1, provisional — the analogue of a *draft* Era), and channel↔label groupings are **discovered over time**; consolidating several Channels under one Label is the analogue of **promoting a draft Era to a curated one**. This single mechanism covers both "new channel = its own umbrella" (early) and "many channels = one umbrella" (mature).
_Lifecycle (2026-07-04):_ a Label is referenced by two independent things — the **channels it owns** *and* the **sessions it produces** (`Session.labelId`, a snapshot that outlives any channel re-assignment). It is deletable only when **both** are zero; an emergent stub retires only when fully unreferenced, not merely when it loses its last channel. Re-pointing a channel's owner (`Channel.labelId`) never auto-deletes the old Label and never rewrites past sessions — it may **offer** to re-point sessions still holding the old *inherited* label (`session.labelId == oldChannelLabelId`), a correction-vs-history choice (the analogue of the alias rename/branch guard).
_Avoid_: "channel" (that is the publication frontend); "network" (the tier above).

**Network** (code model & DB table: `Network`):
A grouping **above Labels** — a parent running several topic-specialised Labels, or a collaboration between Labels. Pure grouping for browsing/affiliation.
_Avoid_: using "Network" for person-to-person ties — those are **Connections** (see below). The person detail tab is "Connections", not "Network".

### Connections & relationships (added 2026-06-28)

**Contact** (code model `Contact`; DB table `PersonRef` via `@@map`):
A person **mentioned but not yet curated** as a full `Person` — the "ghost" register. Carries a name, optional thumbnail, and an **optional unique ICG-ID** (import co-models have one; a non-industry personal contact, e.g. a sister, may be name-only). Mentions (import co-models, staged-set participants) resolve to a Contact; when a `Person` later appears with the contact's ICG-ID its edges **repoint and the contact is retired** (`reconcileContacts`, keyed by exact ICG-ID — never fuzzy). Keeps the curated `Person` space industry-only despite high mention volume. A Contact is also what an **unresolved set credit holds on to**: promoting a set whose participant has a known ICG-ID but no curated Person points the credit at the Contact rather than degrading it to a bare name — so the unique key survives promotion and the credit repoints by itself once the Person exists. A Contact is never a **participant**: it carries no career, so it produces no `SessionContribution` and no `SetParticipant` — it is what an unresolved *credit* points at, not what a set's cast is made of.
_Avoid_: the word **"Reference"** for this (collides with the **Reference Session**); "stub person" / treating a Contact as a `Person`; "candidate" (that means a duplicate/archive match). The DB table keeps its legacy name `PersonRef` (mapped) — that's storage, not the domain term.

**Connection** (the person detail **tab**; data spans three sources):
How a Person relates to others. Three distinct kinds, deliberately modelled apart (UI tab sections: **Personal relationships** / **Worked with** / **Mentioned**):
- **Held co-occurrence** (UI: "Worked with") — people who actually share a **Set** with the subject, **proven by the set**: promoted Sets (`SetParticipant`) **and** not-yet-promoted staged Sets (`StagingSet.participantIcgIds`, resolved to Persons). **Computed** live (not stored), ranked by shared-set count.
- **Claimed collaboration** (UI: "Mentioned"; code model & DB table: `ClaimedCollaboration`): a **stored "worked-with" assertion** from an import co-model list (subject Person → a Person or a Contact), surviving even when no set proves it. On the tab it is **deduped by counterpart and excludes anyone already shown under "Worked with"** (a set-proven partner is not also "Mentioned").
- **Relationship** (UI: "Personal relationships"; code model & DB table: `PersonRelationship`): a **hand-asserted, curated** personal/professional tie (sister, spouse, mentor), typed by a `RelationshipRole`.
_Avoid_: storing co-occurrence as rows (it's derived); folding claims into curated Relationships; showing a set-proven partner as merely "Mentioned".

**Relationship role** (code model & DB table: `RelationshipRole`):
The controlled vocabulary for curated Relationships: `name`, `inverseName`, `isSymmetric`, `category`. The role is stored once on the directed edge (`personId → toPerson`/`toRef`); the **inverse** renders on the counterpart's page (Parent↔Child, Sibling↔Sibling, Mentor↔Mentee). Time-bound via `RelationshipEvent`.

**Evidence vs. hard link** (production attribution is soft, with one denormalized owner):
Publication is hard-wired onto the Set (`Set.channelId`); **production grouping is softer**. A Channel's **owning Label** is the denormalized FK **`Channel.labelId`** (ADR-0020) — the deterministic owner used by archive matching, dedup, and the set-merge guard. Behind it, `ChannelLabelMap` (M:N, `confidence`) is the full channel↔label association table (owner row at conf 1.0 + any secondary/cross-label evidence); the only *hard* production link is `Session.labelId` (singular Producer). There is no hard `Set.labelId` — a Set's **Producer** is reached via its Session (`Session.labelId`) and its **Publisher** via its Channel's owner FK (see **Producer vs Publisher**). `SetLabelEvidence` is **retired** (ADR-0025) — the set's labels are fully derivable, so the soft Set→Label table is no longer used.

### Credits & contributors (added 2026-06-24)

**Credit** (code model & DB table: `SetCreditRaw`):
A single raw name credited on a **Set**, as it appears in the source, optionally carrying a **role**. A credit is *resolved* to exactly one of two contributor **kinds** — a **Person** (on-camera) or an **Artist** (behind-camera) — or left unresolved / ignored. The credit list is the per-set record of who was involved.

**On-camera / behind-camera split** (the contributor-kind rule):
Roles live in two groups that determine the contributor *kind*, **by design**:
- **On-Camera** (e.g. `model`) → resolves to a **Person** — the deep, fully-tracked subject (date-of-birth floor, Eras, delta-fold, appearance, body map, work history).
- **Behind-Camera** (e.g. `photographer`) → resolves to an **Artist** — a deliberately **lightweight** contributor. Behind-camera creators are **never** tracked with the depth of on-camera subjects; the separation is intentional.
_Avoid_: treating "photographer" as a Person role — a behind-camera credit is an **Artist**, a different entity kind.

**Artist** (code model & DB table: `Artist`):
A lightweight behind-camera **contributor** — name, nationality, bio — credited on Sets via `SetCreditRaw.resolvedArtistId`. **Not a Person**: it carries none of the temporal/appearance machinery (no DOB floor, Eras, deltas, body features). Has its own browse/profile surface (`/artists`) with a credit-derived career view.
_Avoid_: "model" / "performer" / "subject" (those are on-camera Persons); folding Artist into Person.

**Contribution** (code model & DB table: `SessionContribution`) / **Participant** (`SetParticipant`):
The link of an **on-camera Person** to a **Session** (one shoot) / **Set**, with a role. Created when a credit resolves to a Person; `SetParticipant` is the derived per-set cache. Optionally carries the **Era** the person was in at the shoot (appearance-at-shoot) — meaningful only for Persons. Behind-camera Artists are credited on the Set, not stored here.
_Note_: `SetParticipant` deliberately carries **no** alias — the name a person appeared under is **evidence** on the Credit, read from `set.creditsRaw`, never from this cache (ADR-0024).

### Aliases in sets (added 2026-07-03, ADR-0024)

**Alias** (code model & DB table: `PersonAlias`; channel scoping: `PersonAliasChannel`):
A name a Person is known by — the **registry truth**. Stage names live here (not "Persona" — that's an Era). An alias is **channel-scoped**: `PersonAliasChannel` records that "Wiska = Mila **on channel X**", with `isPrimary` marking the default when a channel carries several. Multiple aliases per (person, channel) is **normal**. One alias is flagged `isCommon` — the common name every view leads with.
_Avoid_: treating the alias-in-a-set as the truth (the set is *evidence*); "Persona"/"stage identity" for the temporal concept (that's an **Era**).

**Used-name / credited-as** (per-set **evidence**; `SetCreditRaw.rawName` + `SetCreditRaw.resolvedAliasId`):
The name a person appeared under **in one specific set** — the IMDb "(as …)" fact. The frozen `rawName` is the observed string; `resolvedAlias` is the pin to a registry Alias. Display precedence: pinned alias's current name → raw string → nothing; never derived from the channel mapping (evidence-only). Surfaced as the hero "as: …" line, the credits panel, and the person's career list.
_Avoid_: storing the used-name on `SetParticipant`; auto-painting an alias onto sets that recorded the common name.

**Alias promotion** (service `getAliasPromotionQueue` / `promoteAliasFromQueue`; dismissals: `AliasPromotionDismissal`):
Turning a captured **used-name** into a registered, channel-scoped **Alias**. The queue is **derived** from `SetCreditRaw` (not a stored candidate), corroborated by a set count; confirming creates the alias + channel link + back-fills the pins. Rejections are stored as a channel-scoped dismissal marker (mirrors the `ItemDeletionTombstone` pattern, ADR-0009).
_Avoid_: silent auto-promotion — the channel mapping is a **suggestion engine**, confirmation is mandatory (multi-person folder names are positional-unsafe).

### Imagery & alignment (added 2026-06-12)

**Alignment Template** (concept; code model & DB table: `MotifTemplate`):
A geometric recipe for standardised framing — target **keypoints** (frame fractions 0..1) + output aspect + bake long side (+ optional silhouette guide). Applied post-hoc: the user clicks the keypoints on a source photo, a Umeyama 2D similarity transform maps them to the targets, and the result is baked. Its sole job is **comparability** — make every image framed against it share the same visual impression. Generalises the original Motif/headshot mechanism. Binds to a **MediaCategory** (0:1). See ADR-0014.
_Historical note_: born as "Motif Template" tied to a profile `slot @unique`; the slot weld is retired and the recipe generalised to any locus category.

**Aligned image**:
A **baked pixel copy** (a `MediaItem` in the person's reference session) produced by applying an Alignment Template to a **source image**. A derived copy with decoupled identity that **retains provenance** (`sourceMediaItemId` + template + transform matrix) — re-bakeable and staleness-detectable, never an orphan and never a render-time transform. Identified by its alignment-template binding + provenance. Visibility is derived: hidden from the main raw photo gallery, shown in its category grid, the Details tab, and any Collection. See ADR-0013.
_Avoid_: "normalized image" (legacy code term — same thing); **"annotation"** (a *different* concept — see Flagged ambiguities).

**MediaCategoryGroup** vs **MediaCategory** (sharpened 2026-06-12):
A **Group** is a broad theme drawer (Physical Features, Body Marks, Poses, Profile) — purely organisational, **never** a unit of comparison. A **Category** is a **single comparable locus** (Eyes, "standing pose front", a headshot framing) — *the* unit of the cross-person grid, carrying **at most one** Alignment Template. Two kinds: **locus categories** (a single anatomical place — alignable, opt into a template) and **entity-collection categories** (`entityModel` set: Tattoos, Scars, Piercings — many distinct objects, template-less plain buckets). Multiplicity of framings within a theme lives at the **Group** level (many pose categories under one "Poses" group), never as multiple templates on one category.

**Profile category group** (planned, ADR-0016):
The person's **normalized framings** (Headshot, Half-body, Full-body, …) modelled as an ordinary MediaCategory group — *not* a separate "slot" mechanism. Categories hold **many** aligned images per person (like detail-loci); they show in the person browser and are Atlas-comparable. The **Headshot** category is a system, undeletable category and the **avatar source**. Supersedes the legacy 5 "profile slots" (`PersonMediaLink.usage=HEADSHOT` + `slot`, `MotifTemplate.slot`, `p-img0*` settings), which are retired on unification. _Avoid_: "slot" (the legacy term — it's a Profile category now).

**Representative**:
Per **(person, MediaCategory)**, the one aligned image displayed for that framing in the browser (`PersonMediaLink.isRepresentative`, ≤1 per person+category). Default when unmarked: the **most recent** image.

**Avatar** (revised by ADR-0016):
A person's ID-card picture, shown on cards and the hero. **Defined as the representative of the Headshot category** — not an independently-settable flag. Changing the avatar = changing the Headshot representative. (Retires `PersonMediaLink.isAvatar`.)

**Atlas**:
The automatic **cross-person comparison** surface (`/atlas`). Pick a locus category → see every person's Aligned image in that locus side by side. Generated from the alignment data, not curated. Distinct from a **Collection** (hand-curated) and from the per-person **Details tab** (one person's loci). _Avoid_: "Compare" / "Details" as the surface name — the latter collides with the Details tab.

**Comparison collection**:
A `MediaCollection` with `layout = SIDE_BY_SIDE` (named "Comparison" in the app since 2026-10-12). Its members are **Comparisons** (not photos), agnostic to whose/when. _Avoid_: "before/after collection" — that is one use case, not the type (the 2-photo reveal slider is still a before/after wipe). Serves both temporal (same person over time) and cross-person comparison. Era-linking is deferred polish.

**Comparison** (code model & DB table: `Comparison`, added 2026-06-13):
A curated, ordered group of **2…N member photos** that belong together — "the row of cells" you compare. It is a **member of exactly one** comparison collection (composition, not a reusable asset). Shown in its collection **as composed** (its cells side by side — no chosen cover) and opened in the comparison **viewer** like a photo (click-to-zoom, synced across cells or whole; ←/→; a reveal **slider** when there are exactly 2); composing (fit, focal, ⚓, order) is the viewer's **compose mode** (Edit). The analog is a Lightroom **stack** + a clinical **before/after** object. See ADR-0015. _Avoid_: "cover" (there is none — the tile is the composition itself); calling the flat photo list a comparison (that was the superseded first cut).

**Aspect-driver**:
The one Comparison member (user-chosen, default first, independent of everything else) whose width:height sets the **cell shape** for the whole comparison — the frame the others conform to.

**Fit mode** (`ComparisonFitMode`): how non-driver images sit in the governing-shaped cells. **`COVER`** (default) fills + crops to the cell with a per-cell **focal point** (`ComparisonItem.focalX/Y`); **`CONTAIN`** letterboxes the whole image (bars when shapes differ). COVER+focal is "alignment by hand"; CONTAIN is the escape hatch. See ADR-0015.

**Stitched comparison** (deferred):
A flattened single-JPEG **export** of a Comparison for **external** use. Not a `MediaItem` and not session-bound (a comparison can be cross-person/global, with no honest session); when built, an on-demand canvas stitch optionally cached as a raw object (`exportRef`, like `MotifTemplate.silhouetteRef`). Out of scope until the Comparison entity + viewer exist.

**Bake source** (added 2026-06-14):
Which resolution an Aligned image was sampled from. **Master-derived** (the default) bakes from the in-app `master_4000` — a proportional ≤4000px downscale of the original. **HD / original-sampled** bakes from the **archive original** (full resolution on disk). Same template, same keypoints, **same output size** (`bakeLongSide`) — the only difference is pixel density, so a template that zooms into a small locus (eyes) is sharp instead of soft. An Aligned image's bake source is a refinable attribute, not part of its identity. See ADR-0017.

**HD re-bake** (added 2026-06-14):
The operation that **replays** an Aligned image's existing alignment (same keypoints, recomputed transform) against the **archive original** and **overwrites it in place** — same `MediaItem` id, refreshed pixels, flipped to bake-source = original. A silent replay (no re-clicking — the master is a pure downscale, so the geometry is identical). **Deterministic + repeatable**, so no version history is kept (re-bake-from-master is the "revert"). Eligible only when the source traces to an archive file (`SetMediaItem → ArchiveLink → ArchiveFolder.fullPath` + `filename`, present on disk, higher-res than the master); reference-only-upload Aligned images are **ineligible** (no original exists). See ADR-0017.

**Archive re-bake agent** (added 2026-06-14):
The local Node agent that performs HD re-bakes — the **same pattern as `scripts/archive-scan.ts`**: runs on the Windows machine that holds the archive, authenticated by API key, reads originals off the local filesystem (which the Unraid app server cannot). It pulls the app's **eligible worklist**, reads `{fullPath}\{filename}`, integrity-checks it, bakes at full resolution locally, and **POSTs back only the small baked result** (the multi-MB original never leaves the machine). Manual/batch (whole-library or scoped; `--dry-run`, `--force`), not auto-triggered. See ADR-0017.

### Archive (added 2026-08-02)

**Archive**:
The **physical reality** — the Sets (photo or video) actually owned, on disk, filed by **publishing Channel and publication date** (`{root}\{channelFolder}\{year}\{folderName}`). It is a *view of the same world as the app, from the other side*: the app reasons from the **Person** outward (career → Sessions → Sets), the archive from the **Set** inward (what do I actually hold). Neither view is complete, and their overlap is only a subset: import files omit whole Channels/Labels entirely, many app-known Sets exist only as metadata, and a Set may sit under a different Channel in the app than in the archive. Multiple roots are normal.
_Avoid_: treating the archive as a backup or a cache of the app (it is neither — it holds things the app has never heard of); assuming archive Channel == app Channel for a given Set.

**Archive folder** (code model & DB table: `ArchiveFolder`):
One leaf directory = one candidate Set. Identified by a stable **`archiveKey`** UUID that survives renames and cross-drive moves, mirrored into the folder's **sidecar** so a moved folder can re-attach itself. Carries what the filesystem can tell us (file count, video presence, leaf mtime) plus what the folder *name* parses to (date, channel short name, title) — the parse is a **suggestion**, never an identification.
_Avoid_: "archive set" (a folder is a candidate; the Set lives in the app); treating `fullPath` as identity (that is `archiveKey`'s job).

**Sidecar** (`_pulseboard.json`, one per archive folder):
The app's own file inside an archive folder. Today it carries only the `archiveKey`, which is what makes a moved or renamed folder recognisable. It is the archive's only app-written artifact.

**Stub** (archive folder flag, ADR-0032):
An archive folder filed *on purpose* as a placeholder — few media, low quality, or both — until the real set is obtained. A property of the **copy**, not of the Set: the publication is complete, only the folder falls short. Set in the app or by a `.pb\STUB` file; ended only explicitly (the button, or deleting the file) — swapping media in a stub does not end it. Upgraded **in place**: the media are replaced inside the same folder, `.pb\` is left alone, so identity, markers and link survive.
_Avoid_: "incomplete" (that is `ArchiveStatus.INCOMPLETE`, a video the scan could not find, and `Set.isComplete`, a statement about the set); "placeholder set" (the Set is real — only the copy is a stand-in).

**Folder tag** (ADR-0034):
A tag given to an **archive folder** before (or without) promotion — in the app, or on disk as an empty `.pb\#name` file (`#group=name` when the name is shared). Synced both ways per tag with the `STUB` rule. Once a CONFIRMED link joins the folder to a Set, the tags *are* the Set's and the files follow the Set. An unknown name is a **question** to resolve (alias or new tag), never a guess.
_Avoid_: "tag marker" for the tag itself (the marker is the file; the tag is the catalogue entry).

**Person catalogue** (external, on the archive host):
The second, **person-centric** catalogue: a `<Common_Name_(ICG-ID)>` folder per externally-known person, each holding CSVs of the Sets that person worked on (photosets and videosets separately). Irregularly updated. It is the source the per-person import files come from, and it is **vastly larger than anything the app should hold** — ~40k persons, most of whom will never be curated. Its channel↔alias data is known-unreliable (missing or ambiguous aliases, unnormalised characters), and a Set listed under its first-publication channel may sit under a different channel in the archive. Therefore **date + title are the load-bearing join keys; channel is corroboration and collision tiebreaker, never a gate.** See ADR-0027.
_Avoid_: "import source" (says what it's used for, not what it is); treating its channel attribution as authoritative.

**Archive coverage as the relevance filter** (principle):
Physical possession is the yardstick for what deserves to exist in the app. If a Set is in the **archive**, its participants are worth knowing — sooner or later they become curated Persons. If it is only in the **person catalogue**, it is not. This is what keeps the app from inflating to catalogue scale: the two catalogues are joined, but only the **intersection** is materialised. See ADR-0027.
_Avoid_: bulk-importing the person catalogue "because we have it".

**Folder attribution** (cast markers in `.pb\`; `_cast.txt` before ADR-0030):
The owner's **direct assertion** of who is in a set — one `Common Name (ICG-ID)` per line, hand-written while working the folder. Distinct in rank from everything else that proposes people: the **person catalogue** and the app's alias/contact registry produce *suggestions* that need confirming; a folder attribution is a *statement* and outranks them. Deliberately a separate, plain-text file rather than a field in the app-written **sidecar** — so a hand-edit can never corrupt the sidecar and the app can never overwrite the hand-edit.
_Avoid_: putting ICG-IDs in the folder *name* (multi-participant sets don't fit, and renaming breaks links). See ADR-0027.

**Claim vs. cast** (sharpened 2026-08-07):
Two statements about who is in a set, held in two places, and neither is a copy of the other. A **claim** is about an *archive folder*: your own assertion, made with the cover in front of you — `ArchiveFolderAttribution` in the app, or a hand-written cast marker on disk. A **cast** is about a *set*: who the publisher credited, as delivered by the person import (`StagingSet.participants`; after promotion `SetParticipant`, itself derived from `SessionContribution`). Linking a folder to a set places the two side by side — it does **not** merge them. A claim the cast does not name is a **contradiction to decide**, never something to fold in silently; and a person dropped from a cast is not lost while the claim survives on the folder.
_Avoid_: "the folder's participants" (a folder carries claims, a set has a cast); resolving a contradiction by union — it hides the disagreement, because a person added to the cast can no longer be detected as contradicting it.

**Metadata folder** (`.pb\` inside each set folder; added 2026-08-09, ADR-0030):
Where everything tool-written lives, so the media plane holds only media and `frames\`. Holds the **identity anchor** (`pulseboard.json` — the `archiveKey` that recognises a moved folder), the generated **cast file** (`cast.json`), and your **cast markers**. One exclude rule covers it in backup, dedup and verification runs — the separation BagIt and OCFL make between payload and metadata, as far as it can be had without restructuring 34k paths. Per archive root there is also a derived `{root}\.pb\index.tsv`.
_Avoid_: putting anything of ours back into the set folder; treating any of it as a backup (`db-backup.sh` is); trusting the index over the per-folder files — it is generated from them.

**Cast marker** (a file in `.pb\`, named `Name (ICG-ID)`):
Your own claim that a person is in this set — one empty file per person. **The name is the whole statement**: content is never read, any extension is tolerated, and `Iveta_C_(IC-87VY)`, `Iveta C (IC-87VY)` and `iveta c (ic-87vy)` are one person, because the ICG-ID identifies and the name is provenance. Chosen over a line-based file because **files compose and lines do not**: one person across twelve sets is twelve pastes, and a second person in a set is simply a second file. Additive only — deleting a marker takes nothing back (ADR-0029 §5). Lands as a top-ranked `FOLDER_ATTRIBUTION` suggestion, confirmed with one key.
_Avoid_: reading a marker's content; inferring a removal from a missing marker; identifying anyone by the name part.

**Archive scan** (`scripts/archive-scan.ps1`):
The filesystem walk that keeps `ArchiveFolder` current — which folders exist, what they hold, what moved. Runs on the machine that owns the archive (the app server cannot reach it), authenticated by API key. Two modes: **Targeted** (re-check only folders behind confirmed links) and **Full** (walk the roots, detect renames and deletions). Full skips unchanged leaves by directory mtime, which is why editing a file *inside* an untouched folder needs a forced re-read.
_Note_: unlike the **re-bake agent**, the `.ps1` and `.ts` scan scripts are **not** feature-identical — `archive-scan.ts` implements Targeted mode only and has no walk, ghost detection or sidecar handling. The Full mode lives solely in PowerShell.
_Avoid_: assuming a scoped Full scan can detect deletions — it deliberately cannot, because "not seen" is indistinguishable from "not looked at".
_Avoid_: plain **"scan"** unqualified — this project has two unrelated scans. The other is the **Scan round** (below), which selects external identity pages for scraping and touches no filesystem. Say "archive scan" or "scan round", never just "scan".

### Watchlist scan workflow (added 2026-06-10)

**Scrape source** (code model & DB table: `ScrapeSource`):
An external platform whose profile pages can be scraped into import files. The registry records which platforms are **scannable** (have a scraper) and how their URL file is shaped. A reference-only link (IAFD, Boobpedia) is *not* a scrape source's scannable target. Subsumes the legacy hardcoded domain→platform map.

**Scannable identity page**:
A `PersonDigitalIdentity` whose platform is a scannable scrape source and which isn't individually excluded (`excludeFromScan`). These are the units a scan round selects.

**Scanned-through date** (`PersonDigitalIdentity.scannedThroughAt`):
Per identity page. The scrape date (`ImportBatch.extractionDate`) of the newest import landed from that page — the page's content is known-current up to here. Advances monotonically forward; `null` = never scanned.

**Scan round**:
An ephemeral selection of scannable identity pages, exported as one URL file per platform for the external scrapers. **Not persisted** — the import is the sole source of truth for what has been scanned.

**Needs rescan**:
A derived per-person signal: an archive-born set (a `StagingSet` with no import batch, created manually from the Archive) has a release date newer than the person's newest scanned-through date — evidence of releases not yet pulled from the source pages.

### Tagging (added 2026-10-01, ADR-0033)

**Tag name** (2026-10-06):
The one spelling of a tag: kebab-case (`natural-light`, `nailpolish-red`) — lower case, `a-z 0-9`, hyphen per word gap, umlauts transliterated (`toTagName`, `lib/tag-names.ts`). Enforced on every save; name and slug are the same string. Other spellings live on as **aliases** (renaming keeps the old one when the slug changes). Group names are not tag names — they stay readable headings.
_Avoid_: Title Case or spaces in tag names (`Natural light`) — they need quotes in queries and drift into variants.

**Attribute tag** (naming guide, 2026-10-06):
A tag for a property *of a thing*, named thing-first: `nailpolish-red`, `outfit-red`. One tag per (thing, value) actually searched for, in the thing's group; never two loose tags (*Nail polish* + *Red*), which lose which thing is red. Tag names are unique across the catalogue — the group orders, it does not identify. Hierarchy (`parentId`) only for "is a" (`nailpolish-red` → `nails-polished`).
_Avoid_: the same value name in several groups (`Red` in *Nails* and in *Outfit color*) — ambiguous in the query box, the palette and as a `#…` file.

**Tag group** (code model & DB table: `TagGroup` / `tag_group`):
A coloured namespace of tags (Setting, Outfit, Workflow…). It carries:
- the **domain** (`PERSON | CONTENT | PROJECT | ANY`), a hard rule for which entities its tags may sit on;
- an optional **typical level**;
- a **kind** (`DESCRIPTIVE | WORKFLOW`);
- `isExclusive`: at most one of its tags per entity.

_Avoid_: "scope" — the per-tag allow-list is retired; applicability lives on the group.

**Content chain**:
Session (production) → Set (publication) → Image. The levels CONTENT tags apply to, and the direction inheritance flows.

**Typical level**:
The level of the content chain a tag usually belongs to (Location → session, Outfit → set, Pose → image). It is a **hint only**: it ranks the picker and presets a filter's source, and never blocks tagging. Set on the group; a tag may override it.

**Parent tag**:
Implication: a tag with a parent counts as the parent when filtering (Bikini ⊂ Swimwear). A tag may have **several parents** (ADR-0042: `torn-pantyhose` ⊂ `pantyhose`, ⊂ `torn-clothes`); the first (`parentId`) places it in the tree, the rest are **further parents**. The graph is acyclic. `=tag` in a query means "exactly this tag, without children".

**Direct vs inherited tag / effective tags**:
A **direct** tag is a row on the entity itself. An image's **effective tags** are its direct tags plus those **inherited** from its session and from every set containing it (a set also inherits from its sessions). Inherited tags are **computed, never copied**.
- In an **exclusive** group the **nearest level wins** (image > set > session).
- Workflow tags never inherit.
- Person tags never flow into content.

**Strict vs anywhere (filter source)**:
Each tag criterion in a filter matches either **anywhere** (effective tags, the default) or **strictly** at one level (`@image:` / `@set:` / `@session:`).

**Workflow tag**:
A tag in a `WORKFLOW` group: a to-do marker (needs-crop, check-cast) that is removed when done. It is never inherited, kept out of descriptive facets, and listed in the To-do inbox.

**Smart collection**:
A saved media filter, shown next to the static **Collections**: live, never hand-maintained. It can be **frozen** into a static collection. Distinct from a **Collection** (hand-curated membership) and from **Favorites** (a flag, ADR-0019).

### Tag Composer (added 2026-11-21, ADR-0042)

**Composer**:
The guided way to tag the people in photos — posture, clothing, camera, expression — writing ordinary tags on the **photo** (never the set). Vocabulary from Danbooru, spelled in kebab-case; the Danbooru name is an alias.
_Avoid_: "wizard" (it has no fixed order), "pose tagger" (it is more than pose).

**Composition**:
What the Composer will write: tags to **add** and tags to **remove** (a Danbooru tag script). Applied to the current photo, a selection, or painted over thumbnails; in an exclusive group an added tag replaces the old one.

**Path** (code model & DB table: `ComposerPath`):
A Composer tab — Figure · Clothing · Camera · Expression. A **pinned** path is carried over to the next photo as a proposal (**carry-over**): Enter writes it, → moves on without writing.

**Section** (code model & DB table: `ComposerSection`):
A block of a path made of tag groups: plain **tiles**, a **refinement** (the children of the chosen base postures, unfolding in place) or the **state matrix**. A **passable** section is offered in **pass mode** — one section, photo by photo, keys 1–9.

**State matrix** (code model & DB table: `TagStateRule`):
A state (Damage, Wet, Lift, Pull …) × a garment → a **combination tag** named by the state's pattern (`torn-{x}` → `torn-bra`), created when first used, with the garment and the generic state (`torn-clothes`) as its parents.
_Avoid_: two loose tags (`bra` + `torn`) — they lose which garment is torn.

**Pose sketch** (code model & DB table: `PoseSketch`, links `PoseSketchTag`):
A standard pictogram of a pose, traced on a photo and kept in the **sketch library** — it illustrates pose / posture tags the way a flag illustrates a nationality. Many-to-many with tags; per tag one primary (★, on its tile). Grouped by a **Base posture** value, else **Unsorted**. The photo is provenance only. May carry props: a **Block** (seat, bed, step) and a **Line** (floor, wall).
_Avoid_: "silhouette" (a cut-out outline of the real body — what the sketch deliberately is not); "example" (an example is a photo of the user's, cropped).

**Base sketch** / **Variant** (pose sketch sets, `PoseSketch.kind`):
A **base sketch** is the neutral figure of one Base posture in one view (front or side) — one per posture × view. A **variant** is derived from it for one refinement value (legs apart under sitting) and stores only the parts it changes; the rest follows the base sketch live. A **free sketch** is traced on a photo on its own (named forms, special poses).
_Avoid_: "copy" (a variant is no copy — a corrected base carries it).

**Emphasis** (pose sketches):
The parts a tile stresses in the accent colour — those its section's values differ in (Legs → the legs); set by hand per link when needed. Depth stays opacity.

**Pose figure**:
The drawing of a pose sketch — same build for every sketch, whoever is in the photo; the arm and leg in front cut free, the ones behind lighter.

**Confusable** (code model & DB table: `TagConfusable`):
"Do not confuse with": two tags whose boundary matters (`seiza` ↔ `kneeling`), shown side by side.

**Impression** (Clothing path):
What the clothing *does*, on three axes — **Formality** (casual → evening-wear, exclusive), **Coverage** (modest → barely-clothed, exclusive), **Style** (elegant, sexy, edgy …) — plus **Context** (inappropriate-attire, costume, uniform). Subjective by design; the clothing's own state lives in the state matrix.

### Intensity (added 2026-10-21, ADR-0036)

**Intensity**:
How intense it is for a person, **mentally**, to do an act in a scenario. Valued by the user in a catalog, ticked per **session contribution**, never a self-declared profile field.
_Avoid_: "skill" (retired — it named an ability); "disclosure" (the first draft of this, ADR-0035, superseded — and it means *progressive disclosure* in our UX docs).

**Intensity scale** (code model & DB table: `IntensityScaleStep`):
A **title** and a **description** for each intensity value (0–10 in 0.5 steps), in the user's words — the first column of the catalog matrix. Acts line up on the row of their level.

**Scenario** (code model & DB table: `IntensityScenario`):
A column of the catalog — the **interaction** an act is (ADR-0036 "dimensions"), decided per act, not by the cast: Solo (done on herself, also with others present) · **Partner** (needs another person — G-G and G-B merged 2026-12-01; *whom with* is the act's **partner group**, Woman / Man, chosen per photo) · Group (needs several at once) · Control & Dignity (was Special: an axis ticked in addition). Ordered. Suggested from a session's on-camera cast (alone → Solo, one other woman → G-G, a man → G-B, two or more → Group; an unknown sex suggests nothing) — by the seeded scenario ids, so renaming keeps the rule; the user decides.
_Avoid_: "situation" (ADR-0035's word), "setup".

**Act** (code model & DB table: `IntensityAct`):
One thing a person does in a scenario, with its **intensity level** (0–9.5 in 0.5 steps). Each scenario has its own acts; the same action may sit in two scenarios at different levels.
_Avoid_: "activity" (the dashboard's `Activity` feed), "action" (server actions), "step" (there is no ladder).

**Extra** (code model & DB table: `IntensityExtra`):
A circumstance that adds fixed points to an act's level — e.g. Public +2, First time +1 (ticked by hand, not computed). Set once per person in a session (`ContributionExtra`); every act there inherits them and may **add** or **drop** some (`ContributionActExtra`).
_Avoid_: "modifier" (date modifiers), "mod" (body mods), "special" (a scenario), "factor" (it is added, not multiplied).

**Sign** (code model & DB table: `IntensitySign`, 2026-11-30):
Something visible on a photo of one person that lifts **every act of hers on that photo** by fixed points — real arousal (physiology, not acted lust), being tied, several partners at once, pain worn (clamps — 2026-12-05). Marked per person and photo (`ContributionMediaSign`), counts only where she has an act on the photo; a **sign group** allows one per photo. An actlet belongs to one act, an extra to the session, a sign to the photo.
_Avoid_: "photo extra", "marker"

**Standing extra** (`PersonIntensityExtra`, 2026-11-30):
An extra set on the **person** that every session of hers inherits on read (switched off per session) — the cultural taboo of her environment. Never copied onto sessions.

**Partner group** (`IntensityActletGroup.isPartner`, 2026-12-01):
An act's actlet group *whom she does it with* — Woman / Man — set per person in the picker like the side (giving / receiving), one per photo. Man adds +0.5 below boundary 5.

**Men on camera** (`Session.menOnCamera`, 2026-12-01):
Men are not recorded as people; the session says how many are on camera (null: not said — assumed from what is ticked). It suggests the column and whom a partner act is with.

**Ladder** (code model & DB table: `IntensityLadder`, 2026-12-01):
A family of acts that rises over the levels, across the columns — Display, Hand, Stimulation, Body limit. A colour on the catalog board; an act belongs to at most one.

**Rule A** (2026-12-01):
A step-up of the same action is an **actlet**, unless it crosses a boundary; a different action is an **act**.

**Exhibiting** (2026-11-30, was "Flaunting"; 2026-12-04):
The presentation step above Showing: she is *into it* — visible engagement in being seen (delight, but not only), shown by behaviour and expression, never by how wide the pose is.

**Playing** (2026-12-05, round 5):
Playful touch at the genitals — fingers at the lips, clit or anus, a toy or object *against* them; teasing. Solo 3, Partner 4 (a partner's hand or toy at her, or hers at theirs; with the mouth it is Cunnilingus). Dividing lines on the Hand ladder: only *at* it → Playing · spreads it with the hands → Unfolding · something goes in → Insertion · visible pleasure → Stimulation. _Avoid_: toying, teasing as act names (they are its search words).

**Seductive** (2026-12-05, was "Sensual"):
The actlet (+0.5) on the nudity acts and Crotch Shot for her visible erotic engagement without the genitals — sensual or naughty alike; the counterpart of Exhibiting. A mood of the picture (weird, romantic, dark) is a Mood tag, never intensity.
_Avoid_: Sensual, Naughty as separate actlets

**Double** (2026-12-05):
In pussy and anus at the same time — an actlet (+1) on Insertion and Stimulation on top of the Region's highest; two ticked regions alone only say which boundary and that both are in view.

**Worn vs inflicted pain** (2026-12-05):
Pain she *wears* (clamps, pegs, weights) is the sign group **Pain** (Clamps +1 · Heavy clamps +1.5) on top of whatever she does; pain she *inflicts* on herself (spanking, a cane, wax, with visible effect) is the Solo act **Self-Inflicted Pain** at 8, the Pain boundary. Pulling at her labia without opening them is **Playing · Pulling** (Solo +1, Partner +0.5), not pain.

**Means** (2026-12-05):
The actlet group saying what is used — one per photo, "—" allowed: Finger(s) / 1–2 fingers ±0 · 3+ fingers · Toy ±0 · Large toy · Everyday object · Absurd object. Each implies its Composer tags (fingering, sex-toy, object-insertion).

#### Spheres model (decided 2026-12-06, ADR-0036 round 6 — being built; the terms above stay in use until the migration)

**Sphere**:
The top-level division of one photo's act, the holistic impression formed first: **Display** (she shows herself) · **Use** (her body is an object or tool, by herself or willingly) · **Sexual** (lust or sexual interaction is the theme) · **Abuse** (done to her — a *frame* ticked on top of a base in Use or Sexual; the highest counts). It follows her role in the picture, not the mechanics.
_Avoid_: "mode" (Pass / Fit / Compose mode), "domain" (tag domains), "theme", "category".

**Genre**:
The same idea for a whole **set** — what kind of set it is (the story that frames the photos). Not built yet.

**Strand**:
A base within a sphere whose difference is certain to see (Display: Showing herself; Use: Openings · On the body · Body function; Sexual: Stimulation · Oral · Penetration · Finish; Abuse: Physical · Control · Psychological). Replaces **Ladder** and the per-column copies of acts.

**Step**:
A grade within a strand (D1 Dressed … D9 Gaping; Penetrating · Stretch limit · Beyond limit …), with values **Self · receives · gives · + Man**. A step is chosen with one move up or down; what flows (width, size, lust, engagement) is a modifier, never a step. *(Supersedes the "no ladder" note on Act.)*

**Role**:
A position in an act's transaction — herself · receives · gives · both. Each strand has a role schema (who may take which role, how many); the people chosen in the card decide which roles are open and the direction. Replaces **Scenario** columns and the **Partner group** (Woman / Man → the + Man column).

**Preset**:
A familiar name (Blowjob, Spitroast, DP, Gaping …) that sets a ready combination of sphere, strand, step, openings, roles and modifiers in the card — a shortcut, not a stored act.
_Avoid_: confusing it with the retired catalog presets of 2026-10-24 (bundles of ticks).

**Filling**:
In a penetration, what fills each opening — a man (M1 …) or an **object**. Replaces the **Double** actlet. (Its
old load classes light / heavy / extreme gave way to the object's load, 2026-12-07.)

**Object** / **load index (BI)** (2026-12-07):
What she takes in an opening besides a man — toy, everyday or absurd object, fingers, fist — from the object
catalogue, grouped for the picker. Its **BI** = D (diameter against the opening's cm table: vaginal · anal · mouth)
+ form and texture (five grades each); a class table turns the BI into points. Chosen as the means of Openings and
Stimulation and as a filling.
_Avoid_: "size class", "large toy" (the old options it replaced).

**Weird** (2026-12-07):
The object's mental axis, apart from the BI: normal · strange · absurd · ridiculing. Not humiliation as the act's
purpose — that is the Abuse frame.

**Anal focus** (2026-12-07):
A toggle in each strand with Region Anus (and in a penetration while the anus is filled): the act centres on her
anus. Sits on top of the graded Anus option; together they replaced the flat +1.5.

**Intensity traits of the person**:
The new name and place for standing extras (Cultural Taboo): edited with nationality and ethnicity, with a reason.

**Subject** (2026-12-04):
What the camera is about in an act, per ladder: a region (Display), the opening (Hand, Body limit), the action or its result (Stimulation, Partner sex, Disgust, Finish). Ladders without one carry no presentation.

**Presentation** (2026-12-04):
How an act's subject is shown on a photo — **Exposure** and **Details**, marked per act on the photo and counted through the ladder's matrix (the cell is added to the act's value there). Replaces the Pose and Framing actlets; posture is a Composer tag.
_Avoid_: "pose" (the means, not the outcome), "framing" (the camera tag)

**Exposure** (`ContributionActMedia.exposure`, 2026-12-04):
How exposed the subject is — Restrained · Clear (unmarked) · Emphasised · Maximal, anchored per ladder and per Display step. Within a step, not across: the step says her stance. On action ladders it means explicitness. Never in anatomy words (opening is the Hand ladder) nor posture words.

**Details** (`ContributionActMedia.details`, 2026-12-04):
The subject's size relative to the whole frame — XXS (a small figure in a scene) … XXL (the subject beyond the frame); unmarked counts as M.

**Region** (an actlet group, 2026-12-04):
Which region a Display, Hand or Body limit act is about — checkboxes Breasts (Display only, −1: she presents them) · Pussy (ticked by default) · Anus · Delta (pussy–perineum–anus as one view; it ticks Pussy and Anus). Of those ticked the **highest counts** (`IntensityActletGroup.isRegion`). Says which boundary; Exposure says how much. Areola and nipple are no regions — Details and Exposure of the breasts say them. Replaces the Anal actlet on those ladders.

**Actlet** (code model & DB table: `IntensityActlet`, 2026-11-29):
A refinement (0 points) or a bonus that belongs to **one act** alone — e.g. Vaginal Sex · Unusual position +0.5, Flaunting Pussy · Close-up ±0. Chosen only on its act; act + actlet counts as an act of its own. Ticked under the act's tick (`ContributionActActlet`) and marked per evidence photo (`ContributionActMediaActlet`); an optional **actlet group** allows one per photo. It implies tags for search, never writes them. Not an extra: extras are global and inherited per session.
_Avoid_: variant, detail, sub-act

**Side** (an actlet group with `isSide`, 2026-11-29):
A person's side of an act — *giving* or *receiving* — as the act's side actlets (receiving ±0, giving ± the difference). Set per person in the viewer like a role; both may be on one photo. Replaces the `X (giving)` / `X (receiving)` act pairs (folded with "Fold pair into sides…").

**Anchor** (`ContributionActMedia.isAnchor`, 2026-11-29):
A reference photo of a **band** — an act with exactly these actlets — chosen in the Intensity Atlas, up to three per band; the yardstick other photos of the band are measured against. Lives on the evidence link and goes with it.
_Avoid_: exemplar, favorite (favorites are a different thing), cover

**Extra group** (code model & DB table: `IntensityExtraGroup`):
Extras that exclude each other — at most one per act (e.g. Location: Private / Secluded outdoors / Semi-public / Public). An act choosing a grouped extra replaces the inherited choice in that group.

**Max**:
The one extra (`isMax`) that sets an act's value to **10** whatever the sum. Among a person's session extras it makes their whole session 10, even without ticked acts. Renamable, never deleted.

**Act value / session intensity / peak intensity**:
An act's value = Max ? 10 : min(9.5, level + extras' points). A person's **session intensity** = their highest act value in that session — or 10 when **Max** is among their session extras, acts or not; **peak intensity** = their highest overall (also per scenario). Computed on read, never stored. Peak replaces the retired CP/WCP; distinct from the manual **PGRADE** on `Person`.

**Participant** (2026-12-02, grilling round 3; UI only, not stored):
Who takes part in an act on a photo — the women chosen (session leads on it) and the men counted (men are not recorded as people). Not everyone visible: someone watching is no participant. The participants decide the **column** (one → Solo, two → Partner, more → Group) and whom a partner act is with (any man → *Man*, else *Woman*). An act with sides asks its **direction** between two participants as a sentence (*Ada → Bel*).
_Avoid_: cast (the session's people), people on the photo

**Final state** (2026-12-02):
An act as it stands on one photo — the act and each participant's actlets there (side, partner, refinements), read like the tile's hover: *Ada → Bel Cunnilingus*, *Ada Showing · Wide spread*. The picker's quick picks are a session's final states; the card sets one in a single step.
_Avoid_: preset (retired), combo

**Evidence** (code model & DB table: `ContributionActMedia`):
A photo of the session linked to a *ticked* act of one person there (ADR-0036, slice 3b). No evidence without a tick; it is not a tag (a person-less tag would drift from the ticks). Filtered with `act:` in the tag query.

**In set** (2026-12-02, derived): an act of a session counts in one of its sets when its evidence includes a photo of that set — or when it has no evidence at all (it then counts in every set of the session, flagged *no photo*). Not stored; replaces the retired *not in set* switch (`SetActExclusion`).
_Avoid_: excluded, left out

### Scene description (added 2026-12-15, ADR-0044)

**Description** (Bildbeschreibung; code model & DB table: `PhotoDescription`):
What a photo shows, as the rating: its **sentences**, the interpretations on its **people**, and photo properties (focus, Exposure × Details, public). The acts, steps and values are **derived** from it and cached as `PhotoAct` rows with `descriptionId`. A Szene has one too (acts without a photo, "sits" sentences).
_Avoid_: rating (the derived value), act (derived)

**Sentence** (`DescriptionSentence`):
*who · with what · does · to whom · where* — an arrow from the means **port** to the receiving port, anatomical (what enters or touches → what receives), with leads (●), depth, grade, fluid, result, ways, extras. A verb told from the other side (suck, ride) is stored in its canonical form.
_Avoid_: contact (the older slice-4 word), action (server actions)

**Port** (code: `IntensitySite`):
A part of a body that receives or acts (~22 for a woman, 9 for a man): closeness (none · intimate · genital), opening, depth reach, fluids. Objects are never ports — they hang on the means end (held, worn, "sits").

**Family** (`IntensityActionFamily`): a group of verbs following one rule of the code (show · contact · insert · manipulate · fluid · audience · control).

**Szene** (`SessionScene`):
A part of a session by hand — every photo is in Szene 1 unless moved. Carries frames (present / absent, public, played roles, moods, marks) for its photos.
_Avoid_: scene (in English text use Szene for this; "scene description" names the model)

**Person mark** (`IntensityMark`): something about her beside her mood, several at once (ass to mouth, orgasm, resists, crawls); set on the Szene (inherited) or the photo; may bring a minimum abuse frame.

**Brought frame**: the abuse frame a verb done to her (tie → C0) or a mark of hers brings; her frame is the highest of set and brought, by its value.

**Template** (`DescriptionTemplate`):
A described scene with placeholders W1 … / M1 … (Spitroast, Rope bondage …), inserted from the search line; its value now against its **target** makes it a **reference** for calibration. Successor of the frozen presets.
_Avoid_: preset (the old model's)

**Name** (`IntensitySentenceName`): the title of a sentence by the most specific pattern (Blowjob, Presenting anus). **Pose** (`IntensityPose`): an industry pose read from the photo's posture tags; no points.

**Caressing** (strand, was *Stimulation* / "Nähe"): touching · kissing · petting outside the genitals (St1–St3). Lust is no step — it is *aroused* on the person.

## Flagged ambiguities

- **"Persona"** — In the wider domain a "persona" usually means a stage identity / working name. In Pulseboard it does **not**: stage names are **Aliases** (`PersonAlias`). The concept is an **Era** — a phase on the Person's development timeline. The legacy `Persona` Prisma model + DB table were renamed to `Era` in May 2026 — no Persona references remain in current code or docs. If you find one, it's either inside `prisma/migrations/` (historical) or it's drift worth fixing.
- **"natural" vs "current"** — Older fields (`naturalHairColor`, `naturalBreastSize`, `currentHairColor`) implied a fixed-vs-live split. There is no such split: a changing attribute has exactly one timeline, whose first value is on the **Baseline** Era. "Natural" is simply the Baseline value.
- **"Snapshot"** — In the broader domain, a point-in-time observation without era information often warrants a distinct row type. Pulseboard has no `Snapshot` entity: an imported observation is just a delta — by default written to **Baseline** as best-guess; the source-explicit-status exception (e.g. `breastDescription="enhanced"`) routes specific values to an undated-changes Era. The conceptual tension resolves via policy, not schema. See ADR-0008.
- **"Annotation" vs "Aligned image"** — Two separate kinds of derived image, never to be conflated. An **Annotation** (`MediaItem.isAnnotation`) is a cropped/highlighted derivative made to emphasise a topic — a tattoo, a body mark. An **Aligned image** is a template-framed baked copy made for *comparison* (see Imagery & alignment). They differ in purpose (highlight vs compare), in marker (`isAnnotation` vs alignment-template binding + provenance), and in surface. The current Motif headshot bake borrows `isAnnotation=true` to hide itself — that reuse is the one conflation to remove; aligned-ness must be identified by the template binding, not the annotation flag. See ADR-0013/0014.
- **"Re-import"** — Importing a file that contains a person whose ICG-ID already exists. Operationally indistinguishable from a first-time import at upload (same workflow); the system handles the matched-person case via a gated per-attribute review (`ImportItemStatus = PENDING_ATTRIBUTE_REVIEW`). Each non-identical delta becomes an explicit Accept/Decline decision; nothing flows through silently. **Principle: absence is information** — an empty field, a missing alias, or a verified-unknown flag in the DB might be intentional (the user cleared it, removed it, or marked it unknown), so the review surfaces additions and fill-gaps too, not just true conflicts. Sets are the carve-out — auto-flow to staging by external-set-id. See ADR-0009.

## Example dialogue

> **Dev:** Mira's detail page shows her current hair as blonde — where does that come from?
> **Expert:** The **Fold**. Her **Baseline** Era has hair = brown — her starting value. A later Era, "2021 — went blonde", carries a scalar **delta** setting hair = blonde. The Fold replays Baseline plus every delta in date order, so blonde wins.
> **Dev:** And the rose tattoo?
> **Expert:** That's an **identity-bearing** changing attribute — a parent record with an **Event** log. It has an `added` Event filed in the "2019" Era. If she has it lasered off, that's a `removed` Event and the Fold drops it from **current state**.
> **Dev:** What if the tattoo's date was wrong and it was really 2022?
> **Expert:** She re-dates the Event. It stays in whatever Era she filed it under — membership is sticky — but the Fold re-sorts by the Event's own date. If that makes two Eras' spans overlap, she gets a tidy-up flag.
> **Dev:** So an Era isn't a date range?
> **Expert:** Right — it's a curated phase, a folder. Its displayed span is just the range of the deltas inside it.
