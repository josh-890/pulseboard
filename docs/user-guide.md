# Pulseboard User Guide

Pulseboard is a personal information management tool for tracking people in art/creative production — their profiles, work history, connections, and the organizations they're associated with.

---

## Navigating the app

The app uses a fixed layout so navigation is always within reach, no matter how far you scroll:

- **Sidebar** (left) — always visible, grouped by what you do:
  - **Dashboard** on top;
  - **Library** — People, Sets, Sessions;
  - **Makers** — Channels, Labels, Artists, Projects;
  - **Curate** — Favorites, Collections, Tags, Atlas;
  - **Discover** — Contacts, Watchlist, Shopping List;
  - **Pipeline** — Import, Staging Sets, Archive;
  - **Maintenance** and **Settings** pinned to the foot of the sidebar, with **Sign out** as the small icon beside them.

  Each group has a heading with a line running out to the edge. Collapse it to icons with the chevron tab on its edge — the groups are then split by thin lines. If the list is taller than the window, it scrolls on its own. On a phone the menu button opens the same groups.
- **Top bar** — always visible; shows the name of the section you're in (e.g. "People", "Sets"). On phones/tablets it also holds the **menu (☰)** button that opens the navigation drawer.
- **Filter toolbar** — on list pages (People, Sets, Sessions, …) the search/filter/sort bar **sticks to the top** as you scroll, so you can refine the list at any time. Section headers (when grouping is on) stick just beneath it.
- **Back to top** — a round ↑ button appears at the bottom-right once you've scrolled down; click it to jump back to the top.
- Returning from a detail page (browser Back) restores both your filters **and your scroll position** in the list.

### Finding your way back — the list you came from travels with you

You reach a person, set or session from many places, not only from its gallery: from a set's cast, an artist's "Models shot most", a channel's Sets or Models tab, a person's Career or Connections, a set's credits, a label's channels. Wherever you click into such a list, **that list becomes your track**:

- **"← Back to {the list}"** on the top left, e.g. *Back to FemJoy · Sets* or *Back to Sunset · Cast*. It returns to that page, scrolled to where you were.
- **Previous / next** in the middle, with the neighbours' names and your place, e.g. *‹ Classy Touch · 3 / 14 · Enjoy The View ›* — through exactly that list, not the whole gallery. **←** and **→** do the same, **Esc** goes back.
- **The crumb row** under it when you went deeper: from Cara Mell (opened from a set's cast) into one of her sets shows *FemJoy · Sets › Sunset · Cast › Cara Mell · Career*. Each crumb takes you back to that level, where its own previous / next works again.
- The person's **tab stays** while you walk (walk a cast on the Career tab and every person opens on Career).
- The track lives in the address (`?via=…`): a reload, the browser's Back / Forward and **open in new tab** all keep it. A page opened from the sidebar, a typed or shared link, or a gallery behaves as before (*Back to People*, the gallery's previous / next).

Lists that only show the first part (e.g. a channel's Sets tab before *Show more*) walk the part on screen.

**Every detail page has this bar** — people, sets, sessions, channels, labels, artists, projects, collections and contacts. The **Channels, Labels, Artists, Projects, Collections and Contacts galleries** and the **Watchlist** start a track too: open a channel from a filtered Channels list and *‹ prev · 4 / 23 · next ›* walks that filtered list, *← Back to Channels* returns to it with the filter. Going on into the channel's Sets tab and a set, the crumb row reads *Channels › FemJoy · Sets*. A project's labels and sessions (and each session's people), and a contact's *Credited in your sets*, are tracks as well.

**Peek without leaving.** In those same lists, a person or a set can be looked at in a side panel: hover it and click the small **eye** in its corner, or focus it (Tab) and press **Space**. The panel shows a person's headshot, *Name (ICG-ID)*, nationality, age, status, active years, rating and her newest sets; a set's cover, channel, date, type, image count, rating and cast. **← →** step through the same list (*2 / 14*) while the page stays where it is; **Open page** (or **Enter**) goes there with the list as its track; **Esc** closes. A set or a person inside the panel opens directly.

### Recently viewed

**Recent** (top right, on every page) lists the last 15 pages you opened — people (as *Name (ICG-ID)*), sets, sessions, channels, labels, artists, projects, collections, contacts — newest first, the page you are on left out. Opening one again moves it to the top; **Clear** empties the list. It is kept in this browser only. A page opened from Recent starts afresh (no *Back to …* track).

### Jump to a page — Ctrl K

**Ctrl K** (⌘K on a Mac) or **Jump to…** in the top bar opens a box: type at least two letters of a name, an **ICG-ID**, any alias, a set or session title, a channel, label, artist, project, collection or contact, and pick with **↑ ↓** and **Enter** (or click). Results come grouped by kind, a few each, exact and starting matches first; a person found by another alias shows *a.k.a. …*. Empty, the box offers **Recently viewed**. **Esc** closes it. A page opened this way starts afresh (no *Back to …* track).

---

## Table of Contents

1. [Dashboard](#1-dashboard)
2. [People](#2-people)
3. [Sessions](#3-sessions)
4. [Sets](#4-sets)
5. [Collections](#5-collections)
6. [Projects](#6-projects)
7. [Labels](#7-labels)
8. [Channels](#8-channels)
9. [Artists & Networks](#9-artists--networks)
10. [Media Management](#10-media-management)
11. [Data Import](#11-data-import)
12. [Staging Sets](#12-staging-sets)
13. [Archive](#13-archive)
14. [Settings](#14-settings)
15. [Workflows](#15-workflows)
16. [Date Modifiers & Data Quality](#date-modifiers--data-quality)

---

## 1. Dashboard

**Route:** `/`

What the library holds, what happened lately, what waits for you, and what the
agents last did. Every number is counted live.

### Numbers

| Card | Description |
|------|-------------|
| People | Persons in the database |
| Sets | Sets (photo + video) |
| Sessions | Sessions (reference + production) |
| Images | Images (annotations not counted) |
| Staged sets | Staged sets still in the pipeline — pending, reviewing or approved |
| Unlinked folders | Archive folders on disk without a confirmed set or staged set |

A small line underneath counts labels, channels, projects and — when there are
any — unresolved credits. Every number links to its page.

### Activity (last 14 days)

Grouped by day, newest first. Nothing has to be logged by hand — the activity is read
from the records themselves:

- **Promoted** sets;
- **images added** per set and day — *via the upload agent* or *added by hand* —
  and images added to a session without a set;
- **new archive folders** a scan found (with a few names);
- **new people** (`Name (ICG-ID)`), **imports**;
- **agent runs** (scan, covers, upload) with their summary;
- older entries of the former activity log.

Click an entry to open the set, session, person or page it is about.

Identical entries in a row — typically the hourly upload agent's *nothing waiting* —
are shown as one line with a **×n** count and the time of the latest; hover the count
for the time span. A different entry in between splits them, so the order stays true.

### Needs you

The queues waiting for you, each with its count and a link — only non-empty ones:
staged sets to review, approved sets ready to promote, sets waiting for their images
(run `archive-upload.ps1`), sets with images that did not upload (the first two file
names; the set's link opens the full list on the set page, every file with its reason — a file leaves the list as soon as it is in the set, uploaded by hand or by the agent;
**Dismiss** next to a set clears its list for files you won't upload), damaged images to check (per set — an image removed from its set but still in its session is listed under that session; **Dismiss** clears the flag of the listed images, like *Looks fine*; the name opens the damaged image itself in the viewer, and with several, *Open 1 2 3…* opens each one), workflow to-dos, archive folders whose people are not yet decided, archive
folders with unknown `#tag` names, and stub copies waiting for the real set.

### Agents

The last run of the archive scan, the cover agent and the upload agent: when, and
their one-line summary (green: fine, amber: something to look at). The agents report
this themselves from the script versions of 2026-10-11 on; before that the panel
shows when the agent's work was last seen in the data.

**Catalogue (scheduled pass)** shows the newest 15-minute pass, also one that found nothing to do
("no covers wanted · catalogue unchanged") — so you see it is alive. The activity feed lists only the
passes that did something: covers delivered, not found or damaged, changed folders sent, or an error.

### Quick Actions

A panel of shortcut buttons for fast navigation to Sessions, Sets, People, Labels, and Projects.

---

## 2. People

**Routes:** `/people`, `/people/[id]`

### People List

The list page shows all persons as cards with headshot thumbnails, names, ICG-IDs, and status badges.

**Search:** Type in the search box to filter by name or ICG-ID. Results update after a 300ms debounce.

**Filters:**
- **Status** — Active, Inactive, Wishlist, Archived
- **Watching** — a toggle (independent of status) to show only people on your watchlist
- **ICG-ID** — All / **External** / **Self-assigned**. "Self-assigned" is everyone whose ICG-ID was minted here because they aren't in the external database. Use it to see who still lacks a real external ID; once you replace one via **Change ICG-ID**, they move to "External" automatically.
- **Profile completeness** — Incomplete / Partial / Complete
- **Hair Color, Ethnicity, Body Region** — attribute filters
- **Birthdate / Added** — date range filters
- **Card photo framing** — pick which **Profile framing** (Headshot, Photo 2, …) representative the person cards show; Headshot is the default. Number keys **1..N** are hotkeys for the chips.

**Sorting:** Name A→Z, Name Z→A, Newest/Oldest, Age, Rating, Profile completeness, Recently updated.

**Grouping:** Click the **"Group by"** button to organize people into sections:
| Option | Description |
|--------|-------------|
| No grouping | Default flat list with infinite scroll |
| Nationality | Grouped by ISO country code |
| Career decade | Grouped by the decade their career began (2010s, 2020s, …) |
| Name A–Z | Alphabetical sections (A, B, … Z, #) |
| Current age | Age brackets: Under 25 / 25–30 / 30–35 / 35–40 / 40+ |
| Age at career start | Age when career started: Under 18 / 18–20 / 20–25 / 25–30 / 30+ |

When grouping is active, up to 500 persons are loaded at once. Each section header shows the count and can be collapsed/expanded. Use **"Collapse all / Expand all"** to toggle all sections. Collapse state is preserved across page refreshes (sessionStorage).

**Pagination:** 50 persons per page in ungrouped mode. Click "Load more" to fetch additional results (up to 500).

### Contacts (people not yet added)

Import files list co-models (people the subject has worked with) and staged sets list their
participants — often people who **aren't in your database yet**. Rather than forcing you to
create a full profile for each, Pulseboard records them as lightweight **Contacts** (the
"ghost" register), keyed by ICG-ID. ("Contacts", deliberately not "References" — that word
already means the per-person Reference Session.)

- **Where:** the **Contacts** entry in the sidebar (BookUser icon), or the **Contacts** link
  (with a count) on the `/people` header → `/people/contacts`.
- **Each row** shows the name, ICG-ID, how many times the person is mentioned, and who
  mentions them (e.g. "with Cara Mell").
- **Prioritise by what they unlock:** the default sort is **"Unlocks most sets"**. A green
  **"unlocks N sets"** badge counts the **APPROVED, archive-linked** staging sets in which this
  contact is the **only** participant not yet a Person — i.e. adding them lets you promote that
  many sets immediately. (Other sorts: Most mentioned, Name A–Z.)
- **Resolve a contact:**
  - **Develop** (in the list and on her page, when a catalogue run stored her file) — the full import
    of her newest catalogue file, no upload; you review it as usual (see *Developing a Contact* below).
  - **Add as Person** — when no catalogue file is stored: creates a real Person from the contact
    (prefilled by ICG-ID); the contact is then absorbed automatically and any recorded links repoint
    to the new person. (Only available when the contact has an ICG-ID.) A Person added this way while
    her file *was* stored (before the list offered Develop) shows a blue **"Her catalogue file was
    never imported"** note on her page — **Review** runs that import now.
  - **Link…** — attach the contact to an **existing** person (for a name-only contact, or
    when the contact is really someone you already have).
  - **Ignore** — hide a contact you don't intend to add (reversible via **Show ignored** → Restore).
- **Automatic absorption:** whenever you add or import a person whose ICG-ID matches a
  contact, that contact is retired and its links move onto the real person — no manual step.
- **Lookup aids:** once her catalogue file is loaded, a Contact shows nationality and birth year
  (`UKR · 1998`) next to the ICG-ID — what tells the many "Sunny"s apart. Search finds a Contact by
  name, AKA, any channel alias or ICG-ID.

#### Catalogue runs

**Route:** `/people/contacts/runs` — **Catalogue runs** on the Contacts header.

The person catalogue is loaded into the app by the `catalogue-load` agent on the machine that holds
it (see `docs/agents.md`). Each run is listed with what it did — folders, new and enriched Contacts,
Persons (only noted, never changed), quarantined and flagged folders, sets new and updated, folders
gone from the catalogue. Below, **Problems now** lists what is wrong in the loaded catalogue by kind
(Q1–Q5: quarantined, no Contact; F1–F6: Contact taken, part marked) with folder, reason and line. Fix
the file on the catalogue drive and run again — the folder drops off the list.

**Undo run** sits on the latest run only (undo later runs first). It shows first what it will do:
Contacts the run created are removed, **except those you worked with** (renamed, portrait, note,
ignored, credited, linked, archive folders) — they stay and only lose the catalogue data; Contacts
that existed get their earlier data back; catalogue sets and folders the same way.

The **first** load needs a fresh prod backup (`bash scripts/tenant-backup.sh xpulse`, under 24 hours
old) — the page shows when the last one was made.

**Archive matching.** The app matches archive folders without a set against the catalogue sets by
itself — after every archive scan (the folders it found), after every catalogue run and its Undo
(every folder still without a set), or on **Match now**. The section shows when it last ran, what it
looked at and how many folders got a suggestion per strength; the suggestions land in the
**Attribution queue** as before. Folders you decided are never reopened, and a hand marker in a folder
is never touched.

How strong a match is — the date is always required (the set's own, or another date one of the files
gave it, which is then marked *date variant*), then:

| Strength | Evidence |
|---|---|
| **Exact** | the channel agrees + the folder's name part is a known name of someone in the set (titles may differ), or the channel agrees + exactly the same title |
| **Strong** | two of: channel agrees · known name · title similar (≥ .75) |
| **Weak** | one of: known name · title somewhat similar (≥ .50) · the channel agrees and it is the only set on that channel that day |

*The channel agrees* only when the catalogue's channel name is an **import alias** of the channel whose
Shortname starts the folder name — every name you link on the Channel check makes matches stronger.
*A known name* is her alias on that channel in the catalogue, her catalogue name or AKA, or an alias of
the Person. Several sets equally strong with different people are shown as *ambiguous*, never decided
for you. A suggestion still wants a look when the channel is unknown on either side, the two channels
belong to different labels, it is ambiguous, or it matched on a date variant.

**Newer files for your Persons.** A catalogue run never writes to a Person. When a Person's catalogue
file is **newer than the newest file you imported for her**, her page shows a blue line — *Newer
catalogue file (date): N new sets, M changed values* — and **Review** opens the usual import review of
that file (accept or decline per value). A file not newer than yours brings no hint, so your own
corrections never show up as "changes". After every run the app checks the files of your Persons in the
background; this section lists everyone a newer file waits for, and **Check now** checks files not
checked yet (after the first deploy: the Persons of the first load).

#### A Contact's page

Click a Contact's name (in the register, a staged set's cast, a credit on a set page or the archive's
develop queue) → `/people/contacts/<id>`. Deliberately plainer than a Person page — no career, no
body, no timeline — and marked **Contact — not yet developed**:

- **Face** in a dashed frame. **Change portrait** uploads your own (downscaled, read strictly — a
  damaged file is refused with the reason); it **sticks**: no catalogue run replaces it.
  **Catalogue portrait** goes back to the catalogue's.
- **Name** with **Rename**. Your name sticks — no import or catalogue file renames her again. A
  Contact you created by hand counts as named by you. When your name differs from her catalogue
  file's, the page says so and **Use it** goes back to the file's name. Without a name of yours or
  a catalogue file, the latest import's spelling is used, as before.
- **ICG-ID · nationality · birth year**, the date of her catalogue file, and **Develop** (or **Add as
  Person** when no catalogue file is stored), **Link…**, **Ignore** (an ignored Contact is still
  enriched by the catalogue).
- **In staged sets** — open staged sets whose cast includes her (click to open in Staging Sets).
- **Known as** — AKA names, her alias on each channel (the channel links only when one of its
  import aliases names it; otherwise shown in italics as *not linked*), how sets credit her, and
  whose co-model she is.
- **Catalogue sets** — her sets from the catalogue, newest first, each marked **in your archive**,
  **in the app** or **catalogue only**.
- **Credited in your sets**, **Archive folders** confirmed as her, and **your note**.

#### Covers on request

Set covers stay in the catalogue on the Windows box until a set is worked on. **Develop**, **Review**
of a newer file, and **opening a staged set without a cover** ask for them; the scheduled agent (every
15 minutes) delivers them. The staged set's panel says *Cover on the way from the catalogue* meanwhile,
or that it is not in the catalogue / damaged — then upload it by hand. A cover you uploaded always
stays. On the runs page, *Scheduled agent and covers* shows the last pass (an amber line when none came
for an hour), the covers on the way, delivered, not found and damaged, and **Ask again** for the latter
after fixing them on the drive. The same pass sends what changed in the catalogue — no load by hand
after the first one.

#### Developing a Contact

**Develop** opens the import of her newest catalogue file — the one the last catalogue run stored — as
if you had uploaded it; the review works as for any import. A blue line at the top says what carries
over:

- **Sets already in the app** credited to her (by ICG-ID) **join her career** when she is imported —
  linked automatically, in the role of the credit (model). Credits that only carry a name stay open.
- **Your name** stays her name; the file's spelling becomes an alias.
- **The portrait you chose** becomes her headshot.
- **Her set covers** are asked for from the catalogue — they arrive with the next agent pass.

The same joining happens whenever a Contact becomes a Person some other way (Add as Person, an upload,
a new Person with her ICG-ID).

#### Contacts everywhere else

A Contact is always shown as `Name (ICG-ID)` with a small **Contact** label and a **dashed** frame
around the face; a Person has a solid frame; someone neither a Person nor a Contact is marked
**Unknown**. Persons always come first.

- **Staged set → Participants:** each cast member links to her Person or Contact page. **Add
  participant** searches persons **and** contacts (Persons first, then Contacts with their lookup
  aids). A Contact joins by ICG-ID — a recognisable Contact is enough to work on the set.
- **Create known set** (from an archive folder): the participant search offers Contacts too.
- **Set page → Credits:** a credit pinned to a Contact shows the label and links to her page.
- **Archive workbench → Assign someone:** rows carry the label, frame and lookup aids.

### Watchlist

Mark people you need to **actively monitor for new sets to import**. This is independent of
status — a watched person is usually still Active.

- **Add/remove:** the compact **eye toggle** next to the person's name on their detail page
  (also editable in the Edit sheet, which adds **priority** High/Normal/Low, a **source URL**,
  and a **note**).
- **Markers:** watched people show an eye marker on their card and surface under the
  **Watching** filter on `/people`.
- **The Watchlist page** (sidebar → **Watchlist**) lists everyone you watch, sorted with
  **needs-rescan** first, then by how overdue their pages are, then priority, then oldest
  scan. Each row shows:
  - **Missing** = Claimed − Recorded (from the Career-tab catalogue gap) — e.g. "missing 12p · 3v" — so you see who actually has new sets to chase. "complete" / "no claim" when there's nothing outstanding or no claimed figure.
  - **Due / Overdue badge** — the worst freshness across the person's scannable pages, against their priority cadence (set in **Settings → Scanning**).
  - **Rescan flag** — an archive-born set (one you created manually from the Archive) is newer than the person's last source scan, i.e. there are releases the scrapers haven't caught.
  - **Mark checked** and an **Import** jump. (To open a person's profile pages, use the **Digital Identities** on their detail page, or expand the row to reach their scannable pages.)

#### Building a scan round

The active loop for pulling new releases:

1. On `/watchlist`, tick the people you want to scan (this selects all their scannable
   identity pages); expand a row to fine-tune which pages. **Due** and **overdue** pages
   are pre-checked.
2. The sticky bar shows *N people · M pages · K platforms*. Hit **Generate scan files** to
   download a `.zip` with **one `.txt` per platform** (e.g. `thenude.txt`, `indexxx.txt`).
   THENUDE files are bare URLs; other platforms are `ICG-ID⇥URL` per line so their scrapes
   stay attributable.
3. Feed each file into that platform's external scraper script; it produces import `.txt`
   files.
4. **Import** the results (sidebar → Import). Importing a file advances that page's
   *scanned-through* date to the scrape date — so the person's scannable pages go fresh and
   drop out of "due".

Because a scrape pulls everything up to its run date, no imported staged set is ever newer
than the scan. A newer set only appears via the **Archive** workflow (a manually created
staged set) — which is exactly what raises the **rescan** flag.

### Shopping List

*(Rebuilt 2026-12-30.)* **Discover → Shopping List** (`/shopping-list`) gathers every set you flagged ⚑ "must buy" in
the staged view (or with **Add to list** on a set page), laid out to shop with — **one channel after the other**:

- **One group per channel** — the shop you buy in. The group's head shows its mark and name, *n open · m bought ·
  images to come*, the ★ count, a link to the channel page and, when the channel has a website URL, **Website ↗**.
  Groups holding a ★ come first, then the ones with the most open sets. Click the head to fold a group away (kept per
  browser). The **channel chips** on top show only the channels you pick (*All* shows every one).
- **Each set** shows what the staged view shows: the cover (big preview on hover), the date, the **full title**, the
  cast as *Name (ICG-ID)* with avatars, and the image count. Inside a group: ★ first, then by date (oldest first).
- **★ must buy** — click the star on the row (or beside the flag in the staged view, or on the set page). It replaces
  the old P1–P3 priority (sets that had P2 show without a star).
- **Bought** — tick it once you have paid. The set greys and moves to the end of its group; the summary counts it
  as *bought, waiting for the archive*. Undo from the toast or untick it.
- **Done by itself** — when the archive has the set (you confirm its folder, or a scan finds its linked folder
  complete), it leaves the list and shows under **Recently done** at the bottom for 14 days.
- **In the archive already?** — an open set the matcher found a folder for shows this link; it opens the proposal
  with **Confirm** (the set is done at once) / **Reject**. On a bought set the proposal shows straight away.
- **⋯** on a row: *Find in archive…* (search folders, or *Re-match*), *Add / Edit note*, *Open in staged view*,
  *Remove from list*.

### Create Person

Click **"Add Person"** to open the creation form:

| Field | Required | Notes |
|-------|----------|-------|
| ICG-ID | Yes | See **ICG-ID: external vs self-assigned** below |
| Display Name | Yes | Common alias used throughout the app |
| Status | Yes | Active, Inactive, Wishlist, or Archived |
| Sex at Birth | No | |
| Birthdate | No | With precision (Unknown/Year/Month/Day), modifier, and source |
| Birth Place | No | |
| Natural Hair Color | No | |

#### ICG-ID: external vs self-assigned

The ICG-ID is the key everything else hangs off — imports, staged sets and the Contacts register all match on it exactly. Above the field you choose which kind you're entering:

- **Not in external DB** (the default). Type the display name, click away, and an ID is minted for you — checked against every person *and* every uncurated contact before it's offered. It looks like `JD-95@K7R`: the **`@` marks it as self-assigned**. Press the ↻ button for a different one. The field is read-only in this mode.
- **Has an external ICG-ID**. Copy the ID from the external database exactly, e.g. `CX-82HO`. The `@` character is **rejected** here — it's reserved, which is what guarantees a minted ID can never clash with one the external database issues later.

The ID is minted from what you know at the time and is never recalculated, so a `00` in the year position stays `00` even after you fill in the birthdate later. That's expected — don't try to read a birth year out of an existing ID.

**When they later turn up in the external database:** open the person, **Edit → Change ICG-ID**, and paste the real ID. Everything that references the old one (staged sets, import batches) is updated with it, and the person moves out of the "Self-assigned" filter on its own.

### Person Detail

The detail page has two main sections: a **Reference Media Card** at the top and a **tabbed interface** below.

#### Reference Media Card

Shows a link to the person's reference session (auto-created, one per person), plus a preview of the person's **Profile framings**. Click to navigate to the reference session for media management.

#### Profile framings (Profile Manager)

The person's profile photos are organised as a **Profile** group of **framing categories** — **Headshot** plus your other framings (Photo 2, Photo 3, …). They're managed in **one place** — the **Profile Manager** on the person's **reference session** (open it from the Reference Media Card). It shows one card per framing:

- A framing can hold **many** aligned images; the one currently shown is the **representative**.
- When a framing has more than one image, a **★ picker** lets you choose which image is the representative.
- The **Headshot** framing is special: its representative **is the person's avatar** (the ID-card photo shown across the app). Headshot can't be deleted.

Per framing you can:
- **Standardize** → pick a source photo → the **aligner** opens; click the template's keypoints on the source (headshot: **left eye, right eye, mouth**) → it computes the exact rotate/scale/translate to the template targets, shows a live preview (warns if the source is too small) → **Save** bakes a consistently-framed image into that framing.
- **Link** → add an existing photo directly (raw, no alignment).
- **★** → choose which image is the framing's representative (the displayed one; for Headshot, the avatar). With a single image it's the representative by default; otherwise the most recent wins until you pick.

Uploading photos **doesn't auto-fill framings** — framing images are always set explicitly here. Templates (output aspect/size + draggable target keypoints) are defined under **Settings → Catalogs → Motif Templates**; add half/full-body motifs there — no code needed. When editing a template you can drop a **reference photo** behind the keypoint canvas as a visual guide (drag to move, scroll to zoom, rotate + opacity sliders) and place the dots over real anatomy — it's a guide only and never changes the saved geometry. **Pin** it to keep that reference (and its position) for next time.

#### "Already in this category": no more accidental duplicates

Putting a photo into a detail category saves a **copy** of it in the person's reference session. The same photo can sit in several categories (each one gets its own copy), but putting it into the **same** category twice is almost always a mistake. Pulseboard now tells you before it happens:

- **Lightbox, Assign to detail category (<kbd>D</kbd>):** once the person is chosen, a line says where the photo is already used ("Already used for Anna (ABC123): Tattoos · Eyes (aligned)"), and those categories carry an amber dot. If you pick one of them, an amber note shows the existing copy and the button reads **Add again anyway**. Click it only if you really want a second copy.
- **Lightbox info panel:** outside reference sessions, **Used in details** lists every person whose detail categories already hold this photo, so you can see it while browsing a set.
- **Details and Appearance tabs, "Select from any session":** photos already in that category carry an amber **In this category** chip in the picker. If you pick one anyway, the *Save photo to reference* dialog warns you and offers **Save as copy anyway**. *Crop first* and *Annotate* make new images, so they don't warn.
- **Uploading into a category** (drag & drop, the picker's *Upload new photos*, a body feature's upload): if the file is already in that category, nothing is added and a notice offers **Add anyway**. If the file is already in the reference session but not in a category, that existing copy is linked (or selected in the picker) instead of uploading it again.
- **Duplicates you already have:** on the **Details** tab, a category holding the same file more than once shows an amber **N duplicates** pill. Click it to compare the copies side by side and delete the ones you don't need, **one at a time** (click *Delete copy*, then *Confirm delete*). The last copy can't be deleted there, nor a copy that an aligned image was made from (marked with a frame icon). ★ marks the category's representative.

#### Aligned detail photos & the Atlas

The same template alignment that standardizes Profile framings also works for **detail loci** (eyes, a specific pose, …) so they're **comparable across people**. A framing and a locus are both just **categories** with a bound template. In **Settings → Catalogs → Motif Templates**, bind a template to a **locus category** (e.g. *Eyes*).

Once a category has a template, an **Align** button (frame icon) appears next to that category on a person's **Details** tab. Click it → pick a source photo → the same keypoint aligner opens → **Save to category** bakes an **Aligned image** that lands in that category (marked with an *aligned* badge). Aligned images are derived copies kept in the reference session; they're hidden from the raw photo gallery and source pickers so they don't clutter your originals. You can align as many photos per locus as you like. If the photo you pick already has an aligned image in that category, the picker tile says **Aligned here** and you're asked **Align again?** first. Aligning again adds another aligned image; the existing one stays.

The **Atlas** (sidebar) is the pay-off: pick a locus and see **every person's aligned image side by side** — automatically comparable because they share the template's framing. Filter the grid by person; click a tile to jump to that person. (This is the *automatic* counterpart to **Collections**, which are hand-curated.)

**Avatar** (next to the filter, on by default): each image carries a small round avatar of the person it belongs to — on the tiles and in the lightbox, so you still know whose eyes or pose you are looking at while paging across people. The four arrows next to it put the avatar in a corner of your choice (top left by default); **S · M · L** set its size (tiles 36 / 56 / 80 px, lightbox 80 / 128 / 192 px; S by default). All three are remembered in this browser for every Atlas category.

#### Checking your ratings — the Intensity Atlas

A level is never typed — it follows from the act you pick. So the way to check your ratings is to look at **one act across everyone**: below the loci, the Atlas lists every act that has photos, per scenario, by rising level. Open one to see **all its photos from every person and set**, in bands: the act alone and each combination with actlets (*Cunnilingus · giving*, *… · unusual position*) at the level they lift it to, lowest first — **Rising / Falling** turns the order round, on the act page and the list alike, and is remembered. Same next to same — a photo that does not belong stands out. **By person** groups the same photos per person instead (do you rate someone more strictly?).

- **Click a photo** to open the viewer: it rates as in a set — **A** opens the act picker, **P** paints an armed act, the pill shows the photo's level. When you close the viewer the bands update.
- **Select** turns clicks into a selection: **Act…** gives the selected photos another act (the usual picker), **Off ‹act›** takes them off this act — the act stays ticked for the session, the photo's actlet marks for it go — with **Undo**, which brings the marks back too. Esc or **Done** ends selecting.
- Each tile carries the photo's level pill (hover names all its acts) and the person's avatar (the Atlas's Avatar switch).
- **Anchors** — your yardstick: the ★ on a tile (on hover) makes the photo a reference of its band, up to **three per band**. A band's anchors stand larger above it, so every new photo is measured against them. Click ★ again to take it off; taking the photo off the act takes the anchor too. When you rate a photo, **resting on an act in the picker** (the pointer, or ↑ ↓ from the search) shows its anchors beside the list — each with its actlets, level and who is on it — so you can measure the photo in hand against them; an act without anchors shows up to three recent photos as dashed samples.
- From elsewhere: **Check in Atlas** in the catalog's act panel, or the grid icon on an act card of a person's Intensity tab (it opens at that combination).

#### Scale calibration — placing the boundaries by how heavily they weigh

**Atlas → Scale calibration** (button in the Atlas header) places the boundaries of the intensity scale by your
judgments instead of by feel. Each boundary is described by its consequences (exposure, her own part, intimacy with
others, pain, integrity, what she takes in and where, dignity, self-determination, how long it lasts, publicity) — see
*Profiles and references* at the bottom. You judge two at a time: **which weighs heavier for a model, and how much** —
the bar below the two cards, or the keys **1–7** (1 much heavier left … 4 equal … 7 much heavier right). **Backspace**
takes back your last answer of this visit. Every answer is saved at once; leave whenever you like and go on later.

- **Round 1 · Boundaries** — two boundaries with their description and reference photos (choose the reference template
  per boundary under *Profiles and references*). 45 pairs.
- **Round 2 · Trade-offs** — two consequences, all else equal (*pain clear* or *shamed*?); what follows from your
  earlier answers is not asked again. Where something is taken in and what it is are only judged together (*urine in
  the mouth*). About 100 pairs.
- **Round 3 · Anchor and repeats** — the zero anchor (nothing given up) against the lowest boundaries, then a few
  earlier pairs again with the sides swapped, to see how stable the judgments are.

**Recommendation.** A small **▼** above one answer of the bar shows what follows from the scientific background, and
below the bar the reasons for both sides. It is a suggestion: answer as you judge it — where you differ is exactly what
the calibration learns from (each answer keeps which recommendation was shown).

**Contradictions.** If an answer does not agree with earlier ones — a circle (A heavier than B, B than C, C than A), a
repeat that points the other way, or distances that do not fit (much, much, but barely) — a notice appears at once; go
on judging or click **Resolve**. **Contradictions n** next to the rounds lists them all. The dialog shows the answers
involved; change one and it says at once whether the contradiction is gone, or **Keep as intended**. Changed answers
are kept in a history.

- **Round 4 · Photos** (version v2.1) — real photos you collect in a collection named **Kalibrierung** (Collections; set
  it as the quick-add target to add photos with one key). **Wanted photos** at the top shows what the calibration asks
  for and how many you have: two grids *pussy VP × display Z* and *anus VA × display Z* (two photos per cell, one with
  little and one with much commitment) and the further targets (exposure, body function, strain at the pussy UP and at
  the anus UA, arousal signs, Details, publicity). UP can only be set while VP > 0, UA while VA > 0.
  Since 2026-12-24 the grids have the columns **Z3 shown · Z4 presented · Z5 maximal**, and a cell is only asked where
  that display can reach the stage: Z3 (a posture the body takes on its own) up to *vestibule open* / *free* rosette,
  Z4 and Z5 every stage; the others show **—**. Z 0–2 is no column (VP / VA stay 0 there unless something happens). A
  photo graded outside (beyond what its Z reaches, or by the way) is counted under **⚠ outside the core** — a click shows it.
  **Compare with one photo (2026-12-24)** — *Compare* is offered for every category and single photo (ladder, category
  table, card), also with only one photo: then Inside shows that photo large with its axes and Details beside it — click a
  level to change it (saved at once, Ctrl+Z / Undo), rename or value as usual, *+ name it* founds a category from a single
  photo, **→ Between** sets it beside its neighbour in the line-up.
  **Take n new photos** brings newly collected photos in; where a photo shows several women, choose the one meant. Then,
  photo by photo: check the levels on the right (prefilled from the photo's description — correct what is wrong, it is saved at
  once), then set the photo's value on the ruler, with your boundaries as landmarks: click the ruler or **←/→**
  (Shift: steps of 0.5), **Enter** takes it, **Backspace** takes it back. A few photos come again at the end.
  The **photo strip** above the card shows every photo taken in: ○ new (no levels yet), ◐ levels set, ● placed with
  its value; **All · Open · Levels only · Placed** filter it, and a click on a cell or target of *Wanted photos* shows
  only the photos in it (× clears). Click any photo to work on it next. The values you have placed stay as **markers**
  under the ruler — hover one to see its photos and their levels, click a photo to open it. Placing a placed photo
  again replaces its value (the old one is kept as history). During a repeat the photo's own marker is hidden.
  **Hover an axis name** (or focus it with Tab) for its explanation: what it measures, what it does not, every level —
  the photo's level marked. **Hover a boundary** on the ruler for the kind of action it marks and its levels.
  **A photo as an example** (box above the levels): **Category** — type to find one, or *+ Create* a new one (optionally
  with the boundary it exemplifies); one category per photo, × removes it. **Note** — why it is a good example (saved
  when you leave the field or press Enter). **Details** XXS … XXL — the closeness of the lens; not an axis, the fit
  measures its effect and normalises it (pairs of the same pose far and near show it best). The strip narrows by
  category.
  **The value belongs to the category** (since 2026-12-21): placing a photo that has a category places the whole
  category by that photo (it becomes the reference photo, ★); every photo of the category takes that value, moved by
  its Details against the reference photo's (XXS −0.5 … XXL +1.0 until the fit measures it). A photo without a category
  is its own single category. The card says what you place ("You place the category … · placed by this / another
  photo", and the photo's own earlier placement as evidence). Giving a placed photo a category that has no value yet
  brings its value along; joining a placed category, the photo takes the category's value and its own stays as
  evidence. When the reference photo leaves its category, its value goes with it and the category waits under *Place
  again* (old value struck through). A repeat is blind (no category shown) and only checks the earlier placement.
  **The ladder** below the ruler lists every category and single photo low to high with all its photos: the value, the
  gap to the row before, the boundaries as blue divider lines at their value, ★ the reference photo, an amber ring when
  a photo's own placement lies more than 1 away, what differs inside (axes, Details) and the range of the photos' own
  placements; *exemplifies* links a category to a boundary (with how far it lies from it). At the bottom: *Place again*
  and *Not placed yet*. A click on a photo opens it on the card. **History** (beside the ladder's title, off by
  default, remembered per browser) shows the photos' own earlier placements — the amber ring, the range of own
  placements and "this photo alone" on the card; off, only the category values count on screen.
  **Anchor guide (2026-12-22)** — the book icon beside the VP / VA select opens every anatomy anchor against stages
  1–3 in one table. It opens with an "at a glance" table — each anchor's mechanism name (G1 **Shell** · G2 **Seam** ·
  G3 **Drape**, beside the old names covering · taut inner · slack inner), the mechanism in one sentence and its stage-3
  sign (yawning · groove · pink) — and the quick test (outer labia cover everything at rest? → Shell; else inner labia
  hold together when opened? yes → Seam · no → Drape). Then each anchor defined by how the opening behaves, its typical forms (soft closed, classic flush,
  delicate curtain …) and a test, the full sign per stage and your example photos (double-click opens one); above it the
  two questions that choose the anchor, below it the reading rules (3 vs 4, asymmetry, hidden, "anchor?" in the note). The column
  of the photo's stage is marked, the cell this photo exemplifies ringed. It only shows.
  **Z — how far the pose is about the region (2026-12-23)** — *incidental*: visible, the pose is for something else ·
  *shown*: the pose is there to show it, in a posture the body takes on its own · *presented (laid open)*: beyond
  showing, she offers it — the body is arranged for it (pelvis tilted to the camera, bottom pushed out, legs wide or
  pulled back) · *maximal display*: the offering pushed to the limit. Tests in the hover help: would she sit, kneel or
  lie like this without a camera? yes → shown, no → presented; could it go further? yes → presented, no → maximal.
  **Z becomes Address (2026-12-28)** — Z now reads her *intention to show* (film theory: the picture addresses the
  viewer), from her signs only: orientation, arrangement, gaze, hands, holding — not how much is seen (VP / VA), not how
  extreme the pose is (M), not the crop (Details). *covered or not relevant* (still under clothing, or not in the frame)
  · *hinted* (bare, hidden by her own pose or its angle) · *visible* (part of an almost natural pose, e.g. a nude
  full-body shot) · *shown* (on purpose, sharing her address with face or body) · *presented* (the point of her pose, a
  further sign points there) · *flaunted* (every sign points there, shown off without reserve). The tests are in the
  hover help; the pose-based tests above are replaced by them.
  **Z has a range (2027-01-01)** — Address is graded while she shows, flaunts and passes into opening; once she is
  clearly in the opening (strain 2 or more at either opening: visibly taut, or something in her) the act carries the
  load and Z is *beyond its range*: the card greys it with the reason (a level you set before stays stored but no
  longer counts), Compare marks it ⊘, the suggestion and the fit leave it out, Gaps does not ask for it, and the sort
  workspace neither offers such photos on Z nor shows them as level examples (it says how many it left out). Strain 1
  — the first tension by hands, fingers or a spreader meant to open — is the transition: Z still counts there. Hands
  that only arrange, frame or rest are no strain but a sign of Address; a pose alone stays strain 0 however far her
  anatomy opens.
  **n.a. on Z (2027-01-02)** — while sorting Z, a photo whose strain is not set yet still shows as untouched. Drop it
  on **n.a. — strain 2+** below the levels (or press **N**): choose the opening and its strain (UP / UA 2 …); when
  VP / VA is still missing it asks that level first (UP needs VP in view). Both are saved in one step (one undo), the
  photo leaves Z's reserve and counts under "beyond Z's range". Do not set Z 0 as a placeholder — 0 means covered / not
  in the frame and would count if the strain were taken back. A light pull or the pose alone (strain 0–1) keeps Z:
  sort it into a level.
  **The n.a. basket shows its photos, parking (2027-01-02)** — the basket now holds its photos as thumbnails, each with
  its strain (UP 2, UA 3 …), and a count in its title. If you do not want to give the strain yet, choose **Later — only
  park** in the picker: the photo leaves Z's reserve and lies in the basket with **?** (reason open). Parking is kept in
  this browser only (localStorage), stores nothing in the calibration and does not reach the fit. Click a basket photo
  to give or change its strain; ⌫ on a parked photo (or dropping it on the reserve) puts it back into the reserve, and
  sorting it into a Z level ends the parking too.
  **Sort by axis (2026-12-28)** — the switch **Card | Sort by axis** above round 4. Sorting takes one axis at a time:
  pick its tab (E, Z, VP, UP, VA, UA, M, U, F, R, O, Details — each with "set / chosen"), then lay photos into the
  bucket of their level, judged against the photos already in it. Each bucket shows *count / target* — the target
  ("Soll") is 5 unless you type another; fill every level with good examples, the rest stays in **All photos**. A photo
  is *chosen* once anything is set on it; for the next axis the strip **Chosen, no level here yet** comes first, so
  every chosen photo ends with all axes. Keys: ←/→ choose a photo, 0–9 put it into that level, ⌫ takes the level
  away, Enter opens it on the card; dragging works too, and on a phone tap the photo, then the level's name. Ctrl+Z /
  **Undo** take the last change back. Some levels follow from rules — Z ≤ 2 without strain → VP / VA 0, an opening at
  0 → its strain 0, dressed and covered (E 0, Z 0) → publicity 0: they are framed dashed in light blue and marked
  *rule*; putting the photo into a bucket yourself makes the level yours, taking it away lets the rule fill it again.
  **Gaps** lists the chosen photos that still miss axes (a chip opens that axis). Since this round a 0 you set is a
  decision of its own: on the card each level has *– not set –*, an unset axis is framed amber, a rule value carries
  the *rule* tag.
  *(The layout described above — strips on top, buckets below — is replaced since 2026-12-31 by the workspace below;
  keys, rules, targets and Gaps stay.)*
  **The sort workspace (2026-12-31)** — **Sort by axis** opens full screen with three zones always in view:
  - **Reserve** (left): first *Begun, open here* (photos with other axes set but not this one — they complete a
    profile), then the untouched photos grouped by woman · set (collapsible). Photos are shown uncropped. Photos already
    sorted on this axis leave the reserve; *also sorted* brings them back with their level as a badge. Drop a photo here
    to take its level away.
  - **The chosen photo** (middle): large, double-click or the wheel zooms; below it the woman · set, its other axes and
    Details as chips, and **Card** (Enter) opens it on the card.
  - **Levels** (right): each with number, name, its definition, *count / target* with a bar and up to four of your own
    photos (rule photos only counted as *+n by rule*); the axis' full explanation on the ⓘ.
  - **Compare**: rest the pointer on a level ~0.3 s — or drag a photo over it — and the middle splits: your photo left,
    the photos of that level right at the same size (‹ › or ↑/↓ browse them). Leaving the level closes it; a click (or
    **Shift+0–9**, or the pin icon in the level's header) pins it, Esc unpins; over a pinned level's photo the mouse
    wheel browses its photos (the wheel over the level column keeps scrolling the column). In the comparison, **Put it here** sets the level; a photo of the level can be
    dragged into another level or back into the reserve.
  - **Dragging (2026-12-31)** — the large photo in the middle can be dragged into a level too (zoomed in, a drag moves
    the view instead); a photo you just put into a level shows first among its examples; dropping something that is not
    a calibration photo shows a hint instead of doing nothing.
  - Keys: **0–9** put the photo into that level and the next one of the reserve comes · ←/→ choose · ⌫ take the level
    away · Enter card · Ctrl+Z undo · Esc unpin, then close. On a phone the zones stack; tap a level to compare, then
    *Put it here*.
  - **Z worth a second look (2026-12-31)** — a photo with Z ≤ 2 while something happens at an opening (UP / UA 2 or
    more) or it is open (VP from 5 *entrance open*, VA from 6 *ring open*) gets an amber **Z?** (reserve), an amber
    ring (level examples), **⚠ Z?** under the photo, a ⚠ in Compare and a line under Z on the card. It is only a hint:
    acts do not raise Z by themselves — usually they are done for the viewer (Z 4–5), but a self-absorbed moment stays
    low. Nothing is set.
  **Managing the calibration photos (2026-12-23)** — too many similar photos add nothing. **Manage …** at the end of
  the strip opens every photo in large thumbnails, grouped by woman and set (a switch turns the groups off; *Untouched* /
  *Worked* narrow it). A click marks a photo, a double-click shows it full screen; **Remove N photos** takes the marked ones
  out of the calibration *and* the collection "Kalibrierung" (they stay in the library). Untouched photos go at once and
  **Undo** in the notice brings them back; worked ones (levels, Details, note, a category, own values, an anchor example)
  first show what they lose and go only with *Remove for good* — no undo, only a backup keeps it. The reference photo ★
  of a placed category cannot be marked: make another photo its reference first (Compare → Make reference). On the card,
  **Remove from calibration** does the same for the open photo (a worked one asks first) and moves on to the next.
  **Viewing a photo large (2026-12-22)** — a double-click on any photo of the calibration (the card, the strip, the
  ruler, the ladder, the category table, the anchor examples, Compare and the line-up) opens it full screen; a
  double-click there zooms in (the full resolution loads), drag to pan. The viewer only shows — nothing can be changed
  there, and no key reaches the page behind it. Esc, × or a click beside the photo closes it (Compare stays open).
  **Browsing in the viewer (2026-12-24)** — ←/→ (or ‹ ›, a swipe on the phone) go through the photos the opened one
  stands among: in the strip the photos as filtered (*Open* = all not placed yet, a category chosen = its photos), in a
  ladder row, Compare or the ruler the category's photos, in the category strip, line-up and table the reference photos
  of the categories, in Manage the woman · set group, under a VP / VA stage its examples; *2 / 7* shows where you are, the
  ends stop. Not while zoomed (zoom out first). **Assess** (or Enter) makes the photo shown the photo on the card —
  Compare and Manage close, the page scrolls to the card.
  **Changing a photo's category asks first (2026-12-27)** — when the photo on the card already has a category, a click on
  another tile does not move it at once: the tile asks *Move to “…”? from “…”* — **Move** (Enter) or **Cancel** (Esc). A
  photo without a category still goes in with one click. Every category change (tile, ×, *Move to …* in Compare) can be
  taken back: **Undo** under the categories or Ctrl+Z (the same list Compare shows — Details and level changes too).
  **Suggested value (2026-12-27)** — to approach a photo from two sides, the card shows in teal what the model says:
  a band on the ruler (the model's value ± how far it misses your values on average) and below it *Suggestion 4.3
  (3.9 – 4.7)* with what each set axis is worth alone (*VP vestibule open 2.1 · UP clear 1.2 …*; together they saturate,
  they do not add). Axes the model cannot weigh yet are listed as *still open* — they are not worth nothing, there is just
  too little data. The ▲ under the ruler and the *nearest* line are the three placed categories whose axes are closest
  (with *≠ axes* where they differ). Your own value stays rose; nothing is taken over. The model learns from every
  placement (it is recomputed after each one, a second or two) — so the suggestion also pulls towards what you did
  before: switch **Suggestion** off (beside *Take*) to judge blind first. The single-photo workbench in Compare shows
  the same value beside the axes.
  **VP / VA only where the region matters (2026-12-24)** — grade the opening only when the pose is there to show it
  (Z 3 and up) or something happens at it (UP / UA). Seen only by the way (Z 0–2, the focus elsewhere) leave it at 0
  (*not in view / not relevant*), however much shows — Z and E already carry that sight. Grading a region says it counts:
  both VP and VA graded = both in view and both relevant. A graded opening at Z ≤ 2 without strain shows a hint (⚠ in the
  Compare strip) — a reminder, not a lock.
  **The card and the workbench (2026-12-23)** — the card follows the way of working: the **axes** first, the **Details**
  under them, then the **Category** as a strip over the whole width — every category as a tile with its reference
  photo ★, name, value, number of photos and how this photo fits it (*= all*: its levels lie within the category's
  range on every axis; *≠ Z VP*: outside on these). **similar** puts the nearest first, **by value** orders them like
  the ladder (remembered per browser); typing filters by name and offers *+ Create “…”* with the boundary it
  exemplifies; a click puts the photo in, × takes it out, a double-click shows the reference photo full screen; the
  **Note** below. **Compare is a workbench:** a category's name is renamed in place (✎ or double-click; a single
  photo has *+ name it*, which founds a category with it), its value is typed (↑/↓ 0.1, Shift 0.5), and in the axis
  strip each side's level is clicked to choose another (on an equal line the small ▾ at either end) — **←** lets the
  left photo take the right one's level, **→** the other way; the Details the same; *all axes* shows the axes 0 on
  both too. Everything is saved at once; the line at the top right names the last change, **Undo** or **Ctrl+Z** takes
  it back (a dropped anchor example stays dropped; naming a single photo is undone by moving it out).
  **Compare (2026-12-22)** — full screen, for sorting by eye. *Compare* on a category row of the ladder (or *Compare
  with its photos* on the card) opens **Inside a category**: the reference photo ★ fixed on the left, one of its photos
  on the right — ←/→ (or the arrows, or the filmstrip) goes through them; between them the axes as a mirrored table:
  the left photo's level text on the left, the right photo's on the right, the axis in the middle with ▲ (heavier on
  the right), ▼ (lighter) or ≠ (another category of H) and the levels small (5→6), the heavier side's text bold; an
  equal axis is one muted line with its text once (*Z = laid open*); the Details last, the same way.
  *★ Make reference* places the category by the photo on the right at its current value (no value changes, only the
  ★ moves); *Move this photo to …* puts it in another category or alone. *Line-up · compare categories* at the top of
  the ladder (or the tab) opens **Between categories**: every placed category in a row by value, one photo each; click
  two to compare (the lower value stays left; *only categories* hides single photos). Below, two stacks: **A/D** cycles
  the left, **←/→** the right, **Tab** goes to the next neighbour pair; the axes compare the two photos shown, with each
  category's range greyed beneath. **Swap** (**X**) exchanges the two values, **−/+** moves one by 0.1 (Shift-click
  0.5) — each a new placement through the category's reference photo. **Esc** closes.
  **Categories (2026-12-22)** — the folded section below the ladder lists every category, empty ones too, by value:
  its reference photo, name, description, boundary, number of photos and value. Click the name or the description to
  edit it in place (**Enter** saves, **Esc** cancels; Shift+Enter a new line in the description) — the description
  says what defines the category and stands above the photos in Compare. **+ New category** creates one (optionally
  with its boundary). **Delete** works only for an empty category; **Merge into …** moves all its photos into another
  category and deletes it — the target keeps its value and ★ reference photo (an unplaced target takes the merged
  category's value and reference photo); the dialog shows the outcome before you confirm.
  **VP / VA — how far she is opened (2026-12-22)** — the stages measure her opening, not the deepest structure one
  happens to see, because the same opening shows differently by anatomy. VP: *closed* (as at rest) · *apart* (the
  first layer moves) · *free* (the inner layer lies free) · *vestibule open* · *entrance open* · *inside* · *depth* ·
  *cervix*. Stages 1–3 have three **anchors**: *covering* (full outer labia — *free* shows as the outer labia yawning),
  *taut inner* (prominent inner labia that stay together — the groove between them standing free) and *slack inner*
  (pink showing between them); from *vestibule open* on the sight is the same for everyone. VA the same with two
  anchors by the cleft (*full / deep* · *slim / flat*). Below the VP / VA select the card shows the set stage's anchors
  with their sign and your example photos; **this photo** marks the photo as that anchor's example (two per stage and
  anchor; one anchor per photo and axis — another moves the mark). When its stage changes, the example is dropped and
  a notice says so. Hovering the axis lists every stage with its anchors and example photos. The labia form itself is
  never valued — it only tells which sign to look for.

The present value of a boundary is never shown while you judge. The first answer freezes the version: its consequences
and profiles stay as they were judged. The values are worked out from all answers afterwards and only taken into the
catalogue after a review.

#### The Spheres map — the whole catalogue at a glance

**Atlas → Spheres map** (button in the Atlas header) draws the spheres catalogue on the one scale 0 … Max:

- **A lane per strand**, grouped by sphere (Display, Use, Sexual); its **steps** are points in their heat colour, with their code (D4, O1 …) above.
- **Dashed lines** are the sphere's **boundaries** (S1, S2 … — point at the tag for the title).
- **Presets** (Blowjob, Facefuck, DP …) stand as named diamonds under their lane, at the value they give the first woman, without extras or signs.
- **Abuse** is the shaded band at the top of the scale: a frame ticked on top of a step in Use or Sexual — the higher counts. Its steps share the last lane.
- **Self · Receives · Gives** switches the role the values are drawn for; steps without that role turn into dashed circles. **+ Man** adds a step's bonus for a man among the others.
- **Point at a step** to see how far its strand's modifiers carry it (the line to "up to"); **click** it for the breakdown on the right: the base, what raises it (each modifier at its highest option, the object, the presentation), what lowers it, and what the people add on top (several at once). **Edit in the catalogue** opens the strand in the spheres editor. Clicking a preset shows its value line by line.

#### Checking the levels themselves — the Level wall

The act pages check that the right photos carry an act; the **Level wall** (button next to Rising / Falling in the Atlas's Intensity section) checks that the **acts sit at the right levels**. It is a table: a **row per level** (every half step, empty ones thin, so distances read true), a **column per scenario** (Solo, G-G, …). Every act and every act · actlet combination you have rated stands in its cell with its **anchors** — or, while it has none, its three latest photos as dashed **samples**.

- **Down a column**: are the steps right within a scenario? A combination shows its step, e.g. **+0.5 Arched** under *Pose*.
- **Across a row**: is the same level as intense in another scenario?
- **Point at an entry** (or focus it): its act's whole family lights up — the act and all its combinations — and everything else dims, so you see one act's steps against its neighbours.
- **Click an entry** to open its panel (from the right; on a phone from below): the photos larger, the act's **level** and the **points** of its actlets, editable as in the catalog. It says beforehand how many entries a change moves; after it the entry jumps to its new row while the panel stays open. **All its photos** opens the band in the Atlas. Esc closes it.
- **Show catalog gaps** adds the catalog's acts that have no photo yet, empty, at their level.

#### Comparing large, side by side

The wall shows where entries sit; to judge whether a step **holds**, open two to four of them large, next to each other — the way a grading atlas puts its standard photographs beside the case.

- **From the wall**, an entry's panel offers three presets: **Its steps** (the act alone and all its combinations), **This level** (the same level in every scenario), **Neighbours** (the nearest level below and above in its scenario). Or pick freely: the **+** on an entry (bottom right of its card) puts it in the **compare tray** at the bottom; **Compare side by side** opens it from two entries. The tray is remembered — it is still there when you come back to the wall.
- **From an Atlas act page**: **Compare bands**.
- **On the stage itself**: **+ Add** searches every act and combination rated, in any scenario (type a name, a scenario or a level — e.g. *Visible Pussy*, *Spread Legs*, *Showing Pussy*); the **✕** in a column's header takes it off. The link follows, so Back and a bookmark keep the selection. Up to eight entries.
- Each **column** shows one photo large (anchors first, ★ in the strip below), its level and step, and the act's level and the actlets' points to edit — the columns re-sort by level when you change one. **←/→** or the strip pages a column; **1–4** picks the column the keys act on.
- **📌 Pin** a column as your reference: it stays first and holds still while **Shift+←/→** pages all the others — measure each candidate against it.
- **★** (or **A**) makes the photo shown an anchor of its band (up to three).
- **Blind** (**B**, from two columns) tests your eye against the ladder: the columns are shuffled and named **A, B, C…** — no act, no level, no points. Put them in order **low → high**: drag a column's header (drop on the left or right half of another), or choose it (**1–4**) and move it with **[** / **]**; **=** holds it equal to its left neighbour (again: unties). **Reveal** (**⏎**) shows the names and levels in *your* order and marks every column where you and the ladder part — *the ladder puts it above B*, *holds it equal to C*, *parts it from D* — with the level and points to correct right there. **New round** (**N**) shuffles again; **Sort by level** (or **B** / **Esc**) leaves. Nothing is stored.
- **Link zoom** (**Z**) zooms and pans every column together; **Anchors stacked** (**S**) shows each column's anchors one under another instead. **2 / 3 / 4** sets how many columns fit the screen (more scroll sideways; a phone shows two). Esc goes back.

#### Sharper aligned images from the originals (HD re-bake)

To save space, Pulseboard stores a downscaled (≤4000px) version of each photo, not the original. That's fine normally — but when a template **zooms into a small locus** (eyes especially), the aligned image can look a touch soft, because it was cropped from the downscaled copy.

If the photo came from your archive, you can refine that aligned image from the **full-resolution original** — same framing, sharper pixels — without re-doing any clicking:

1. On the **machine that holds the archive** (where you run the scan), run the re-bake agent — the same way you run `archive-scan.ps1`:
   `.\archive-rebake.ps1 -BaseUrl <app> -ApiKey <key> -Tenant <tenant>`
   (add `-DryRun` to preview, `-PersonId`/`-SessionId` to scope, `-Force` to redo). It's pure PowerShell — no Node needed.
2. Or **chain it onto a scan** so the archive paths are freshly verified first: `archive-scan.ps1 … -Rebake` (add `-RebakeForce` to redo). A normal scan also prints how many images are eligible.
3. The agent finds every aligned image whose original is reachable, reads the original off disk, replays the exact alignment at full resolution, and replaces the image in place. The multi-GB originals never leave your machine — only the small refined result is uploaded.

(A cross-platform Node equivalent, `scripts/archive-rebake.ts`, is also available if you prefer it.)

Refined images carry an **HD** badge (Profile Manager, Details tab). **Maintenance** shows an *"HD re-bake eligible"* count — how many aligned images could still be sharpened — and a normal scan run prints the same nudge when there's anything to do. Photos you uploaded directly (no archive original) simply aren't eligible — their stored copy is already the best that exists.

#### Choosing an image (big-preview picker)

Whenever you pick a photo for a task — a source to standardize a slot, a photo for a tattoo/piercing, or media to add to a set/collection, or photos as evidence for an act — the picker opens as a **full-screen split view**: the thumbnail grid on the left, a **large live preview (loupe)** on the right.

- **Click** a thumbnail to preview it big; **←/→** to step through; **double-click the preview** (or pinch) to **zoom and pan** for fine detail (sharpness, a small tattoo).
- **Choose deliberately:** *Select this* for single-pick tasks; a **checkbox** on each tile (and *Select* in the loupe) for multi-pick tasks, then the **Add/Save** button.
- **Compare two:** press **Space** or *Compare* to add the current photo to the compare tray; with two marked, **Compare side-by-side** shows them next to each other (each zoomable) so you can **pick the winner**.
- On phones the split view collapses to a **Quick-Look**: the grid fills the screen, tap a tile for the big preview, back to return.

(The collection picker also keeps its **desktop drag-to-add panel** beside the gallery for quick bulk adds.)

#### Intensity gauge (header)

In the header's KPI box, **INTENSITY** (ADR-0036; it replaced CP/WCP on 2026-10-21) shows the person's **peak** — the highest intensity across their sessions — as a number and a bar of ten segments (a half step fills half a segment). The red dot and **ø** are the **mean** of their sessions' intensities. "—" while nothing is recorded.

#### Tabs

**Intensity** (once the intensity catalog has acts; the badge counts their sessions with intensity)
Image-led (2026-11-28): what the person has shown comes first, the whole catalog only on request.
- **Peak** — the peak in its heat colour beside **the photo of their strongest act** (click: the viewer opens
  there), the session it came from, one line of story (*since 2019 · 12 sessions · 39 acts · ★ 7 first times*) and
  the peak per scenario as chips. A person's *Max* in a session counts for the overall peak, not for a scenario.
- **Shown — by level, highest first** — a ladder: a **band per level**, its header (level in heat colour, the
  scale step's title, *N acts · M photos*) sticking while you scroll, a heat stripe down its side. The intensity
  **boundaries** are named lines between the bands (*Integrity · 8.5*), each heading the zone of levels from it up
  to the next boundary. Two views of the same bands (remembered per browser):
  - **Acts** — a card per act: a mosaic of its photos (one large, two beside, *+N* for the rest), its name,
    *Solo · 14 photos · 3 sessions · since 2021*. Acts reached without photos stay in their band as dashed ghost
    cards (*no photos yet*).
  - **Photos** — every photo, in justified rows under its act (*Fisting · Solo · 8 photos*); a photo showing several
    acts appears once, under its highest. Click any photo to open the viewer there.
  **All · Solo · G-G …** filters by scenario (empty bands disappear). To jump between levels: on a wide screen the
  **rail** at the right (the scale 0 to Max, a dot per level — larger with more photos — the boundaries as ticks, the
  band in view marked); on a phone a row of level chips sticking at the top.
- **The viewer** — a click on a card (or the peak photo) opens it in place: that act's photos across all
  sessions, then on into the next act, highest first — the same walk in both views; **Browse all** starts at the
  top. A badge names the photo's act(s) and *act k of n*; **O** (or the link top left) goes to the set it comes
  from. A photo showing several acts appears once, under its highest.
- **Course** — a bar per session, oldest first, to its intensity; **★** where an act came for the first time.
  Hover a bar for its acts, click to open the session. Sessions without a date (or with an unknown one) follow at
  the end under *undated* and never count as a first time; partial dates show as recorded (2020-03, 2019).
- **N of M acts reached — show the whole catalog** — collapsed (remembered per browser). Opened, the catalog as
  they filled it: rows are the levels that hold acts, a column per scenario; a reached act shows **the date it first
  came** and **in how many sessions** (click: that first session); acts not reached are outlined.
- Recording happens on the session, in the Intensity panel beside the photos — or on a set, where the same panel saves on its session.
- **On the person's Intensity tab** each combination of act and actlets shown on photos is its own card in the ladder (*Flaunting Pussy · Close-up + Wide*) at the level they lift it to, with exactly its photos; the act alone keeps the photos without actlets.
- **Actlets** (2026-11-29): under a ticked act (one person selected) its actlets are checkboxes — tick one when it happened even without a photo; "· N 📷" says on how many photos it is marked. Unticking one takes its marks off the photos too. An act counts at its **best occurrence**: each evidence photo with the actlets marked on it added up, or an actlet ticked without a photo — then extras, the cap and Max as before.
- **Filtering** (once the catalog has acts): /people has a **Peak intensity** filter, /sessions and /sets an
  **Intensity** filter — *Anything recorded*, ≥ 3, ≥ 5, ≥ 7, ≥ 9, *10 · Max*. For any value or a scenario use
  the query box: `intensity>=6.5`, `intensity:G-G>=5`, `act:Topless`. Next to it, **Rated** (2026-10-25) —
  *Not rated yet* (no model has an act) and *Rated* (a model has an act, or the Max extra — extras alone don't
  rate); in the query box `rated:unrated`, `rated:rated`. There is **nothing to confirm** (2026-11-28): intensity is
  like tagging, never finished — every tick is the rating, you refine it in later passes and correct mistakes.
  The retired `rated:review` and `rated:done` still read as `rated:rated`. Only the models count, not someone only
  appearing; a set takes its sessions together.
- **Retired (2026-12-02):** *Rate these* (the rating queue) and *Intensity preset…* for a selection of sessions or
  sets — every set gets looked through in its gallery anyway, and rating from the photo leaves it linked.

**Overview**
- **Showcase** — the person's best photos as a mosaic: one large tile and the next ones beside it (desktop 7,
  tablet 5, phone 4; the last tile shows **+N** for the rest of the pool of up to 48). The order is the way you
  marked them: **Iconic** first (in the order you tagged them — the newest leads the large tile), then **★
  Favorite**, then **Outtake**; a small chip on each tile says which. The rest is filled with photos from the
  person's sets **at random, two per set in turn** — every set gives two photos before any gives more, so one big
  set doesn't crowd out the small ones. Never reference/headshot photos, damaged pictures (red frame) or edited
  copies.
  Iconic photos stay in front; everything else **changes once a day**, so the page stays fresh but doesn't jump
  around on every visit. A photo counts as showing the person by the same rule as `person:` in the tag filter
  (on camera in its session and not hidden from it, or linked directly).
  - Click a tile (or **All N**) to open the lightbox over the whole pool. Setting ★ or the `iconic`/`outtake` tags
    there moves the photo up in tomorrow's showcase (an iconic photo moves to the front at once).
  - **Random · Best** — the switch in the Showcase heading; the filled one is the selection shown.
    **Random** ignores your marks and deals the person's production photos (two per set in turn, so you
    see across their whole work); the **⤮** segment on the Random pill (Shuffle) deals a new 48 with every
    click — and from Best it switches to Random with a fresh deal; it never moves, so you can keep the
    pointer on it. Marked photos keep their chip. **Best** is the selection above. The page opens in **Random**, with a new deal on every visit
    (in Best for a person whose photos are all in reference sessions); switching back and forth keeps
    each selection as you left it.
  - **▶ Slideshow** plays the pool full screen, each photo whole, cross-faded with a slow zoom (still when your
    system asks for reduced motion). **Space** pauses, **← / →** step, **Esc** closes.
- **Known for** — the person's sets as posters: your highest-rated first, then the newest (8). Each opens the set.
- **About [Name]** — editable bio section with Markdown support (see [Bio & Markdown](#bio--markdown) below)
- History — collapsible era timeline (one card per phase, baseline first; auto-created "draft" eras are flagged with an amber pill until you curate them)
- Digital Identities, Notes & Tags

#### Bio & Markdown

The About card on the Overview tab supports **Markdown formatting** and **embedded photos**.

**Editing:** Click anywhere on the bio text to enter edit mode, or use the Edit button. The textarea auto-sizes based on content length (6–20 rows).

**Supported Markdown:**

| Syntax | Result |
|--------|--------|
| `**bold**` | **bold** |
| `*italic*` | *italic* |
| `# Heading` | Heading (levels 1–6) |
| `- item` | Bulleted list |
| `1. item` | Numbered list |

**Embedding Photos:**

You can embed photos from the person's reference session directly into the bio.

1. In edit mode, click the **camera icon** button to open the photo picker
2. Click a thumbnail to insert it at the cursor position
3. The inserted tag looks like: `![w150 left](media:ID)`

**Image sizing** — control width by changing the number after `w`:

| Tag | Width |
|-----|-------|
| `![w80 left](media:ID)` | 80px |
| `![w150 left](media:ID)` | 150px (default) |
| `![w300 left](media:ID)` | 300px |
| `![w600 left](media:ID)` | 600px |

You can also use named sizes: `small` (200px), `large` (600px).

**Image positioning** — control how text wraps around the image:

| Keyword | Behavior |
|---------|----------|
| `left` | Image floats left, text wraps on the right **(default)** |
| `right` | Image floats right, text wraps on the left |
| `inline` | Image sits inline with text, no wrapping |

**Examples:**

```
![w150 left](media:abc123)    → 150px wide, text wraps right
![w300 right](media:abc123)   → 300px wide, text wraps left
![w80 inline](media:abc123)   → 80px wide, inline with text
![small left](media:abc123)   → 200px wide, text wraps right
```

Only photos from the person's reference session can be embedded — external URLs are not supported.

**Appearance**
- Current physical state (height, weight, body type, ethnicity, hair color)
- Extensible physical attributes with Natural/Enhanced/Reduced/Restored status badges
- **Body Features** (Phase G Slice 11) — one unified card replaces the separate Body Marks + Body Modifications cards. Subsections (● Body Marks / ● Body Modifications) only render when there's at least one entry of that type — empty categories disappear. The footer `+ Add body feature` opens a type-picker popover (Tattoo / Scar / Mark / Burn / Deformity / Other for marks; Piercing / Stretching / Branding / Scarification / Implant / Teeth / Jewelry / Other for modifications); clicking a type opens the matching add sheet pre-selected.
- **Expanded row view** (Phase G Slice 12) — clicking a body feature row expands it into a 4-section panel: an action toolbar (pin / photos / edit / delete) plus a prominent **Status pill** (● Present / ▲ Modified / ○ Removed / ◐ Overgrown) at the top-right; then labelled **PROPERTIES** (folded current values from the event log — motif / colors / size / description for marks; material / gauge / description for modifications), **PHOTOS** (thumbnail strip — the **first photo is the cover** shown on the body-map hover; hover any other thumbnail and click its ★ to **Set as cover**, also available in the photo lightbox), and **LIFECYCLE** (dot-line event timeline plus a textual `+ Record event` button). Sections with no content are hidden entirely.
- **Body map Level-2 interactivity** (Phase G Slice 13) — the right-column body map is now linked to the Body Features list. **Click a region** to filter the list to features in that region (a `Region: <name> ×` chip appears at the top of the Body Features card; click the × to clear). **Hover a region** to glow the matching list rows; **hover a list row** to highlight its region on the map. The map's region tooltip distinguishes removed features (outlined dot, strikethrough label) from present ones (filled dot).
- **Region hover tooltip with image** (Phase G Slice 14) — hover a body region for ~300ms and a bounded tooltip appears with a focal-cropped thumbnail + type pill + region + description for each feature at that region. **Click a feature in the tooltip** and the page scrolls to its row and briefly highlights it. Regions with no attached photo show a quiet "no photo" placeholder.
- **Hero body-feature chips** (Phase G Slice 15) — the hero panel surfaces one subtle pill per distinct body-feature type the person currently has (e.g. `tattoo`, `piercing`). Three tattoos = one `Tattoo` chip — purely binary presence, no count. Amber for marks, teal for modifications. Driven by a derived cache column so a chip appears the moment the first instance is added and disappears when the last one is removed. Clicking the chip group jumps to the Appearance tab.
- Surgical changes to a status-bearing scalar attribute carry a per-delta **Kind** (Augmentation / Reduction / Reversal), driving the Enhanced / Reduced / Restored status badge (ADR-0007/0018)
- Folded chronologically from era history (latest delta wins per attribute — see the History panel for the full timeline)

**Details**
- Only visible when media categories exist
- Expandable groups of media categories (Physical Features, Body Marks, Body Modifications)
- Each category shows a photo count badge
- Click to expand and view a gallery for that category

**Career**
- **Catalogue stats strip** (top of the tab, collapsed by default) — a
  gap/completeness view comparing what the biography *claims* against
  what you actually hold. The collapsed header shows the covers total
  (`Have / Claimed covers · %`); expand it for a table with three rows —
  Photosets · Videos · Covers (covers = photosets + videos, always
  derived) — across the columns **Claimed · Promoted · In pipeline ·
  Verified · Recorded · Missing**. *Recorded* = Promoted + In pipeline
  (matches the timeline length); *Missing* = Claimed − Recorded (0 shows
  green, any shortfall amber). The Photos / Videos type tabs also carry a
  `have/claimed` badge.
  - *Claimed* figures are auto-parsed from the imported biography line
    ("… Y photosets, Z videos") into editable fields on the person
    (**Edit ▸ Claimed photosets / Claimed videos**, with a free-text
    **Claimed figures — source** note for where the numbers came from —
    shown under the table). Once you edit any of them by hand they're
    protected — a later re-import won't overwrite your values. *In
    pipeline* counts active-pipeline staging sets (PENDING/REVIEWING/
    APPROVED) that aren't already matched to an existing Set — the same
    rows the timeline shows, never double-counting a shoot already
    promoted. *Verified* is the subset of those whose archive folder is
    confirmed on disk (so Verified ≤ In pipeline).
- Unified chronological timeline that blends Promoted Sets and the full
  in-pipeline set of Staged StagingSets (PENDING · REVIEWING · APPROVED,
  excluding shoots already matched to a promoted Set) per the type tab
  (Photos / Videos — defaults to Photos, remembered per person)
- Each row: cover thumbnail · `yyyy-mm-dd · channel · count · age` ·
  **title** + a confidence-graded status pill (`PROMOTED` emerald /
  `APPROVED` cyan / `IN REVIEW` amber / `PENDING` blue) + archive pill
  (green `In archive` / slate `Linked` / red specific issue) + rating
  stars. Multi-cast sets show a 3rd line listing the other models
  (the viewer themselves is omitted)
- **Appears in** (ADR-0037) — below the timeline, the sets this person only
  appears in (role *Appearance* in the session), by year. They are not part
  of the career's counts, the Sets figure in the header, labels or Known for.
- **Promote an approved set right here** — every approved set carries a
  green **Promote** button (bottom-left on the gallery cover, at the right
  end of a list row). Clicking it first checks what a promote would do and
  says so: *Creates a new set* or *Adds to the existing set X* (only an
  exact match in the same label is ever added to). Confirm with
  **Promote** — the set turns solid green in place and from then on opens
  the set page — or take **Open in staging** to look closer first. The
  button only sits on approved sets; pending and in-review sets still go
  through Staging Sets.
  - **Safelock — the whole cast must be in the app.** If anyone in the set
    is not yet a person in the app (no curated person with that ICG-ID),
    the button turns **amber** with a ⚠, and the popover lists who is
    missing as *Name (ICG-ID)*. Promote stays off there: add those people
    first, then promote from the Career tab — or, to promote anyway (they
    are then only credited, without a career), use Staging Sets, which has
    no such lock.
- Promoted photo rows display up to 4 sample thumbnails on the right
  (cover counts as the first frame for videos and staged sets, so
  those rows skip the strip)
- **Hover the small cover thumbnail** to see an enlarged version of
  the cover (~240×320 photos / 480×270 videos) — purely visual; no
  link pill since clicking anywhere on the row already navigates
- Year navigation: sticky year header (year + era pill when defined
  + set count) and a narrow right-edge year scrubber whose row
  background fill encodes that year's density relative to the
  busiest
- **Status quick-filter pills** (Promoted · Approved · In review ·
  Pending, each with a live count and a colour dot matching the row
  pill) — click to filter the timeline to those pipeline states; no
  selection means all states show
- Filters in the toolbar — Channel · Label (when the person has label
  affiliations) · Rating · Era (when defined) · Archive · Sort. Channel
  and Label dropdowns only list values with > 0 matching sets in the
  current view. Filter/sort/status state is URL-driven via
  comma-separated searchParams (`channel`, `clabel`, `crating`, `era`,
  `archive`, `cstatus`, `csort`)
- **Grouping** (Year / Status / Channel → Year) and **density** (Full
  cover cards ⇄ Compact single-line rows) toggles. Group sections and,
  under Channel → Year, their nested year sub-sections all collapse
  individually, with **Collapse all / Expand all** shortcuts. In Compact
  density each row is one line (date · channel · title + status), with a
  chevron to expand just that row to its full card. Grouping, density and
  collapse state are remembered per person
- **Library | All** (left of the status pills). The tab opens on
  **Library** — what is in the collection: promoted sets, approved staged
  sets, and any staged set with a confirmed archive folder. **All** adds
  the rest of the pipeline (pending / in review without a folder); the
  choice is in the URL (`cscope=all`). The status pills and their counts
  work within the chosen scope
- **List | Gallery** switch. Gallery shows the same sets — same filters,
  sort, groups, collapse state and year scrubber — as a poster grid of
  covers: title and date under each cover; a coloured dot for the status
  (promoted / approved / in review / pending), a folder icon for the
  archive state, the rating and a video mark on the image. Hovering a
  promoted photo set shows four of its images. The cover's **frame** shows how far a
  set is developed, in fading steps: solid green = promoted, finer
  dashed pale green = approved, hairline dotted amber = in the archive
  only (a folder, not yet approved). A set only in the pipeline (All) has
  no frame and a dimmed cover. A key above the
  grid lists the frames present. Tile size **S / M / L**;
  photo covers are 2:3, video covers 16:9.
  The view and tile size are remembered for every person, and
  `?view=gallery` links straight to it. **Open in Sets →** opens the
  person's promoted sets in the full Sets gallery (selection, bulk tagging)

**Connections** (formerly "Network")
How this person relates to others, in three sections:
- **Personal relationships** — hand-recorded ties (sister, spouse, partner, friend, mentor…).
  Click **Add**, pick a role and the other person (search existing people, or type a name to
  add a **new contact**), optionally a note. The role's **inverse** shows on the
  other person's page (e.g. Parent here → Child there). Remove with the trash icon on hover.
- **Worked with** — people who actually share a set with this person — **proven by the set**.
  Includes promoted sets **and** not-yet-promoted staged sets (shown as e.g. "5 shared sets · 1 promoted, 4 staged"),
  ranked by shared-set count (computed automatically; nothing to maintain).
- **Mentioned** — people merely **named** as a co-model in an import, with **no shared set** to prove it
  (a set-proven partner appears under "Worked with" instead, not here). People not yet added show as
  outlined **contact** chips. Each entry is shown once (no duplicate when mentioned both ways).

Every counterpart is shown as **Name (ICG-ID)** so you can tell same-named people apart.

Use the **Lists | Graph** toggle (top-right) to switch to a **graph view** — the person sits at
the centre with everyone they're connected to around them. Edge colour shows the kind of tie
(familial / personal / professional / work / claimed), work edges get thicker with more shared
sets, and not-yet-added people appear as outlined "contact" circles. Click any node to jump to
that person.

(Not to be confused with the sidebar **Networks**, which groups Labels — a different concept.)

**Photos**
- Justified grid gallery of all reference media
- Click any thumbnail to open the lightbox

#### Edit & Delete

- **Edit** — Opens a sheet to modify person fields
- **Delete** — Permanently deletes the person and all associated data (cascading)

---

## 3. Sessions

**Routes:** `/sessions`, `/sessions/[id]`

### Session Types

| Type | Created | Editable | Mergeable | Deletable |
|------|---------|----------|-----------|-----------|
| **Reference** | Auto (one per person) | No | No | No (only by deleting person) |
| **Production** | Manually by user | Yes | Yes | Yes |

**Reference sessions** store a person's documentation media (headshots, detail shots). They always have status CONFIRMED and cannot be modified directly.

**Production sessions** represent actual shoots or production events. They can be linked to projects and labels, have participants, and be merged with other production sessions.

### Sessions List

**Search:** Filter by session name.

**Filters:**
- **Type** — Reference, Production, or All
- **Status** — Draft, Confirmed, or All

Session cards show: name, type badge (User icon for Reference, Clapperboard for Production), status badge, date, and counts for participants/media/linked sets.

**Filter from a card (2026-10-20)** works as on the Sets gallery: a session's **label**, a
**person's avatar** and the parts of its **date** (year · month · day) filter `/sessions`; a
click refines, replaces the same kind, or takes the active value off, and Back undoes it. A
session-date range now always covers its last day or month whole (`dateTo=2016-08` reaches
31 August; the *Added* range likewise includes its end day).

### Create Session

Click **"Add Session"** to create a production session:

| Field | Required | Notes |
|-------|----------|-------|
| Name | Yes | |
| Status | Yes | Draft or Confirmed |
| Project | No | Link to existing project |
| Label | No | Link to existing label |
| Date | No | With precision selector |
| Description | No | |
| Location | No | |
| Notes | No | |

### Session Detail

#### Reference Session Detail

- Header shows person link and type badge
- **Media Manager** — full-featured media management component with:
  - Grid of all reference media
  - Batch upload zone with duplicate detection
  - Profile Manager (per-framing representative + Standardize/Link)
  - Lightbox with reference context (usage toggles, entity linking, collections, categories)
- No edit/merge/delete buttons (reference sessions are immutable)

#### Production Session Detail

- Header with status badge, project/label links, participant/set counts
- **Inline editable** fields: name, description, location, notes
- **Gallery** — media grid with batch upload zone and lightbox
- **By the photographer** — the hero's first line reads `date · label · by [mark] Name`: the session's sets'
  photographers (behind-camera *lead* roles; other crew stays in Contributors). A resolved artist links to their page;
  a credit not resolved yet is shown dimmed, without a link. The set hero shows the same next to the channel.
- **Family in the set's hero** (2026-12-03) — people of the cast recorded in the Connections as family stand side by side in the hero's cast rail, joined by a sign (the words on hover): **⚢** twins · **♀♀** sisters (*Siblings* otherwise) · **two profiles** (mother and daughter, the silhouette in amber — mirrored when the mother stands first) for mother & daughter — **↕** for *Parent & child* otherwise · **∿** relatives. Where two bonds are recorded for a pair, the closest shows.
- **Contributors** — list of persons with role badges (Model, Appearance, Photographer), the models first.
  **Model or Appearance** (ADR-0037): click the role pill of someone on camera to switch. *Appearance* is for
  someone who is in the shoot without it being about them — a guest, a partner in a few frames. They stay in the
  session and its sets, but carry **no intensity** (not in the panel, not in the scenario suggestion), are shown on
  an image **only where you mark them**, and appear on the person's Career tab under **Appears in** instead of the
  career (not in the Sets count, Known for or the showcase). Switching someone with ticked acts to Appearance asks
  first — their acts, extras and evidence photos in this session are removed. Imports always credit as Model. Shows "as: [name]" when the credited name differs from the person's common alias. Click to navigate to person detail. Use **"+ Add"** to add a contributor (alias-aware search, role selector, optional "credited as" override). The **+ Add** button is only available on production sessions — reference sessions are 1:1 with their person and cannot have additional contributors.
- **Linked Sets** — sets connected via SetSession. Shows primary badge and release date. Click to navigate to set detail.
- **Intensity** (ADR-0036; once the intensity catalog has acts) — recorded in a **panel beside the photos**, so you look and tick at once. Open it with **Intensity** in the Media header (or in the sidebar's Intensity box, which shows each person's value while the panel is closed); × closes it. It takes the sidebar's place, a little wider, and stays in view while the photos scroll; the page remembers it open or closed.
  - **Photo first** (rebuilt 2026-12-02) — the panel has two zones. **On top, each person's peak**: `Name (ICG-ID)`, her highest act and its value (hover: how it comes about) and **the photo it is on** — click the thumbnail and that photo is selected in the gallery; **no photo** when the act has none. The crosshair **focuses the gallery on her**: her photos with acts stay bright, the others dim (click again to end). Below the peaks: *Men on camera* — with men counted, the row **unfolds** (2026-12-03): per man **M1, M2 …** a short **note** to tell them apart (*the blond one* — the picker's chip then reads *M1 the blond one*) and his **relation** to the women (— · Life partner · Anonymous · Family · Sibling/Twin). It counts on a photo where a man takes part — the act marked *Man* there, or men chosen in the picker: the relation of the men chosen (**M1**, **M2** … are chosen one by one, each with his digit), the one with the most points; acts rated before name no man, so all of the session's count. **Between women** the relation comes from their **Connections** (2026-12-03): sisters, twins, mother and daughter, partners — counted only in an act they do **together** (both linked to the same act on the same photo), for each of them. What each kind of relation is worth is set in *Settings → Catalogs → Intensity → Relations* (Twin, Sibling → Sibling / Twin; Parent, Child, Relative → Family; Spouse, Partner → Life partner; the others count nothing). On one photo the relation with the most points counts — and it is **named** wherever the value is explained (2026-12-03): the tile's and the viewer's level hover (*Cunnilingus · Twin with Jana +1.5*), *On this photo* in the picker, the peak strip under her act, the value hover of *Her acts*, and the info panel's peak line; a man's reads *Life partner · M1 the blond one*. A two-sided role shows both sides (*Parent / Child with …*). The *Relation* extras are no longer offered among the session's extras — an old one still shows, to be taken off; one man fewer drops the last one with his note — and the session's **extras**, folded to one line (*Extras: Outdoor · First time*) — click to unfold. Extras apply to every act: one per group (e.g. *Location*), the others as toggles (*First time*), or **Max** — it makes the person's session Max, even before any act. Click a person's name to choose her; **⇧ or Ctrl** adds more — the extras then apply to all chosen.
  - **Rating from the gallery** — while the panel is open **a click opens the viewer as always**, with the rating panel (A) already docked. To rate several photos at once, select them — the **checkbox**, **Ctrl/Cmd**-click or **⇧**-click (a range); **← →** move a selection, **⏎** opens it. The panel stays open from set to set (remembered) until you close it. **Esc** goes step by step (2026-12-03): it clears the picker's search, then the selection, then **closes the panel** — only the next Esc goes back to the list. Keys typed in the panel (← →, Esc) never page to another set. The panel's lower zone then shows the photos in hand (*2 photos · Ada, Bel* with thumbnails) and **the same picker as the viewer's A** — who takes part, the act, its card — see *Rating from the photo* below. In the picker ← → (search empty) step to the previous / next photo.
  - **Her acts** — with nothing selected, the lower zone lists the chosen person's acts, highest first: ☐ · level · title · value · note · photos · extras, and the **photos as thumbnails** (a click selects one in the gallery; the photos button selects all of them). The value is level + extras + actlets, at most the cap (Max − 0.2, so 9.8 — half a step below until 2026-12-09); **hover it** to see how (*Topless 5 + Semi-public 1 = 6*). **A note**: the note button opens a one-line field (Enter or leaving saves, Esc cancels, empty removes). **Extras of one act**: the sliders button — departures ringed amber. **Actlets** tick below the act. **Unticking** an act that has a note, own extras or photos takes them along — a message offers **Undo**.
  - **Peak finding in the gallery** — each person's peak tile wears a **crown with her initial**; the sort **Level** puts the rated photos first, highest first (the unrated after, in their order); with the panel open, **All · Rated · Unrated** shows only the photos with an act — or only those without, to see what is left.
  - **Retired (2026-12-02):** the tick list of every act (rate from the photos instead), *Same as…*, *Like last time…*, the preset row and *Usual for {channel}*, the photos picker of an act (select the photos in the gallery). Existing ticks stay as they are.
  - **Photos as evidence** (ADR-0036): a photo is evidence for an act of a person. The panel's photos button (above) links photos to a ticked act. Where a photo is in hand, **picking an act ticks it and links the photo in one step** (2026-11-28) — see *Rating an act on the photo* below. The query `act:` filters the gallery to the evidence. A photo moved to another session leaves its evidence behind; a deleted one takes it along.
  - **The level on the tile** (2026-11-28) — in a set's or session's gallery a photo that is evidence for an act shows its level bottom-left, in its heat colour: the highest of its acts. **Hover** (or focus) the pill for the acts — level, act, column and whose, `Name (ICG-ID)`. Photos without acts show nothing. The same pill sits on the photo in the **viewer** (bottom-left of the photo, hidden while zoomed), hover for the acts — switch it off or on in the info panel, **Intensity → Level on photo** (remembered per browser).
  - **The info panel's Intensity section** (viewer, **I**; to look up only since 2026-12-03) — per model on the photo her **peak** (value and act, **★ this photo** when it is the photo her peak stands on, *no photo* when its act has none), her session **extras** as a quiet line, and her acts at their **real value** (level + actlets + signs + extras on their best photo; hover for the level), a camera on those this photo shows. Changing anything — an act, taking the photo back, signs, the men — is the picker's (**A**, the button below); the session's extras are set in the panel beside the gallery.
  - **The set count on the tile** (how many sets a photo is in, the violet number) is off by default (2026-11-28) — switch it on in the viewer's info panel, **Info → Sets: in N · Count on tiles**; remembered per browser, for every gallery.
  - **Intensity traits** (2026-12-07) — something about her that raises every hurdle, like a cultural taboo. Set them under **Edit person → Origin → Intensity traits**: choose the trait and say why she carries it (*raised in a strict family*). Each one lifts every session of hers by its points; a session can still switch it off in its panel. The person's header shows each trait next to the flag — hover for the reason — and the Intensity tab lists them with their reasons (read-only there).
  - **Values in tenths** (2026-12-07) — the catalogue's values — steps, modifiers, fillings, the matrix, extras, signs and relations — can be set in 0.1 steps, to tune them finer than half steps; a value shows its decimal where it has one (*6.3*, *7*). Since 2026-12-09 the **scale's levels and boundaries** go in tenths too (the 0.5 grid was only set by eye): a boundary at *8.2* lies between 8.1 and 8.2, and the board shows a row for every described level or boundary off the half steps.
  - **Cap 9.8** (2026-12-09) — every value stops 0.2 below Max (was half a step); only the Max extra reaches Max.
  - **Step fields from the scene calibration** (2026-12-09/10) — open a step: **Anus** is the anal premium of that step, added when a sentence of the act touches her anus (high where the anus in the picture is a step of its own, empty where the whole region is shown anyway; on an abuse step it is added to the frame). **Is the size** marks a step that already is the size (Stretch limit, Beyond limit): what fills the opening brings no load of its own. On an **Abuse** strand a step also has **On top** — the frame's surcharge: the frame lifts the act to the step's value *and* adds this on top of the act, the higher counts (*tied up during sex*: sex 6 + 0.8 = 6.8, while a tied-up pose alone stays at the frame). 0 = the frame only lifts. The derivation shows *frame surcharge +0.8* when it decides.
  - **What a preset means** (2026-12-10) — a preset has a **description** besides its name: what is shown, who does what, how it differs from its neighbours (*Blowjob: she sucks his penis; she leads, not deep — Deepthroat, Facefuck*). Write it in the preset editor (*What it means*); it shows under the name in the preset list, as the tooltip of the card's preset chips and under each hit of the card's search — which also finds words of the description. **Extras of an action** have a hint too (*Hint of the extra …* and a *Meaning* per option in *Places & actions*); in the card's sentence builder the extra's name is dotted — hover it, or an option, to read it.
  - **Moving a boundary** (2026-12-09) — in the old acts board a boundary's panel has *At (tenths — moves the boundary)*: type the new value; it is refused where another boundary sits.
  - **The spheres catalogue** (2026-12-07) — in the Spheres model *Settings → Catalogs → Intensity* shows the spheres editor: the spheres with their strands on the left (the number is how many acts use a strand), then *Fillings*, *Boundaries*, *Extras*, *Signs*, *Relations* and *Max*. Choose a strand: **Steps** (since 2026-12-08) shows the strand **on the scale** first — its steps as points for the role chosen (*Self · Receives · Gives*; a step without that role is a dashed circle), the sphere's boundaries dashed (S1 …) — so you see the distances; a point opens its step. Below, one line per step: code, name, its description in grey, chips for what is set (+man, both, needs others, the boundary it starts) and its three values as coloured pills. Click a line to open it (one at a time): code, name, *Self*, *Receives*, *Gives* (empty = that role does not exist on the step), *Man*, *Both offered*, *Needs others*, the boundary it starts, the description, ↑↓ and delete. Values go in **tenths** (0.1 steps, since 2026-12-07 — 0.5 before) and save on Enter or when you leave the field; a toast names what moved (*41 acts changed value · 5.5→6: 30*) with **Undo**. ↑↓ reorder the steps; a modifier's range follows its steps. **Delete** a step that acts use and it asks where they go (*Move to…*). **Roles**: the strand's sphere, kind (fixed while acts use it), hint and how many women, men or others ① needs. *+ Strand* adds one; a strand in use cannot be deleted. *Fillings*: what fills an opening besides a man, with its load points (a rename updates the presets). *Boundaries*: per sphere, on the common scale. **Modifiers** (an accordion since 2026-12-08): closed, each modifier is one line — its name, chips for how it behaves (*one of*, *load on her*, *D2–D5*, *only with Mouth* … — only what is set), its point range on the right, and its options with their points underneath (the default dotted-underlined; a role that counts differently in brackets, *giver +0.5*). Click one to open it — one at a time: its options become a slim table — *Points* (for herself and the receiver), *By role* (shows only what differs; ✎ opens *Receiver*, *Giver*, *Giver · man* — empty = the same — and *Needs a man*), *Default*; the ⓘ beside a name holds its hint. **⚙** opens the modifier's settings: name, kind (*Toggle*, *One of*, *Several* — the highest counts); **Applies on** — the steps as switches (*all steps*, or any set, gaps allowed: D2, D3, D5); **Offered when** — a list of conditions that must all hold, added with *Condition…*: *Option of … is chosen* (pick another modifier of the strand and one or more of its options — any of them will do; Throat ← Region Mouth), *Opening is filled* (Penetration: Anal focus while the anus is filled), *A man is present*; ✕ removes one; **Counts for** — everyone in the act / her and the receiver (a load on her body) / the giver only; *Per person* (each woman's own, like Climax), *Required*, *Value open*; and its hint. Closed, the card sums this up: *one of · load on her · D1–D3 · with Mouth · with a man*. In the rating card a modifier appears only while all its conditions hold. A new modifier opens at once. Renaming a modifier or option updates the strand's presets; deleting an option asks where its acts go (another option, or none); deleting a modifier takes it off its acts. **Presets**: the familiar names of the strand (DP, Facefuck …) with the combination they set and when they are offered. *+ Preset* or a click on one opens the rating card with **sample people** (women W1–W3, men M1–M3): set the combination as when rating — the value shows below; the preset keeps everything the card shows (several options of one modifier, Exposure and Details, the abuse frame, each woman's own options and place) — then name it, add aliases for the search, and say **when it is offered** (men ≥, women ≥, women =, others ≥, others ≤; proposed from the sample people). The grid women × men shows where the card would offer it; a warning appears when the sample people themselves do not fit. **Matrix**: switch Exposure × Details on or off for the strand, set the points of each pair and what each Exposure grade means here. **Default** (below the grid, since 2026-12-08) chooses where the card's Exposure and Details rows start; Clear × M until you choose. The default cell carries a blue ring. Every act **stores its pair** when saved — leaving the rows at the default confirms the default valid at that moment — so changing the default later moves nothing already rated. (Acts saved before this carry no pair until `scripts/intensity-presentation-fill.ts` writes them their strand's current default; until then they follow the default.) **Export / Import** at the top of the list: *Export* saves the spheres catalogue as a JSON file (everything by name); *Import…* reads such a file — from this tenant or the other — and first shows what it would **add** and **change**, per strand (*step T1 · valueSelf 1 → 1.5*). It never deletes: what the file does not name stays. It is refused when the catalogue changed since the preview, or when a change cannot be made (a strand's kind while acts use it). Applying writes every value again. The Excel *Export / Import* in the page header belongs to the old acts model. The old acts board stays below, folded, until the old model retires.
  - **Objects** (2026-12-07) — what she takes in an opening besides a man has its own catalogue: *Settings → Catalogs → Intensity → Objects*. Each object has a **diameter** in cm (at its thickest), **form** 1–5 (smooth … extreme knots), **texture** 1–5 (smooth … spikes), **weird** 0–3 (normal · strange · absurd · ridiculing), the openings it is offered for (V · A · M), a kind, a group and whether it is **generic** (for an unknown object; first in its group). **Groups nest** (2026-12-08) up to three levels — *Everyday › Household › Kitchen*: ⚙ on a group holds its name, where it sits (*Under* another group, or the top), *+ Subgroup*, **Move objects…** (tick several, choose the group they go to) and *Delete* (its objects and subgroups move one level up); ↑↓ order it among its siblings. A closed group names its subgroups; the count includes everything below it. The card's object picker nests the same way. The list (since 2026-12-08) shows the groups closed — a search opens those with hits; each object is **one line**: its picture, name, Ø, form · texture in a word, weird when it is not normal, its **points per opening** as coloured pills (V · A · M; hover for the BI and class) and how often it is used. Click a line to open it (one at a time): its **examples**, name, Ø and length, form, texture and weird as buttons with their names, the openings with their live BI; ⚙ holds kind, group and generic, 🗑 deletes. **Examples**: up to three of your own photos per object — *+ example* proposes photos whose act carries the object, or *From the library…*; draw a box tightly around the object and the square picture is cut from it (✂ draws it again, ← → reorder, the first is the object's picture in the list). They stay in this tenant (not in Export / Import); a deleted photo takes its example with it. The **load index** (BI) and points per opening: the diameter against the opening's table gives D 1–10 (the anus and the mouth reach 10 sooner than the vagina), form and texture add to it, the BI's class gives points (up to 4: none · Medium +0.5 · High +1 · Very high +1.5 · Extreme +2), weird adds its own. Changing the diameter, form, texture or weird writes the values again (toast with Undo); renaming updates the presets; deleting one that acts use asks where they go. **Object scale** holds the tables: the cm per D and opening, the weights of form and texture, the classes and weird's points — edit, then *Save scale* (once; every value is written again; *Defaults* fills in the decided ones). In the **rating card**, Openings and Stimulation show an **Object** line instead of *Means*, and a penetration's pussy and anus each a picker: *Recent* first, then the groups (most used first), the search goes across all, each row with its Ø, BI and points where it goes; *New object* adds one on the spot (name, Ø, kind, group, form, texture, weird). Its load counts by the **Region** chosen (Pussy + Anus: the higher), and never for the giver. A strand takes objects when its *Roles* tab says *The means is an object*. **Strap-on** (2026-12-08): in a penetration with two or more women, each opening line also offers *W2 · strap-on* — she penetrates with an object (the *Strap-on dildo* first, changeable); she **gives** (Penetration · Gives, 4.5 — none of the loads), the other **receives** (the object's load, the anus, same opening and several count as with a man). One woman always receives. **Anal focus** (+0.5) appears once Anus is chosen (in a penetration: once the anus is filled) — for an act that centres on her anus; the Anus option itself is graded by what happens (showing less than inserting), and a penetration's anus points are set on its *Roles* tab.
  - **Which model the views read** (2026-12-07) — *Settings → Catalogs → Intensity*, **Acts | Spheres**. With **Spheres** the set cards, the Intensity filter (`intensity>=6`, or within a sphere: `display>=4`, `use>=…`, `sexual>=…`, `abuse>=…`), rated / unrated and a person's peak come from the photo acts of the rating card, and the rating panel opens the new card. Switch after the migration of the old ratings; switching writes every value first, switching back is possible. The person's Intensity tab (course, ladder) and the session / set intensity panels still show the acts for now.
  - **The panel beside the gallery in the spheres model** (2026-12-07) — on top each woman's peak (value, act, its photo — a click selects it). Select photos and the **rating card** appears below; with **several photos** selected it offers only the women marked on all of them and **Set on N** sets the same act on each (one act per photo, Undo takes all back). With nothing selected the panel lists every woman's acts here, the same act on several photos as one row (value · act · how many photos); a click selects those photos, so the card can change or delete them; *N photos without an act* selects her photos still to rate. The sidebar shows each woman's value and the act it comes from.
  - **A person's Intensity tab in the spheres model** (2026-12-07) — the peak with its photo and her peak per sphere, then **Spheres — how far, in which sphere**: per sphere her highest, per strand a row of dots, one per step (filled where she reached it, larger with more acts, coloured by her best there, the highest ringed; hover names the step); a Penetration lists its combinations (DP, Spitroast …). A click opens the viewer on those photos. Below, the ladder by value (each act as she was rated, with its photos) and the course session by session, ★ where an act came for the first time.
  - **Gallery tiles in the spheres model** (2026-12-07) — the value pill on a tile, the crown on each woman's peak photo, focus, *Rated / Unrated* and the *Level* sort all follow the photo acts; the info panel (I) shows each woman's peak and her acts on the photo.
  - **The new rating card** (spheres, being built — 2026-12-07) — in the rating panel (**A**) the pill **New card** switches to the new card (remembered in this browser; **New card ✓** goes back). It saves into the new model; your current ratings stay where they are until they are moved over. One pass of the card is **one act**:
    - **① Who takes part** — only the women marked on this photo (someone missing: mark who is shown in the photo info, **I**), the session's men as **M1, M2 …** (their note on hover), **+ Man**. A woman alone on the photo is chosen for you. With nobody chosen the card shows only the quick picks.
    - **Quick picks** — every act set in this session, one row each with who, what and the value; they keep their place; fold them away and they open again at every new rating.
    - **Search** — any familiar name (blowjob, spitroast, gaping, atm …) or step; what the people chosen do not allow is listed greyed, with why.
    - **Display · Use · Sexual** (+ **Abuse** as a frame on top), then the **base** (Openings, On the body …), then **Steps** (rising top to bottom, ↓/↑ turns it round) or **Presets** — the familiar names that fit the people and the base, each with its value.
    - **Modifiers** — region, means, Exposure (the eye) and Details, *Lust at play* (from Use to Sexual); in a penetration a line per opening (Pussy · Anus · Mouth) with the men and what else fills it; for one woman with a man the oral acts by name (Blowjob, Cunnilingus, Rimming, 69).
    - **Per woman** — her role (herself · receives · gives · both) where more than one takes part, her place in a Finish, her climax; **Signs on the photo** per woman.
    - **The value per woman** below, with its derivation on hover. **Set** saves and goes to the next photo (its act stays as a dashed *suggestion*), **Set & stay** saves and starts another act on the same photo; every save has **Undo**. **A photo already rated** (2026-12-09, reworked 2026-12-10) opens on **its rating**: **Rated · n acts** at the top, one row per act — who, the act, its sentences and **her value** as a colour badge — and the **first act loaded in the card**, never the previous photo's suggestion. ↑ ↓ or a tap on a row switch acts; **+ Another act** opens an empty card for a further one.
      - **This rating** — above the card, every setting that is chosen, one line each: who (with her role), the act and step, options, presentation (Exposure × Details, *(default)* when untouched), object, sentences, the abuse frame with its surcharge, signs. A line jumps to the part of the card where it is changed. What you changed and have not saved yet carries an **amber mark**.
      - **The value** shows **saved 2 → 2.5** while it differs from what is saved; **How the value comes about** unfolds the whole derivation, one part per line, down to the cap (remembered in this browser).
      - **Changes are collected, then saved on purpose:** **Save** keeps you on the photo (the list shows the new value), **Save & next** goes on, **Discard** (or Esc) goes back to the saved act, **Delete** removes it — each with **Undo**. Without changes the button is **Next**.
      - **Leaving with unsaved changes** — another photo (← →, the arrows, the filmstrip), another act, closing the panel — asks first: **Save · Discard · Stay**.
      - **Keys** in the panel: ← → photo · ↑ ↓ act · **Ctrl+Enter** save · **Ctrl+Shift+Enter** save & next · **Esc** discard.
      - Saving in the viewer is quick: the page behind is read again **once, when the panel closes**, not after every save.
      - **Quick changes** (2026-12-10) — a bar at the top of the card holds what is changed most: **Step** (◀ ▶ or a code), **Shown** (Exposure Restr · Clear · Emph · Max and Details XXS…XXL), **Where** (Display: Breasts · Pussy · Anus · Delta as toggles, several at once — it changes her own show/spread sentences; a site set otherwise stays as a chip) and **Frame** (— or an abuse step; *dehum.* with Psychological). The head line shows who, the step and the value, *saved x →* while it differs. Everything else stays in the card below.
      - **Changing a sentence**: ✎ on a sentence loads it into the builder below (*Change sentence* replaces it; *cancel*); ✕ removes it.
      - **Framing and Details (2026-12-13)**: the Framing tags are ordered by zoom level — Z1 wide-shot, Z2 full-body, Z3 cowboy/thigh-shot, Z4 upper-body/hip-shot/lower-body, Z5 portrait/bust-shot/pelvis-shot, Z6 close-up (the face only) and detail (any body part), Z7 macro — and each says the intensity *Details size* a subject in its focus has (XXS … XXL; set in the tag's editor under *Details size (intensity)*). A subject at the edge of the shot is a size smaller; a larger subject (breasts) one larger, a smaller one (anus) one smaller.
      - **Framing hint in the quick bar (2026-12-13)**: under *Details* the photo's framing tag suggests a size — *pelvis-shot → L* (one click sets it; *breasts +1* / *anus −1* by what her sentences show; a shot whose focus does not hold that place says so). A photo without a framing tag gets the shots that fit the chosen Details and her places — one click tags the photo.
      - **Ports, families and means (scene-description model S1, 2026-12-14)** — *Places & actions* now has three tabs for the coming scene description (the picture is described by sentences *port → port*; strand and step will be derived from it). **Ports** (the sites): each has a **body area** (Head · Upper body · Pelvis · Limbs — how the ports are grouped), a **closeness** (not intimate · intimate · genital — a tender touch or kiss is *Berühren / Küssen* at a not-intimate port, *Petting* at an intimate one, play or Oral at a genital one), a **depth** reach (shallow first: *barely inside, deep, cervix*) and the **fluids** that flow out of it. **Families** group the actions; each family follows one **rule** of the code (show · contact · insert · manipulate · fluid · audience · *none yet* — recorded, nothing derived). Add, rename, reorder families freely; a family with actions cannot be deleted. In an **action**: its **family**, its **ways** (*stroke, rub* for touch — no value of their own) and **By** — the ports that do it as a means, with the sizes it comes in (*1 finger … fist, two hands*). None of these moves a value yet. **Moods, focus and Public (S2c, 2026-12-14)** — a fourth tab **Moods**: how she is in it (*playful, experimenting, seductive, nasty, naughty* — add your own). A mood will be set per woman on a Szene and can change on any photo; per mood the strands it counts in, with points (empty = **?**, open — counts 0 until calibrated) and optionally only at some steps (*seductive*: Showing herself D1–D3). Each **port** has a **focus** value — what the photo centring on it adds (Anus 0.5; empty = ?). An action's **extra** can be limited to **steps** of a strand (*Lips…* only on D4–D6). In *Extras*, the group *Location* is now **Public** (Private · Secluded / hidden · Risk of being seen · Crowded — points unchanged). Nothing reads moods or focus yet. **Played roles (S2a, 2026-12-14)** — a fifth tab: the role pairs someone can *play* towards another in a Szene (*Dom / Sub, Master / Slave, Teacher / Student …* — add your own). Staged, not real — real relations stay the people's Connections; a played role counts nothing. Choose which side **leads**: it will lead on the arrows between them unless a sentence says otherwise. A pair played in a Szene cannot be deleted. **Frames that verbs and marks bring (S5 Control, 2026-12-15)** — in an action and in a person **mark** (tab *Marks*): **Brings at least the frame** — an abuse step that comes with it on the one it is done to (*tie* → C0 Restrained, *slap* → B1 Rough, *drips wax* → B2 Marks, *leash* → P1 Humiliation; marks *resists* → C2, *crawls* → P1). Her frame is the **highest** of the one you set and the ones brought, by the frame's value (C0 6 < B1 8 < B2 8.5 < P1 9 < C2 9.5) — each power gradient counts once. The family **Control** (rule *control*): *tie* at a port where it has points (Breasts) is an *On the body* act; elsewhere (wrists, trunk) it only brings its frame onto her other acts — tied with nothing else, she gets a *Showing herself D1* act that carries it. **Impact** (slap, shock) and **Mark** (writes on, drips wax, pierce, cut) count like *manipulate* (On the body). Changing a brought frame asks to re-derive the descriptions (the banner).
      - **Describing photos (the description model, live since 2026-12-15)** — a photo is rated by **describing** it; strand, step and value follow. In the lightbox press **a**: the **description editor** opens with the cursor in the **search line** on top. Type a name (*blowjob*, *presenting anus*), a template (prefix `t `, e.g. *t spitroast*) or words (*m1 penis mouth*) and press ⏎ to add the sentence; `n ` shows names only. Each **sentence** is a row *who · with what ── verb ──▶ to whom · where*, its details (size, depth, ● who leads, grade, fluid, extras) as pills, more under each place's **+**. Above: the **people** (aroused, mood, abuse frame, marks; what the Szene sets shows grey), below: the **photo** (focus, Exposure, Details, public — a dashed pill is the default), and pinned at the bottom the **Derived** acts with their values (hover a value for its parts). **Ctrl+S** saves; **⏎** in the empty search line saves and goes to the next photo — an undescribed photo opens with the previous described photo's description of the same Szene as a **suggestion** (values that differ marked ▲/▼). Leaving a changed description asks *Save / Discard / Stay*. **In this Szene** (below the search) lists every description given in the photo's Szene, the same ones folded together, nearest first: each row shows a picture of the nearest photo with it and how many photos carry it (×n), its title and value, what tells it apart (grade, labia axes, size, depth, aroused) and the photos' short numbers; hovering shows the photo larger with every sentence. A click shows it as the suggestion, **+** adds its sentences and blocks. **Blocks (2026-12-16):** **g** in the lightbox, **Alt+G** in the panel or the **Blocks** button shows the description as blocks and lines between the panel and the photo (Panel │ Blocks │ Photo; remembered): each person is a block — receiving ports left, giving ports right, dual ports below (the side is set per port under *Ports*); what she shows sits inside it (*Pussy D5* — the port filled), her flags and badges (aroused, mood, abuse, marks, pose) on top, the derived values at the bottom. A sentence between two people is a line with its verb as a small block on it and its name above (*Vaginal sex*); the size or object sits at the giving end, depth and extras at the receiving end; ● or a filled arrowhead marks who leads; a fluid runs dashed; changed lines are amber, a suggestion faint. What she does to herself loops around her block; a template that spans people is one violet block (🔗) on the lines. The layout is automatic (men left, women in the middle) and never stored. **Editing on the canvas:** drag from a port's handle — only the ports that fit light up, on every block, also ones not on it yet — and drop on one; a small menu offers the verbs possible between the two (↑↓ ⏎, Esc cancels). **+** on a block's header pins one of its ports to start from. A click on a header, a port, a verb or a violet block opens its properties at the top of the panel, the **Property Editor**: her card (aroused, mood, abuse, marks, what she shows), the sentences at a port (and *+ shows* for a port she can show), a connection's details, a block's sentences with *Dissolve*, *Remove* and *Open template*. **Del** or the small **×** on a verb removes the line, **Esc** lets go. Canvas and list are the same description — save as always (Ctrl+S, ⏎). **Inside a block (S6d):** double-click a violet block, or select it and press **Tab** — the canvas shows only its connections and the people they touch, with *Photo › name* on top; connections made there join the block; **Esc** or **Tab** goes back. Blocks keep their places (the layout is automatic); the view fits itself when blocks come or go. Ports pinned with **+** stay while you page through the session. What acts with nobody giving it (an object that sits — clamps, a plug) is a small dashed node beside its target. The **divider** between the blocks and the photo can be dragged (or moved with ←/→ when focused; double-click: back to 60 %), remembered per browser. **m** marks photos (Ctrl / Shift-click in the filmstrip; the gallery's selection comes along), **→ marked (n)** transfers the description to them (choose Sentences · People · Photo; before → after per photo). **A group of men (2026-12-16):** besides M1 … a sentence can start or end at **men × n** — a group of nameless men (the chain's *men ×* chip, the search *men 5* / *5 men*, a block *men ×n* on the canvas). It counts as n partners (several: 2 +1 · 3–4 +1.5 · 5+ +2); an insert by the group is one man in her, the others waiting. **waits** (a man waiting his turn at her) makes the act he waits for *in turn*: everyone who takes her one after another counts on the same ladder (never added to several or openings at once — the highest counts). **Amount** on *ejaculates* (*covered*, *drenched*; nothing chosen: a few drops) adds to Finish (+0.3 / +0.6). The person mark **used** (used as an object — how she is treated, not her mood) brings at least P3 Objectified. **The psychological ladder (2026-12-17)** — the Abuse strand *Psychological*: P1 Embarrassed 4 · P2 Shamed 5 · P3 Objectified 7 · P4 Demeaned 8 · P5 Humiliated 9 (spat on, called names, made to crawl, on a leash — *crawls*, *leash*, *writes on* bring it) · P6 Degraded 9.5; a frame is a floor. **Men** in the description are M1 … Mn from *Men on camera* (the session's intensity panel) and every man told apart; someone marked **absent** in a Szene (its inspector, *Who · present / absent*) is not offered on that Szene's photos unless the description already names them. Each man has a slim row under the women in *People* (no interpretations of his); **+ acts on …** starts the sentence chain with him as who acts. **Szenen in the set view (2026-12-16):** the set's gallery has the same Szene strip as its session (one per session of the set); in the description panel the photo's Szene is a chip — **Szene 1 ▾** moves this photo to another Szene or a new one, the description stays. **Szenen**: above the session gallery a chip per Szene (photos, who, peak per woman); select photos → *→ new Szene*; a chip filters the gallery and opens its inspector on the right — present / absent, public, played roles, mood and marks per woman, and the Szene's own description (*sits* sentences are suggested onto its photos). **Templates and References**: *Settings → Catalogs → Intensity → Places & actions → References* lists every template with its value now, its target and the drift; open one to edit it in the same editor (placeholders W1 / M1); on a photo *Save as template…* makes one. The Atlas **Spheres map** shows them too. Photos the migration could not carry over are tagged **to-re-rate**; describing them takes the tag off. The strand **Caressing** (touching, kissing, petting) replaced *Stimulation*; lust is *aroused* on her. **Her card is her subsystem (2026-12-16):** everything that stays with her sits in her card under People — the ports she **shows** (a state, not an arrow: *Pussy · D5 Presenting* with its details, e.g. the labia axes *Outer labia* and *Inner labia*), her **inner arrows** drawn without person heads (*Hand ──spread──▶ Buttocks*), what sits on her or is done by someone unseen. **Between people** holds only what connects two people on the photo. Add with *+ shows a port* and *+ acts on herself*. **Blocks**: a template or name with several sentences comes in as one block named after it; *+ block* groups loose sentences by ticking them and naming the block. A block opens and collapses (collapsed: one line with its key values), can be renamed, dissolved (the sentences stay), removed with its sentences, or saved as a template (💾). Blocks count nothing of their own. **Templates and their photos (2026-12-16):** a block remembers its template — inserted from it (every template insert is a block now) or saved as it. In the search, a template hit shows how many photos use it; hovering the icon shows up to three: its **favourites** first, then the newest. Mark a photo as a favourite (a good example, at most three per template) with the ★ on a linked block while describing, or on *Settings → Catalogs → Intensity → Templates*. **The templates overview (2026-12-16)** shows every template as a card, grouped by strand and ordered by value so each strand reads as its ladder: the cover is its first favourite (else its newest photo, or a mosaic of up to four); a template without a photo shows its definition as text. The badge is its value now, an amber ring and ▲/▼ mark a drift from its target. Above: search (names and sentences), strand chips, *all · with photo · no photo · drift · ★*, sort and card size S/M/L (remembered), **+ New template**. A card opens the **template's page**: name and description (click to edit), values, the favourites large (⚑ makes one the cover), all its photos (☆ marks a favourite, a click shows it large — ←/→, *Open in session*), and beside them the template mode; ⋯ renames, duplicates or deletes it (its photos keep their blocks, only the link goes). **Compare:** ⇄ on a card (or *Compare* on a template's page) picks the first, ⇄ on a second opens both side by side — definitions on top (lines the other lacks in amber), below each one photo large (1200 px), a filmstrip under it; ←/→ steps the left photo, Shift+←/→ the right, *Swap sides*, a picker swaps either template. **Which photos use a template (2026-12-16):** violet with 🔗 means a template everywhere — a tile's value pill carries a violet 🔗 segment (a number when there are several; hover names them), the description panel shows a violet *Template(s)* band with each one as a chip (click: its page), and a block from a template has a violet edge and header with 🔗. Reach it from the side list of *Settings → Catalogs → Intensity* (**Templates**, below *Places & actions*) or the **Templates overview** button on *References*. **Labia (2026-12-16):** on a shown Pussy at D4–D6, *Outer labia* (closed · parted · yawning · wide open) × *Inner labia* (hidden · visible · standing free · separated · arranged · view inside) add the matrix cell to the step (up to +1.0 — a revealed view inside reaches D7+); the matrix is edited under *Settings → Places & actions → Actions → show*, below the ports. **Condition (2026-12-16)** — on a shown Pussy or Anus at every grade, the traces of use: *neutral* (nothing chosen) · *reddened* +0.2 · *swollen* +0.4 · *wrecked* +1.0 (what the industry calls “destroyed”) · *prolapse* ≈ +2 (the *Prolapse* template is show Anus D9 + prolapse). Skin reddened by blows stays the result *marks*. **View inside (2026-12-16)** — at the Open grades D7–D9 how deep one sees: Pussy *entrance · walls · canal · vault · cervix*, Anus *ring · canal · rectum · deep · far end*, 0 … +0.8; the D grade says how far she opens, View inside how deep one sees.
      - **What counts where (catalogue, 2026-12-11)**: on a strand that reads sentences, the modifiers the sentences say (Region, Depth, Means, …) are listed apart under *Without effect — replaced by sentences*, greyed, with a link to *Places & actions › Sites / Actions* where those values are set; a condition on such a modifier is marked *never holds*. In an action's sites, *for her* is the woman whose site it is (done to herself, only this counts), *for the doer* a woman doing it to someone else. **The giver (2026-12-13):** the one who does something to another carries far less than the one it is done to — except with the mouth, at the anus (direct contact) and with her own bodily function. Each step's *Gives* value sets it (Fingering 2.5, Fisting 3.5, Strap-on 2.5, Blowjob 5.5, Rimming him 7.5 …), *for the doer* adds by place (a hand at the anus +2, licking her pussy −0.5, her anus +1, his anus +2, touching his penis +0.5). With an object between — a toy, a strap-on, a bottle — *for the doer* counts **half** (no direct contact); fingers, a fist or a penis are no object between. An **abuse frame** lifts the one who does it only to the frame step's own *Gives* value (the perpetrator: Rough 4, Marks 4.5, Humiliation 5), the one it is done to to its *Receives* value; a frame step without *Gives* lifts the doer as before.
      - **Several places at once** (2026-12-11): under Where in the builder (actions that do not fill) and in the quick bar, places toggle — *Add 3 sentences* makes the same sentence at each. **Delta** (the triangle around the perineum) covers Pussy, Anus and Perineum: choosing it unticks them, choosing one of them unticks Delta, and an older sentence of hers at such a place goes — nothing counts twice. Labia and clitoris stay details of their own.
      - **Region on Display** is said by her sentence (*show · Pussy*), not by an option: an old act's Region becomes that sentence when it opens. *Lips…* is offered once a sentence is at her pussy.
      - **Quick picks** show what sets them apart: what all share stands once above them (*Mika · Display · Showing herself*), each pick its own parts (*D5 · Emph×L · Pussy+Anus · Anal focus*) and its value.
      - **The preset it comes from** (2026-12-10): choosing a preset links the act to it. *This rating* names it — **Preset: Blowjob — as the preset**, or **— changed: Act, Options**. An older act without a link shows the preset it matches. While the act differs from its preset, a violet bar offers **Update preset** (writes these settings into the preset — acts already rated stay as they are) and **Save as new preset…** (name it; the act is linked to the new preset and saved). **Save** alone keeps the act as it is and **unlinks** it from the preset.
      - **No sentence?** On a strand that reads sentences, an act without one shows **Sentence: None — who does what where is missing**, with **Add: Mila · show · Pussy** where its Region option says what is shown (Display), else a jump to the sentences.
      - The new value shows at once on the photo's pill in the viewer and on its tile — not only once the page reloads.
      - **On a tile**, a click on the value pill opens the photo in the viewer with this panel already open.
      A photo without acts opens straight on the card, as before.
    - **The same act on several photos, changed together** (2026-12-10) — on the session page, with nothing selected, a woman's acts are grouped (the same act on several photos is one row). Click a group: its photos are selected and the card opens **that act** (*Changing the same act on N photos*). What you change is carried onto each photo's act — only what changed; each act keeps its own rest (sentences, people). **Save on N** / **Delete on N**, with Undo. A free selection of several photos still sets a **new** act on each — but leaves out a photo that **already has the same act** (*3 had it already*), so nothing is doubled.
  - **Rating from the photo** (rebuilt 2026-12-02) — in the viewer of a **set** or a **session** (and for a grid selection). You read a photo as *who*, *what*, *which direction* — the panel asks in that order:
    - **A** (or the gauge pill; its count says how many acts this photo is evidence for) opens the **rating panel, docked left of the photo** (on a phone a sheet below it). Click the photo and the viewer's keys work again; **A** brings the focus back.
    - **① Who takes part** — the session's models on the photo by name (`Name (ICG-ID)`, with a letter key) and the men as **M1, M2 …** (the session's *Men on camera*; *+ Man* counts one when there is none yet). Men are not recorded as people — a chip only counts him. Someone only appearing shows greyed. One woman on the photo and no man: she is chosen and you go straight on. Otherwise the participants of the last photo stay while you page, as far as they are on it; with nobody chosen the focus waits here: a **letter** toggles a woman, **⇧letter** (or a double-click) chooses her alone, a **digit** toggles a man, **⏎** goes on. Choose the people who *take part*, not everyone visible — Cin watching while Ada and Bel kiss is not part of it.
    - The participants decide the **column**: one → **Solo**, two → **Partner**, three or more → **Group** first, then Partner (*each with …*). And whom a partner act is with: a man among them → *Man*, else *Woman* — nothing to ask.
    - **② The act** — above the list, each chosen woman's **peak** in this session (★ when this photo is it). With the search empty, **In this session** lists what was already set on photos here, each as it stands (*Ada → Bel Cunnilingus*, *Ada Showing · Wide spread*) — **1–9** or a click sets it on this photo at once. Below, the column's acts **by ladder** (its colour at the edge), levels in their heat colour, **↑** where an act would lift her peak, **◇** naming what its card asks. **Type** to find an act in every column — by title, description, or an actlet's words (*spagat* → *Showing · Extreme spread — via spagat → splits*); ↑↓ move.
    - **⏎ on an act without direction or refinements sets it at once** — ticked for the participants where missing, the photo linked, a toast with **Undo**.
    - **③ Its card** — an act with sides or actlets opens its card in place of the list (**⇧⏎** opens it for any act): one fixed line per dimension. First the **direction**, as a sentence between the two (*Ada → Bel · Bel → Ada · both ways*; with a man *Ada → Man · Man → Ada*) — never assumed, ⏎ waits for it. A side no woman takes with a man (giving *Cunnilingus*) drops out when a man is her partner: the one left is set (*Man → Ada*) and not asked — without other actlets the act is set on the first ⏎, like *Blowjob*, whose name already fixes the direction; with three or more one side per woman. Then each actlet group with an explicit **—**, each actlet of its own (*— · ✓*). On the ladders with **presentation** (2026-12-04: Display, Hand, Body limit, and weaker Stimulation, Partner sex, Disgust, Finish) three fixed lines: **Region** — checkboxes *Breasts* (Display only, −1) · *Pussy* (ticked by default, ±0) · *Anus* · *as one view (Delta)* — pussy, perineum and anus as one picture, it ticks both; of the regions ticked the **highest counts** (Pussy + Anus is the Anus boundary, not both), it says which boundary (it replaced the *Anal* actlet there; filter with `actlet:Anus` — Delta photos carry Anus too — or `actlet:Delta`); **Exposure** — how exposed the act's subject is: *Restrained · Clear (default) · Emphasised · Maximal*, the meaning of the chosen grade for this act written beneath (on action ladders it means how explicit); **Details** — how large the subject is in the frame, *XXS* (a small figure in a scene) … *XXL* (the subject beyond the edge), each with its icon and a sentence on hover, **—** when not said (counts as M); a camera tag on the photo (*close-up* → XL, *macro* → XXL, *full-body* → XS) suggests the size dashed. Exposure and Details count together through the ladder's table (Settings), e.g. *Maximal · XXS* −0.5, *Maximal · XXL* +2; the tile's hover names them (*Showing · Anus · Emphasised · XL*). Posture is no longer rated — tag it in the Composer (*spread-legs* …). Then **Control & Dignity** (set in addition, for the receiving one), and the **signs** per woman. A value the photo's tags suggest is dashed. The foot shows what each woman reaches and whether it lifts her peak. **↑↓** line, **←→** or a **digit** chooses, **⏎** sets it all in one step, **Esc** back to the list. An actlet the card takes off its last photo is unticked too (the act stays) — it would otherwise count on, marked nowhere. A word found by the search opens the card with its actlet chosen.
    - **On this photo** (below): what stands on it, as the tile's hover reads — click a line to correct it in its card, **×** takes the photo back (the tick stays). The signs per woman, × to take one off.
    - With the search empty, **← →** page to the next photo; **Esc** closes the panel, not the viewer. Note and an act's own extras are set in the set's or session's panel, not here.
    - **A grid selection:** **Act…** in the selection bar opens the same picker for the selected photos — each participant gets the act wherever she is on a selected photo.
    - Retired 2026-12-02: arming an act for **P** (⇧A), the column tabs, the *with Woman \| Man* switch, the actlet chips under the rows and ⌥1–9 — after a P run every photo needed checking anyway; the participants, the quick picks and the card do it in a few keys.
  - Changes show at once and save behind them. Merging sessions keeps all of it (the same person and role in both: acts and extras the surviving one lacks come over, and a note where the surviving act has none).
- **Actions:**
  - **Edit** — modify session fields
  - **Same shoot as…** (⋯ menu) — two sessions that were really one shoot become one (each set used to get its own session). See *Merging sessions* below. Not to be confused with a set's **Same release imported twice…**, which folds a duplicate set away.
  - **Delete** — permanently delete the session and cascade

### Merging sessions (2026-10-18, compare page 2026-10-20)

Two ways in, one compare page:

- **From a session or a set:** open either session (or one of its sets) → ⋯ → **Same shoot as…**,
  then pick the other one. The compare page's Back leads to where you started.
- **From `/sessions`:** **Select**, tick exactly **two** sessions, then **Compare & merge** in the
  selection bar. With one or three ticked, the button stays off and says why.
- **The merge basket (2026-10-20)** — for two sessions you won't find in one view. Put a session
  in from anywhere: the 🧺 button bottom-left on a card in `/sessions` (on hover; it stays lit
  while the session is in), a session's ⋯ → **Add to merge basket**, or a set's ⋯ → **Add its
  session to merge basket**. The basket floats bottom-right on every page and survives filters,
  searches, pages and reload in this browser tab (closing the tab empties it). It holds **two** —
  a third makes room by dropping the first (a note says which). With two in it, **Compare &
  merge** opens the compare page; Back leads to where you were. After the merge — or when one of
  them is deleted — the basket lets go of them. × takes one out, the last × empties it.

- **Suggestions first.** Without typing, the dialog lists the sessions that share **people on
  camera**, the **label** (the session's own or its sets' channel label) or the **project** with this
  one — best first. Chips say why: *Same person: Name (ICG-ID)*, *Same label*, *Same project*,
  *Released 12 days apart* (sets released within 90 days rank higher).
- **Recognised by their sets.** A name like "Set 1" says nothing, so each card leads with the sets
  published from the session — cover, title, channel, release date — then the people on camera,
  the label and the counts. A session without sets shows a few of its photos.
- **Search everything.** The search finds sessions by name, **set title**, channel, **person**
  (name or ICG-ID) or **label**. <kbd>↑</kbd>/<kbd>↓</kbd> move, <kbd>Enter</kbd> picks — and
  opens the compare page.

**The compare page** (`/sessions/merge`) shows both sessions in full, so you can tell whether
they really are one shoot — outfit, location, light — before anything changes:

- **The older session stays — always — and is on the left** (**Stays**, green); the other is on
  the right (**Merged in**, amber). Older means the session date; without a date (or the same one)
  the earliest set release; failing that, the one created first. It doesn't matter which of the two
  you started from.
- **Facts side by side:** date, label, project, channel and content; what differs is amber.
  **On camera** lists the people — green when in both, otherwise *left only* / *right only*.
  Click a person to see only the photos showing them, in both columns; **Show everyone** undoes it.
- **Every photo, set by set.** Each column lists its sets (cover, title, channel, release) with all
  their photos; photos in no set come last under *Not in a set*. Click a photo for the lightbox.
  ↗ opens the session (or a set title, the set) in a new tab. On a phone the two sessions are tabs.
- **2-up loupe.** Hover a photo and click its pin (⫼) — one on each side — then **Compare** in the
  bar at the bottom. The two are shown large side by side; double-click zooms **both** to the same
  spot (**Sync zoom**, key <kbd>S</kbd>, turns the coupling off). <kbd>←</kbd>/<kbd>→</kbd> step to
  the next photo on the side you last clicked; <kbd>Esc</kbd> closes.
- **Merge.** The bar says "Afterwards: N photos · M people · K sets"; name, label and description
  stay those of the surviving session. **Merge sessions** asks once more — the other session is
  **deleted**, this can't be undone — and then opens the surviving session.

---

## 4. Sets

**Routes:** `/sets`, `/sets/[id]`

### Sets List

Cards display: cover photo thumbnail, title, type icon (Photo/Video), channel name, release date, participant avatars, artist names, and media count.

An **archive status dot** appears inline with the channel name:
- 🟢 Green = verified archive folder linked
- 🟡 Amber = archive folder suggestion (hover for folder name and confidence)
- ⬜ Empty outline = no archive folder linked

Hover the dot for a tooltip with folder path and file count.

**Search:** Filter by set title.

**Filters:**
- **Type** — Photo, Video, or All
- **Channel** — filter to a specific channel
- **Label** — filter by associated label
- **Person** — filter to sets with a specific model; **incl. appearing** (shown once a
  person is chosen) also lists sets they only appear in. On cards, someone only appearing
  sits after the models, smaller and dimmed; on the set page under **Appearing**. The
  **Cast** size filter counts the models
- **Release Date / Added** — date range filters
- **Has media** — toggle to show only sets with uploaded media
- **Archive** — No archive, Verified, Changed, Missing, Not imported, Stub (the archive copy is a placeholder)

**Sorting:** Newest/Oldest release, Title A→Z/Z→A, Recently added, Recently updated, Most media.

**Filter from a card (2026-10-20).** What a card shows filters the gallery when you click it:
- the **channel** → only that channel;
- a **person's avatar** → only sets with them (the filter field then reads *Name (ICG-ID)*);
  hovering the avatar shows the big headshot and **Open profile →**;
- the **release date**, part by part: in `2016-08-15` click **2016** for the year, **08** for
  August 2016, **15** for that very day. A set dated only to the year or month offers just those
  parts. With a finger, tapping the date opens a small menu of the three instead.

A click **refines**: it joins the filters already on, replaces a value of the same kind (another
channel, another date, another person), and clicking the value that is already on — shown in
the accent colour — takes it off. Every click is a step in the browser history: **Back** returns
to the view before, at the same scroll position. Elsewhere on the card a click opens the set.

**Esc clears the filters (2026-10-20)** — on every gallery with the filter bar, but only as the
last thing Esc does: an open popover, menu, dialog or lightbox closes first, a focused field
handles its own Esc (the search box empties the search), and with a selection bar showing
nothing happens. Then Esc clears all filters, search, sort and grouping. A toast offers
**Undo**, and **Back** brings the filters back too.

**Grouping:** Click the **"Group by"** button to organize sets into sections:
| Option | Description |
|--------|-------------|
| No grouping | Default flat list with infinite scroll |
| Year | Release year (newest first, undated last) |
| Channel | Channel name (alphabetical) |
| Channel → Year | Two-level: channel sections with year sub-sections |
| Label | Label name (from channel's primary label mapping) |
| Youngest participant | Age bracket of youngest participant at time of release |

Channel → Year uses nested section headers (level 1 = channel, level 2 = year) that collapse independently. Youngest participant brackets: Under 20 / 20–25 / 25–30 / 30–35 / 35+. When grouping is active, up to 500 sets are loaded at once.

**Pagination:** 50 sets per page with "Load more" in ungrouped mode.

### Create Set

Click **"Add Set"** to open the creation sheet:

| Field | Required | Notes |
|-------|----------|-------|
| Title | Yes | |
| Type | Yes | Photo or Video |
| Channel | No | Recent channels appear at the top of the dropdown |
| Release Date | No | With precision selector |
| Description | No | |
| Category | No | |
| Genre | No | |
| Tags | No | Pick from the tag catalog (Content groups); saved once the set exists |

Creating a set automatically creates a linked Draft session (the "primary session") and a SetSession link.

### Set Detail

#### Intensity on the set (2026-10-24)

A set is a **release** of what was shot in its session — intensity is recorded on the session (where the photos were made) and the set **shows it**. Once the catalog has acts, the set's sidebar has an **Intensity** box (each person's value here) and its **Intensity** button opens the same **panel** as on the session, beside the set's photos: what you tick here is **saved on the session**. (A set from several sessions picks the session at the top of the panel.)

When a session was split into **several sets** — e.g. a tame and a full release — what a set shows follows **its photos** (2026-12-02): an act counts in a set when it is linked to one of the set's photos, or to **no photo at all** (then it counts in every set of the session and is flagged *no photo*). An act whose photos are all in the other release does not count here — in the panel, the set's card and the filters alike. (The *in set / not in set* switch is retired.)

On the **Sets** list each card carries the set's intensity as a heat pill on its cover; the **Intensity** filter on /sets counts the same way.

#### Header Card

- **Type badge** — Photo (sky) or Video (violet)
- **Release date** (if set)
- **Title** — inline editable (click to edit)
- **Channel & primary label** — with link to label detail
- **Label evidence** — manageable list of label associations with evidence types (Channel Map or Manual). Add/remove labels via the inline controls.

#### Sessions Section

Shows all sessions linked to this set.

- **Primary session** — marked with "Primary" badge, always present
- **Source sessions** — additional sessions linked when media from other sessions is added
- **Compilation indicator** — a violet "Compilation" badge appears automatically when a set has more than one linked session
- **Add Source Session** — search and link an additional session
- **Reassign** — merge the auto-created primary session into an existing session (useful when you realize the media came from a different session)

#### Completeness Checklist

Visual indicators for: Title, Channel, Credits (with unresolved count), Photos, and Label evidence.

#### Description & Notes

Inline editable text fields. Click to edit, changes auto-save.

#### Cover art and the cover

The publisher's cover is not one of the set's photos. A file is either a **photo** or **cover art**:

- **Cover art** arrives by itself: the cover carried over when a staged set is promoted, and any uploaded
  file named like `Title-c.jpg` / `Title - c.jpg`. It is reached from the hero's info line — **2 cover art** next to
  the media count opens a side sheet — not in the photos — the grid, the image counts, the showcases (person, channel, label, artist), the people
  filter, `person:` / `cast:`, smart collections and the pickers leave it out.
- **The cover** is what the set shows on its card and hero. It can be cover art *or* a photo: when a set
  comes without cover art, pick a photo with *Set as cover* (or <kbd>#</kbd>) — it stays a normal photo.
- In the **Cover art** sheet (click "N cover art" / "no cover art" in the hero), per file: **Cover** (make it the cover; lit when it is), **In photos** (let it
  into the photos as well — it then counts as one, with a *cover art* badge in the grid), **↶** (not cover
  art — back to the photos) and 🗑. **Upload cover art** adds the publisher's cover and makes it the cover.
- A promo image that came in among the photos: open it, info panel → *Cover* → **This is cover art**, or
  select several and use **Cover art** in the selection bar.
- A session's **Cover art** sheet follows the session gallery's **Group by Set** switch (the layers button —
  in the sheet or above the grid, both switch together): **grouped**, each set has a heading (a link) and
  its own *Upload cover art*; **flat**, all cover art in one list, each file naming its set. Either way
  **Cover** makes a file the cover of *its set*.
- **Which cover a session shows:** its own pick if you made one (<kbd>#</kbd> / *Set as cover* in the session
  grid), otherwise the cover of its set **released first** (then the one added first), otherwise its first
  photo. The sheet says which: *The session shows the cover of …* or *its own pick* with **Back to the
  set's cover**.
- **Duplicates:** when the real picture arrives, the 512 px stand-in made at promotion is deleted, and of
  two identical cover-art files the larger one stays. Files named `Title-c` / `Title-c1` … are never
  deleted as copies: the `-c1` is often the cover without its lettering, so both stay and `-c` is the cover. Older duplicates: *Settings → System → Cover art
  duplicates* lists them side by side (copies and stand-ins ticked, publisher crops of a photo not
  ticked); untick what should stay, then delete.
- **Which file becomes the cover by itself:** `Title-c` first, then `Title-c1`, `Title-c2` … (all of them are cover
  art), then the cover carried over from the import, then a photo. A better file arriving later takes the place
  of an automatic cover, whatever order the files are uploaded in. **A cover you pick** (*Cover* in the sheet, <kbd>#</kbd>,
  *Set as cover*, *Upload cover art*) is never replaced; clearing it hands the choice back.
- **Click the cover in the hero** to see it big: cover art opens in the cover-art viewer (with its actions —
  Cover, In photos, Not cover art); a photo opens in the gallery's viewer, where ← → walks on through the photos.
- **Cover check:** *Settings → System → Cover check* lists sets whose automatic cover is not their best cover art,
  current cover next to the cover art, in four groups — a `-c1` that is the cover while `-c` is there, the import
  cover, a photo from the same upload (all ticked) and a photo from another upload (not ticked: maybe your pick).
  **Apply** switches the ticked sets; the others keep their cover, which then counts as picked by you.

#### Color and black & white

Every photo is measured when it arrives: **Color** or **B&W** (toned prints like sepia count as B&W).

- **Sets:** the **Tone** filter on `/sets` — three tiles, *Color* (only color photos), *B&W* (only black &
  white) and *Mixed* (both; one photo of the other kind is enough), each with how many sets it would show. Pick
  one or several. On a set card, a small round badge shows the share: a grey disc for B&W only, a pie for mixed
  (hover: "12 of 96 B&W"); color-only sets have none. Cover art and videos never count.
- **In a set or session:** when it holds both kinds, a pill above the photos — **All · Color · B&W**, with counts
  (they follow the people filter). A photo you correct while *B&W* or *Color* is chosen stays in view until you
  choose again.
- **Wrong?** In the viewer, info panel → **Tone** → *Color* / *B&W* (it then says *by hand · reset* — reset goes
  back to what was measured), or select several and **Mark Color / B&W** in the selection bar. Your decision
  always wins.
- **Close calls:** *Settings → System → Tone check* shows the photos nearest the line (very pale color, toned
  prints) that nobody has decided yet. Tap a photo to flip it, then **Save** — every photo on the page is then
  decided and leaves the list.
- **Search:** `tone:bw`, `tone:color` (images, sets, sessions) and `tone:mixed` (sets, sessions) — also in smart
  collections.

#### Photo Gallery

- **Justified grid** of the set's photos (cover art is reached from the hero's info line)
- **Cover selection** — hover over a thumbnail to see the cover icon; click to set as the set's cover image
- **Upload zone** — drag-and-drop or click to upload new media (anchored to the primary session)
- **Browse & Add** — opens a sheet to search and add existing media from other sessions. Selected media creates SetMediaItem links without changing media ownership. Source sessions auto-link via SetSession.
- **Lightbox** — click any thumbnail to open the full-screen viewer with cover selection and Find Similar.
  Press <kbd>#</kbd> in the viewer to make the current photo the cover (the # is the shape of the
  cover badge). It only sets: on the cover already, it just says so — to remove a cover, use the
  info panel's *Cover* button. Works in set and session galleries and for body-feature photos.

#### Archive

Links the set to its archive folder (the on-disk image/video files). It shows in the right sidebar when the link needs attention, or — when healthy — behind the green **In archive** chip in the header (click it to manage).

- **Suggestions** — if the matcher found a folder for this set, it appears as **"Possible archive match"** → click **Confirm** to link it.
- **Link folder / Change folder** — opens the **Archive Folder Picker**: search unlinked folders by name/title/date and pick one to link (or re-assign a folder from another set). Use this for **manually-created sets** that didn't auto-match a folder.
- **Unlink folder** — detaches the folder.
- **Add to list** — adds the set to the media shopping list with a P1–P3 priority.
  *(2026-12-30: P1–P3 are replaced by one ★ "must buy" beside the flag — see [Shopping List](#shopping-list).)*
- A status pill (OK / Changed / Missing / Incomplete / Pending) shows the last-checked time and file count.

#### Credits Section

Tracks who participated in the set (models, photographers).

- **Add Credit** — inline form with role selector and person search
- **Bulk add** — type comma-separated names
- **Smart suggestions** — three-tier priority: (1) known alias on this channel (violet "known alias" badge), (2) previously resolved same name, (3) frequent in channel
- **Alias creation prompt** — after resolution, if the credited name is novel, an inline "Add as alias?" prompt appears so the alias can be persisted immediately
- **Resolution states:**
  - **Unresolved** (amber) — raw name, no person linked yet
  - **Resolved** (green) — linked to a specific person
  - **Ignored** (muted) — deliberately skipped
- **Actions per credit:** Resolve (search & select person), Ignore, Unresolve

#### Tags

The set's tags, edited right here with **+ Tag** (a palette — type to find or create). Tags
the set inherits from its **sessions** show dashed and dimmed; remove those on the session.
Everything shown here also applies to the set's images.

#### Edit, merge & delete

- **Edit** — modify all set fields in a sheet
- Two different merges in the ⋯ menu, named by what you mean (2026-10-20):
  - **Same shoot as…** — this set and another **different** set come from one shoot. The sets
    stay; their **sessions** become one. Opens the session finder for this set's session, then the
    compare page, which leads back here. See *Merging sessions*.
  - **Same release imported twice…** — the **same** release exists as two sets (a duplicate).
    The duplicate is folded into this one; the set with more data survives.
- **Delete** — permanently delete the set and all associated data

---

## 5. Collections

**Routes:** `/collections`, `/collections/[id]`

Collections are user-curated albums of media items. They can be **global** (cross-person) or **per-person** (scoped to a single person's media).

### Favorites (ADR-0019)

**Route:** `/favorites`

A **favorite** is a single global per-image flag, separate from collections:

- **One-click heart** — tap the ♥ in the image viewer toolbar, or press <kbd>.</kbd> in the
  viewer. A filled-heart badge appears on favorited grid tiles. The `/favorites` page is the
  gallery of all favorites, with a **Person** filter and a **Favorite persons** toggle.
- **Favorite persons** — the ★ on a person (detail hero) marks a favorite person; the People
  browser has a **Favorite** filter pill.
- **Back to the set** — see *Back to where a photo comes from* under **Lightbox**: from any
  favorite, <kbd>O</kbd> opens its set on that very photo.

### Photo marks: Iconic, Favorite, Outtake

Three marks you set on a photo while browsing — they also decide which photos lead a
person's **Showcase**:

| Mark | Icon | Key in the viewer | What it is |
|---|---|---|---|
| **Iconic** | amber crown | <kbd>-</kbd> | the person's signature photos — they lead the showcase |
| **Favorite** | red heart | <kbd>.</kbd> | the global favorite (see above) |
| **Outtake** | violet bookmark | <kbd>,</kbd> | photos you like and want to keep in view |

The three keys sit side by side on a German keyboard and rise to the right like the ladder on screen:
<kbd>,</kbd> Outtake ▸ <kbd>.</kbd> Favorite ▸ <kbd>-</kbd> Iconic. Iconic and Outtake are the tags `iconic` and
`outtake` in the **Judgment** group — so the tag filter (`iconic`, `-outtake`), smart collections and
bulk tagging work with them as with any tag; they just get their own icons instead of a tag dot.
(The `outtake` tag is created the first time the marks are used, if it doesn't exist yet.)
The two tags are **protected**: in the tag catalogue they show a 🔒 *photo mark* label and can't be
renamed, merged into another tag or deleted (merging another tag *into* them is fine). Their
description, aliases, group and sub-tags stay editable.

**The marks are tiers:** Outtake → Favorite → Iconic. Setting a mark also sets the ones below it, and
removing a mark also removes the ones above it:

| You… | …and the app also |
|---|---|
| mark **Iconic** | sets Favorite and Outtake |
| mark **Favorite** | sets Outtake |
| remove **Outtake** | removes Favorite and Iconic |
| remove **Favorite** | removes Iconic (Outtake stays) |
| remove **Iconic** | nothing — Favorite and Outtake stay |

This holds wherever the mark changes — the viewer's keys and buttons, a tile, the selection bar, and
also the tag palette or a quick-tag slot when the tag is `iconic` or `outtake`.

- **In the image viewer:** the marks are one ladder in the middle of the toolbar — Outtake ▸ Favorite ▸
  Iconic, lowest on the left — click a step or press its key; pressed again, the mark comes off.
- **On a grid tile:** a set mark shows as a small coloured badge at the right edge. Hover the tile
  and all three appear (the unset ones as outlines) — click one to mark the photo **without opening
  it**. On touch screens, and while several photos are selected, the badges only show.
- **For a selection:** with photos selected in a set or session gallery, the selection bar has
  **Iconic** and **Outtake** buttons. If all selected photos already carry the mark, the button
  removes it from all; otherwise it adds it to all (a dashed outline means "some have it").

### Fast collection assignment (ADR-0019)

In the image viewer:

- **Quick-add palette** — press <kbd>B</kbd> (or the folder-plus toolbar button) to open a
  fuzzy palette; type a collection name and press Enter to toggle the current image's membership.
- **Target collection** — on any collection, the ★ "Set as quick-add target" marks it as the
  one-key destination; press <kbd>G</kbd> in the viewer to add the current image to it.
- **Convert to favorites** — a collection's ♥ button marks all its images as favorites (used to
  retire a hand-made "FAV" collection, which you can then delete).

### Tagging images in the viewer (ADR-0033)

- Press <kbd>T</kbd> (or the tag toolbar button) to open the **tag palette**. Type to find a tag
  by name, alias or group and press Enter to toggle it. The palette **stays open**, so you can
  add several tags in a row. Esc closes it.
- Groups that fit images (Pose, Framing) are listed first. Every content tag can still be put on
  an image, e.g. one *Outdoor* image in a *Studio* session.
- **New tag:** type a name nobody has used yet and choose **Create “…” in <group>**.
  - <kbd>Tab</kbd> / <kbd>Shift</kbd>+<kbd>Tab</kbd> picks the group. *(Replaced 2026-12-29 by the group step — see below.)*
  - The last group you created a tag in is remembered.
  - The fuzzy matches above the Create row are the "did you mean" — check them first.
- **How the palette finds and orders tags (2026-12-29).** It looks at a tag's **name and aliases** only —
  no longer at the group's name (type `group:theme` to list a group). While you type, one **flat list**:
  - order: the exact name · names that **begin** with what you typed · names where a **word begins** with it
    (after a `-`: `sceni` → theme-**sceni**c) · names that merely **contain** it; within each, groups that fit
    the item first, then the most used;
  - each row shows its group (`● Theme › theme-scenic`), the typed letters are marked, the best row is
    preselected — Enter sets it;
  - **Similar**: when fewer than five tags match, near misses with a typo (`scneic` → theme-scenic) follow apart.
  The search signs (`=x`, `!x`, `mar*`, `name:`, `group:`, `alias:`) work as before.
- **The empty palette** shows **On this image** (the tags set — in a selection the ones some or all carry,
  with `3/12`), then **Recent** (the 8 tags last set by hand on this kind of item, on every device), then all
  groups to browse.
- **Creating a tag (2026-12-29):** choose **+ Create “…”** (Enter or click) — a second step asks for the group.
  **Suggested** come first: the group of the name's prefix (`outfit-…` → Outfit color), the groups of similar
  tags, the group used last; the best one is preselected, so Enter, Enter creates it. Type to filter the groups;
  Esc goes back to the search. A name that already exists elsewhere is flagged there as before.
- The info panel's **Tags** section shows the image's tags:
  - **Solid chips** are the image's own tags; ✕ removes one.
  - **Dashed, dimmed chips** come from the image's **session** or one of its **sets**. Hover one to see where it comes from. Remove it on that session or set.
  - **Struck-through chips** are inherited tags that the image overrides. In an exclusive group (Setting, Framing) the closest level wins: image over set over session.
  - **↳ on a solid chip** (2027-01-01): you set the tag on the image although its set or session carries it too —
    it struck you on this photo. Hover shows where else it comes from.
- **Own vs inherited (2027-01-01):** on an image a tag of its own says "this struck me"; what its set or session
  passes down is context (e.g. *outdoor* on the whole set). You may set an inherited tag on a single image again:
  in the tag palette such a row shows **↳ from set …**; choosing it makes it the image's own — the set's tag stays.
  - **Amber badges** are workflow to-dos. Their ✕ means "done".
- Gallery tiles show one small dot per own tag, in the group's colour. Hover the dots for the names.
- The filmstrip toggle moved to <kbd>S</kbd> (in the viewer, the archive workbench and the
  contradictions view alike).

### Filtering by tags (ADR-0033)

**Tags** filter button:
- **Browsers:** /people, /sets, /sessions.
- **Image galleries:** /favorites, and the galleries on a set's and a session's page.

**Clicking in the panel:**
- **Click** a tag to include it; click again to drop it.
- **Alt-click**, right-click or the ⊘ button excludes it: "not Studio".

**How tags combine:**
- Tags of one group match **any** of them (Beach *or* Pool).
- With two or more tags of a group picked, the group's **any / all** switch makes it **all** of them.
- Different groups must **all** match (Beach *and* Bikini).
- A parent tag finds its sub-tags: *Swimwear* also finds *Bikini*.

**Counts:**
- Browsers: how many people/sets/sessions carry the tag, own or inherited.
- Galleries: counted within the gallery.
- Image galleries (2027-01-01): the number is the images that carry the tag **themselves**; a second, fainter
  number (**12 · 340**) counts those carrying it with what their set or session passes down.
- Tags nobody uses are hidden unless you tick **unused**.

**Chips:** each active filter shows as a chip in the *Filtered view* bar. ✕ removes it. On image and set filters, the chip has a **level** choice:

| Level | Matches when the tag is… |
|---|---|
| anywhere (default) | on the item or inherited (images inherit from their session and sets, sets from their sessions). In a one-per-item group the closest level wins: an image tagged *Studio* in an *Outdoor* session counts as Studio only. |
| **Images since 2027-01-01:** on the image (default) | the image's own tags — what struck you. This replaces *anywhere* as the default for images (sets keep *anywhere*). Text: a plain term, or `@image:` |
| own or inherited | the former *anywhere*: on the image or inherited from its sets and session, closest level winning as above. Text: `@all:` (works on sets too) |
| on the image / on the set | on the item itself |
| on its set / on its session | on that level, whatever the item says |

**URL:** the filter is part of the address (`?tags=…`), so filtered views can be bookmarked and shared. It also combines with every other filter on the page.

**Query box:** next to the Tags button.
- It shows the active filter as text and applies what you type on <kbd>Enter</kbd>. The chips and the panel edit the same text.
- **Suggestions** follow the word at the cursor: groups (`location:`), tags (`location:beach`), levels (`@session:`) and conditions (`is:fav`).
- <kbd>↑</kbd>/<kbd>↓</kbd> choose a suggestion, <kbd>Tab</kbd> takes it, <kbd>Esc</kbd> throws away what you typed.

**Syntax:** the filter text itself:

| Example | Meaning |
|---|---|
| `beach` | a tag by name or alias, in any group |
| `location:beach,pool` | Beach or Pool (group:tag) |
| `outfit:*` | any outfit tag |
| `=swimwear` | exactly Swimwear, not its sub-tags |
| `-setting:studio` | not Studio |
| `@session:setting:outdoor` | the session must carry Outdoor |
| `~pool ~bikini` | Pool or Bikini, across groups |
| `is:fav` | favorites (images, people) |
| `is:untagged` | items without own tags |
| `has:workflow` | items with a to-do tag |
| `rating>=4` (also `>`, `<=`, `<`, `=`) | by rating (sets, people) |
| `person:AB-1234` | images showing that person as a model (session models minus "not shown", or linked directly); sets/sessions with them as a model; on /people that person |
| `cast:AB-1234` | like `person:`, but also where they only appear (role *Appearance*; on images only where marked shown) |
| `persontag:fitness` | images, sets or sessions whose cast carries a person tag |
| `label:Nubiles` | by label (sessions: producer; sets: the channel's owning label; images: either) |
| `type:video` | videos (images, sets) |
| `act:Topless`, `act:"G-G/Kiss on the lips"` | an intensity act by name, or scenario/name: images linked to it as evidence; sessions, sets and people where it was ticked |
| `actlet:"Close-up"`, `actlet:"Flaunting Pussy/Close-up"` | an actlet by name, or act/name (2026-11-29): images marked with it; sessions, sets and people where it was ticked. An actlet's implied tags also find its marked images — `close-up` finds a photo marked *Flaunting Pussy · Close-up* that implies it, though the tag is never written on the photo |
| `intensity>=6` (also `>`, `<=`, `<`, `=`) | by intensity: a session's (its best person), a set's (its sessions'), a person's **peak**; an image's best act it is evidence for. Max counts as 10. Nothing recorded never matches |
| `intensity:G-G>=5`, `intensity:"Special one<3"` | the same within a scenario — only acts there count (a session's Max does not) |
| `rated:unrated`, `rated:rated` | where the models' intensity stands (sessions, sets): no model has an act · a model has an act (or Max) — the retired `review` / `done` read as `rated` |

A condition that does not apply to the page (`type:video` on /people) shows as a warning chip and is ignored. So does an unknown ICG-ID, tag or label.

Reordering a set's images is switched off while a tag filter is active, since it would only re-sort the visible ones.

### Naming tags

A good catalogue stays searchable as it grows. The rules:

1. **A tag name is unique across the whole catalogue.** Groups *order* tags, they do
   not tell them apart: `#name` files, the query box and the **T** palette all go by
   name, and a name used in two groups has to be written `group:name` /
   `#group=name` everywhere.
2. **A property of a thing → one tag naming the thing first, then the value**, in the
   thing's group. Nail polish colour and outfit colour are two dimensions:
   `nailpolish-red`, `nailpolish-black` (group *Nails*), `outfit-red`, `outfit-black`
   (group *Outfit color*). Never two loose tags *Nail polish* + *Red* — a set with a
   red dress and black nails would then match "red nail polish". Only create the
   combinations you will search for.
3. **Hierarchy only for "is a"**: `nailpolish-red` is a `nails-polished`, Bikini is a
   Swimwear — filtering by the parent finds all its sub-tags. Never for "has":
   *Red* is not a kind of *Nails*. Two levels are nearly always enough.
4. **Exclusive groups** only for single-valued dimensions (Setting, Framing). Colours,
   outfits, nails are not exclusive (two-tone polish, a red-and-black outfit).
5. **Synonyms are aliases**, never a second tag: `rote-naegel` → `nailpolish-red`
   (an alias also works as a `#…` file on disk).
6. **"Everything red"** is a saved filter / smart collection —
   `nailpolish-red OR outfit-red` — not a parent tag *Red* (a tag has one parent, and
   `nailpolish-red` needs it for "is polished nails").
7. **One spelling, enforced: kebab-case** — lower case, `a-z 0-9`, one hyphen per
   word gap: `natural-light`, `upload-hd`, `black-and-white`, `nailpolish-red`. The
   app saves every new or renamed tag in this form, whatever you type
   (`Golden Hour` → `golden-hour`, `Rote Nägel` → `rote-naegel`, `&` → `and`), and
   shows the result before saving. English names; acronyms in lower case; no digits
   standing in for words (`skimpy-to-nude`, not `Skimpy2Nude`). What you see is what
   you type — in the query box (no quotes needed), as a `#…` file, in the palette.
   **Aliases** may keep any spelling (`B&W`, German words): they are how other
   spellings find the tag. The query box also reads any spelling in the one
   spelling, so `from_behind` or `Looking at viewer` find `from-behind` and
   `looking-at-viewer` (Danbooru names work as typed). **Group names** stay readable headings (`Mood & Light`);
   in a query you type their short form (`mood-light:`).
8. **Level:** tag where the property holds — nail polish usually on the set or
   folder (images inherit it), an outfit colour on the images when it changes within
   the set.

**The app helps:** every name field shows the spelling it will be saved in. Creating
or renaming a tag whose name already exists in another
group (or is an alias) shows a hint with a one-click unambiguous name
(`red` in *Outfit color* → `outfit-color-red`); creating anyway stays possible. The
catalogue in `/tags` marks names used in more than one group as **ambiguous**.

### Body and outfit tags

Tags describe how someone **appears in this material**; the person attributes
(hair colour and length, skin tone, freckles, build, sizes, eyes, vision aids) and
body marks/modifications (tattoos, piercings) describe **the person** and are tracked
over time. So the hair *style* is a tag, the hair *colour* an attribute; a tan or tan
lines in this shoot are tags, the skin tone an attribute; glasses worn in a shoot are
an accessory, "wears glasses" is the vision-aids attribute.

| Group | Examples | Note |
|---|---|---|
| Skin | `skin-tanlines`, `skin-tanned`, `skin-oiled`, `skin-wet` | visible state, per shoot |
| Hair styling | `hair-ponytail`, `hair-braids`, `hair-up`, `hair-wet` | often per image |
| Makeup | `makeup-none`, `makeup-natural`, `makeup-glam`, `makeup-red-lips` | |
| Nails | `nails-natural`, `nails-polished` ⊃ `nailpolish-red`, `nailpolish-black`, `nails-french` | a polish colour implies polished |
| Grooming | `grooming-shaved`, `grooming-trimmed`, `grooming-natural` | exclusive — one per shoot |
| Body decoration | `decoration-body-paint`, `decoration-glitter`, `decoration-temporary-tattoo` | real tattoos are body marks |
| Garments | Tops, Bottoms, One-piece, Swimwear, Lingerie, Footwear (`high-heels`, `boots`), Legwear (`thighhighs`, `pantyhose`) | per photo, through the Composer (below) |
| Outfit color | `outfit-red`, `outfit-black`, `outfit-white`, … `outfit-multicolor` | main colour |
| Outfit material | `material-lace`, `material-leather`, `material-latex`, `material-sheer`, … | |
| Accessories | `accessory-glasses`, `accessory-sunglasses`, `accessory-choker`, `accessory-hat` | |

Added per tenant by `scripts/add-body-outfit-tags.ts` (add-only: existing groups and
tags are never changed). It also moved `tanlines` from Theme into `skin-tanlines` —
`tanlines` stays an alias, so `#tanlines` files keep working.

### The Composer: pose, clothing, camera, expression (ADR-0042)

A workbench for tagging the people in photos, one photo after the other. Open it with
**Compose** above a set's or session's photos, from a selection (it opens on the first
selected photo), or from the viewer's toolbar (the shapes icon) — on xpulse.

- **Framing first:** a slim row at the top — how much of the person the photo shows — `close-up · portrait · upper-body ·
  cowboy-shot · full-body · wide-shot · lower-body · detail · macro`. It decides what
  else is asked: a close-up or macro drops the pose, a partial view and a detail ask
  for the **region**, a macro has no Expression tab (ADR-0043).
- **Tabs** — **Figure**, **Clothing**, **Camera**, **Expression**, **Detail**, and on
  xpulse **Acts** (keys **1–6**, only the tabs the framing leaves open). **Acts** holds
  the detail behind the intensity acts — what she does or has done (stimulation,
  penetration, group sex, toys and gear, cum and fluids, bondage and discipline,
  exposure, circumstances such as a glory hole or a condom); the intensity act says
  which hurdle was taken, the tag what exactly happened. Each tab is a list of **facets**, each
  facet a set of tiles: the tag and its one-line definition. Everything goes on the
  **photo**, never the set: clothing changes during a set.
- **Facets follow the photo (ADR-0043):** what you picked decides what is asked. A
  facet shows what is **typical** first; the merely possible ones wait behind **N
  more**; what cannot be (a seat while standing, legs in a portrait) is left out. A
  value already picked always shows. Facets marked **· one** take one value: a pick
  folds the facet to one line (✎ or a click reopens it), and the **next facet to
  answer** is outlined and scrolled into view.
- **Figure:** pick a **base posture** first (one — **Shift-click adds a second** for
  two people). Then its facets: **Seat** (only for sitting — on-floor, raised-seat,
  legs-hanging), **Lying orientation** (only for lying), rest point, torso lean and
  shape, leg position, **knees** (knee-up, knees-up …), feet, arms, hands, head,
  motion.
- **Two or more people:** when the photo shows more than one person (its *people
  shown*), a **person bar** appears above the framing row: `Anna (ICG-…) · Bea (ICG-…)`.
  Figure, Expression, Clothing and Detail then describe the person chosen — a “one”
  facet holds per person, so Anna can stand while Bea kneels; the framing and the
  Camera tab stay the photo's. **`[`** and **`]`** switch person. The bar above the
  buttons names whose change it is (`Bea: + kneeling`). Tags written before people
  were told apart show grey (*N to give to someone*) — a click gives one to the
  person chosen. A photo showing one person needs no bar: what you pick is hers.
  Search still finds the tag on the photo; the attribution says whom it describes.
- **From a detail to the person archive:** when a region is picked for a known
  person (the one person shown, or the person chosen in the bar), her body marks and
  modifications there are offered under the tabs — `Anna (ICG-…) here: Rose · thigh_l
  → Tattoos`. A click hangs the photo into her archive under that mark, as the
  viewer's detail sheet does (a copy in her reference session); the tags stay as
  they are.
- **Named forms:** when what you picked adds up to a named form, a chip offers it —
  `sitting + folded + legs-together` → **= seiza?**. Taking it replaces the parts
  (they stay findable: `seiza` counts as `sitting`); nothing is merged on its own.
- **Detail:** **Region** (face, eyes, lips, neck, shoulders, arms, hands, bust,
  **midriff**, navel, back, hips, buttocks, crotch, legs, thighs, feet …), **Feature**
  (tattoo, piercing, scar, mole, freckles, nail polish …) and **Skin** (oiled, wet,
  sweat, sand, tan lines). A region brings its own facets back: legs ask for the
  knees and legwear, the face for the expression.
- **Clothing:** pick the garments; the **state matrix** then offers each garment its
  states — `bra ▸ torn-bra · wet-bra · bra-pull · open-bra …`. A dashed chip is a
  combination that does not exist yet: the first tap creates it, implying the garment
  and the general state (`torn-bra` counts as `bra` and as `torn-clothes`, shown as a
  faint tick). Then **Undress**, **Position**, **Fit** and **Impression** — Formality
  (one), Coverage (one), Style, Context.
- **Camera:** camera angle (one), facing (one), lens & perspective (incl.
  depth-of-field, blurry-background). From behind, the face facets go — unless
  `looking-back`.
- **Expression:** gaze, eyes, mouth, blush, tears.
- **Enter** writes the photo and moves on; **→** (Skip) moves on **without writing**;
  **←** goes back; **Esc** leaves. The bar above the buttons shows what Enter would
  change (`+ kneeling`, `− standing`).
- **Nothing is dropped silently:** leaving a photo you changed — Skip, →, ←, the
  filmstrip, Back, Esc — first shows an amber *Not written* bar. **Enter** writes and
  goes where you were heading; the **same move again** (or *Discard*) drops the
  changes; *Stay* keeps you on the photo. An offer carried over from the last photo
  that you did not touch is not a change. Closing the tab with unwritten changes asks
  too.
- **Pins:** a pinned tab (📌 — Clothing and Camera by default) is **carried over**:
  the next photo is offered what you last wrote there, dashed, as long as it has
  nothing of its own in that tab. Enter takes the offer; a tap changes it. The pins
  are remembered in this browser.
- The **filmstrip** shows one dot per tab under each photo, lit when it has tags there.
- **Many photos at once:**
  - **Select** in the filmstrip — **Ctrl/⌘-click** adds or drops a photo, **Shift-click**
    selects the run from the current photo. The tiles then show how many of the
    selected photos have each tag (`12/30`, a grey tile = some have it, filled = all).
    A click adds the tag to all (a value of a “one” facet or an exclusive tag also
    removes the others of its kind; Shift adds a second), a click on a tag all of them have removes it, a second click
    takes either back. **Enter** (or *Apply to N photos*) writes it; **Esc** clears the
    selection.
  - **Paint** (top right): pick tags for the brush, then press and drag over the
    filmstrip — each photo touched gets them. Hold **Alt** to erase what the brush
    holds. **Esc** ends painting.
  - **Pass** (top right): pick one section — Base posture, Shot, Seat, Torso, Camera
    angle, Facing, Gaze or Region — and go photo by photo: a key **1–9** writes that tag (replacing
    the photo's other tag in the section) and moves on; **0** clears the section;
    **→** / Space skips; **Esc** ends the pass. Writes happen at once in this mode.
- **Pictures on the tiles:** hover a tile for a moment (long-press on a phone, or the
  ⓘ in its corner) and its **card** opens — the definition, the spellings that find it,
  its **examples**, the photos already tagged with it, and **Do not confuse with**
  (`seiza` next to `kneeling`, each with its example). **Use the photo on screen**, or
  tap a tagged photo, and **draw a box tightly around the subject** — the whole
  person, the face, the garment. You do not frame the tile yourself: a rule per tab
  does, so every example of a tab compares. **Figure** (3:4): the person fills 85 %
  of the tile, the head 7 % below its top edge. **Expression**: the face fills 70 %,
  centred. **Clothing** and **Camera**: the subject fills 85 %, centred. Where the
  photo ends (a lying person in a tall tile) the tile shows a neutral band rather
  than changing the scale. The preview beside the photo shows the tile; draw again
  to replace the box. The first example becomes the tile; up to five per tag, ★ picks
  the tile, × removes one, a click on an example frames it again. Once a group has a picture, its tiles become a picture grid (tags without one
  show their definition in the same shape). The Camera tab draws its own pictograms —
  how much of the person the frame holds, where the camera is, which way the body
  faces.
- **The set as its photos are tagged:** the set page's sidebar has a **Composer** card
  — per tab how many photos are tagged there, and the tags they carry with counts
  (`high-heels 8`, `lingerie 4`); a tag filters the gallery to those photos. It is
  computed from the photos, never stored on the set. A set card shows a hairline
  along the bottom of its cover — how much of the set is tagged (green when all).
  To find sets by what their photos carry, use **`@photos:`** in the query box on
  `/sets` or `/sessions` — `@photos:high-heels`, `@photos:kneeling -@photos:nude`; a
  plain `high-heels` still asks the set's own tags.
- **Presets** (top right): a named set of tags to add and to remove. Save what is
  picked now (on a photo: its tags; on a selection or the brush: the change), then
  use it on the photo on screen, as a selection's change or as the brush. It plays
  like clicks — a base posture in a preset replaces the photo's. The same name saved
  again replaces the preset. A preset can mix a pose and a view ("Gynäkologen-Sicht":
  lying, on-back, m-legs, facing-viewer, crotch-focus). On a duo the person described
  takes its Figure, Expression, Clothing and Detail tags, the photo its Camera tags —
  the menu says whom ("Pose, expression, clothing → Anna (ICG-ID)", and "→ Anna" on
  each preset that holds a pose). Nothing is blocked: switch the person first if needed.
- **Keys inside a card or menu** stay there — Esc closes the card, it does not leave
  the workbench.
- Tag names follow Danbooru, in the catalogue's spelling; the Danbooru name is an alias,
  so `looking_at_viewer` in the query box finds `looking-at-viewer`.
- **+ value** under a facet adds a value right there: type its name, Enter. It joins
  the end of the facet, takes the facet's relevance, and is picked on the photo at once.

#### Settings → Composer

**Settings → Catalogs → Composer** keeps what the workbench asks. Two tabs:

- **Tree** — the paths, their sections, the facets in them and their values, in the
  workbench's order; ↑ ↓ on a row move it among its neighbours. Select a row to edit it:
  - a **path**: its name, its tile shape, whether it is carried over to the next photo,
    and whether it **describes a person** (picked per person on a photo with two people);
  - a **path** also takes **Add a section**;
  - *(2026-12-31)* the page is now called **Tag areas**: its paths are the areas every tag view is ordered by (the
    Tags page, Settings › Tags; palette and facet panel follow once decided); each tag group lives in one section. A section has
    **Shown in the Composer** — off, it only orders its area elsewhere (set-level clothing, workflow); the tree marks it
    *not in Composer*. **Add a facet** suggests the tag groups in no area yet;
  - a **section**: its name and whether pass mode offers it (the section named **Framing**
    is the row above the tabs); **Add a facet** (one or many answers — a new tag group
    set up like the path's other facets, or a tag group of that name not yet in the
    Composer); an empty section can be removed;
  - a **facet**: **One** answer (a pick replaces) or **Many**; what it does **where no
    context has a say** — Typical, Possible, or **Waits** (asked only once a context
    asks for it: the seat waits for *sitting*); how its examples are **framed** (how
    much of the tile the subject fills, how far from the top, the tile shape — empty
    inherits the path; a change cuts the facet's examples again); **Add a value**; and
    **Take out of this section** (the tag group and its tags stay, in /tags and on photos);
  - a **value**: its name and definition, the **body region** it stands for (a Region
    value — the archive bridge looks there), its **pose sketches** (the sketches from the library that illustrate it; ★ marks the one
    shown on its tile, the others appear in its card; **Link from library** picks one, **Trace
    new** traces one on the value's own photos, the unlink button takes it off — the sketch stays
    in the library), a **line drawing** (SVG, PNG or WebP —
    shown on the tile before the photo example), and its **relations**: what it implies
    (its parent, or its parts for a named form), what implies it, what it is **not to be
    confused with** (shown in its card), and **New named form**: pick the other parts,
    name it — the workbench offers it once all parts are picked (`= seiza?`).
    *Aliases, merge, delete* open the value in /tags.
- **Sketches** — the **pose sketch library**: standard pictograms of poses that illustrate the
  pose / posture tags, the way a flag illustrates a nationality. Every sketch has the same build,
  whoever is in the photo. Sections by **Base posture** (standing, sitting, kneeling …), **Unsorted**
  first — freshly traced poses wait there. **Sets** (2026-12-06): each posture has a slot per view,
  **Side** and **Front**, for its **base sketch** — the neutral figure. **Draw** starts it from the
  posture's starting pose, or pick one of the posture's free sketches. Under a base sketch, grouped
  by Composer section, are its **variants** and a dashed **placeholder** for each value still missing
  (the values of the sections drawn in that view that can occur with the posture). **Derive** opens
  the tracer on a copy of the base sketch: move only what the value changes — the strip **Parts**
  shows which parts are the variant's own (click one to take it from the base sketch again); the
  rest follows the base sketch, also when you correct it later. The value's photos can lie
  underneath for reference. **Doesn't fit** hides a placeholder for that posture (**Show hidden
  placeholders** brings it back). A base sketch with variants can only be deleted after **detaching**
  them (they become free sketches). Which view variants are drawn in is set on the section
  (**Pose variants drawn** Off / From the side / From the front), and can be overridden on a facet
  and on a single value (**As section** / **As facet** inherits) — the narrowest setting wins. Knees
  and Feet are drawn from the side, with knees-together-feet-apart, knees-apart-feet-together,
  pigeon-toed and contrapposto from the front. A variant whose value moved to another view shows
  under **Other** until it is drawn again. In the Composer a value's
  tile draws its variant for the posture chosen on the photo; a small amber dot on a tile means it
  shows its ★ instead — click the dot to derive the variant. The parts a section is about (the legs
  for Legs) are drawn in blue; on a value's panel **Em** sets that emphasis by hand per sketch.
  **Presets with a sketch:** in the workbench's **Presets** menu a preset can show a pose sketch
  (the figure icon on its row picks one from the library, or **No sketch**) — a typical pose,
  recognised at a glance and tagged in one click.
  Free sketches, each card: the figure, the photo it was traced on (small,
  provenance only — the photo is neither tagged nor made an example), its working title, the
  tags it illustrates (★ = on that tag's tile). Set the group right on the card; **Edit** reopens
  the tracer; delete asks first when the sketch is linked. Filter **Not linked** and search by
  title or tag. New sketches come from **Trace pose** in the photo viewer's toolbar (any photo):
  the joints are proposed on this machine (nothing is uploaded); drag each point onto the joint —
  blue is her left, amber her right; Tab moves through the points, arrows nudge, Shift further; the
  diamond (mid-back) bends the torso. **Details** (hands, feet, pussy, anus) are off until switched
  on. **Depth**: per limb (unfold for each segment) ++ in front of all, + in front, − behind,
  −− far behind — or click a limb's line in the photo to cycle it; the eye hides a part you can
  only guess. **Norm lengths** (on for new sketches) draws every segment at its standard length,
  only its direction traced — nothing looks squashed; poses into depth read best drawn from the
  side: **Hide photo** and **Start from** a starting pose (standing front/side, sitting, kneeling,
  lying, all fours). The build comes from the limb lengths, the same for every sketch (the dashed
  head ring only shows it); **Scale by hand** lets the ring set it when every limb is foreshortened.
  **Arms / Legs symmetric** mirrors the side you move — the torso becomes symmetric too, head,
  mid-back, pussy and anus sit on the dashed symmetry line, which you can drag or make **Vertical**.
  **Block** (a seat, bed, step — two corners) and **Line** (floor, wall, slope — two ends) sketch
  what she is on or against, drawn light grey behind her and trimmed to her size (Delete removes
  the chosen one). Then a working title (optional), the group (proposed
  from the tags you link) and the tags it illustrates (optional) — **Save sketch**.
- **Relevance** — one path at a time. Rows are the whole path, its facets and (unfold a
  facet) its values; columns are the **contexts** you switch on above — whole groups
  (Posture, Framing, Region …) or a single tag (**Another context**). A click on a cell
  cycles **●** typical → **○** possible → **✕** hidden → back to inherited. Bold marks
  are set in that cell, faint ones come from the facet or path above; a dot means the
  context has no say and the **Default** column answers. On a photo with several
  contexts the strictest wins.

### The tag browser (/tags, ADR-0033)

**Tags** in the sidebar opens the tag browser.

**Catalogue since 2026-12-31 — areas left, pictures right.** *(Replaces the page of every group open at once; the
managing list described below is now behind **Edit**.)*
- **Left: the tag areas and their sections** — the same structure as the Tag Composer (Workflow & judgment · Scene ·
  Figure · Clothing · Camera · Expression · Appearance · Detail · Acts · Person; groups in no area come last under
  *Without area*). Each section shows how much its tags carry, with a thin bar; empty sections are pale; an area folds
  with a click on its name. ◌ marks a section that is not asked in the Composer.
- **Right: the chosen section's groups**, each tag as a **tile** — its picture (the Composer's title example, else the
  newest photo carrying it, else the cover of the newest set carrying it), its name, how much carries it with a bar,
  and the first line of its description; sub-tags carry ↳. A click opens the tag's page.
- **Catalogue order | By count** sorts the tiles; **Used | All** — unused tags are folded into *+ n unused* per group
  (a click shows them) or shown pale.
- **Find a tag** (left, on top) ranks like the tag palette; Enter or a click jumps to the tag's section and rings its
  tile.
- **Right-click a tile** for its ⋯ menu (rename, move, sub-tag, merge, delete).
- **Edit** shows the chosen section as the managing list of before (ticks, bulk bar, drag, F2 / Del, + new tag, the
  clean-up filters) — **This section | All sections**; **Edit areas** opens Settings › Tag areas. **Done** goes back.
- The page remembers the section, Edit, the order and Used | All in this browser.
- **Relations (2026-12-31)** — the tree shows one relation: a tag *is a kind of* its parent in the same group (bikini
  under swimsuit). What a tree cannot show is a sky-blue chip at the row and a line on the tile: **⊂ bikini · Swimwear**
  — a parent in another group (bikini-bottoms in Outfit) or a further parent a combination *implies* (bikini-lift →
  clothes-lift and bikini). The filter **Several parents** lists every such tag to check.
- **The inspector** (Edit: click a row, or a chip): *Kind of* (its own parent — set, change, remove), *Implies* (further
  parents — add by search, × removes), *Implied by* (every tag under it, any group, marked kind of / implies; a click
  shows that tag), *Aliases* (add with Enter, × removes). Dragging a tag onto another now also offers *also implies*.
- **Reaching the relations (2027-01-01)** — besides a click on a row: **⋯ › Relations…** (also on a tile — the page
  switches to Edit with that tag's relations open), **R** on a focused row, and **Edit details…** on the tag's own page
  now shows *Kind of · Implies · Implied by* below the aliases (a click on a related tag opens its page in edit).
- **Deleting keeps the chains (2027-01-01)** — sub-tags move up as before; now the *Implies* links bridge too: a tag
  that implied the deleted one implies its parents directly (bikini-lift → clothes-lift → lift: delete clothes-lift,
  bikini-lift implies lift), and a sub-tag takes the deleted tag's further parents. The delete dialog lists each
  ("bikini-lift now implies lift directly"). Removing a tag from one image or set deletes only that assignment —
  what it implied is computed, never stored, so it goes with it.
- The **same areas** head the groups in Settings › Tags. (The tag palette and the facet panel keep their order for now
  — to be looked at separately.)

**Catalogue (before 2026-12-31, now the Edit view)** — every group with its tags as a tree (sub-tags indented). This is
where tags are **managed**; Settings › Tag groups only sets up the groups.
- Next to each tag: how many people (P), sessions (Se), sets (S), images (I),
  projects (Pr) and archive folders (A) carry it themselves — or *unused*.
- Find a tag with the search box. The filters **Unused**, **Ambiguous** (same name in
  several groups) and **Similar names** (likely the same tag — merge?) help clean up.
- **New tag:** the **+** next to a group's name. Type, Enter, type the next one; Esc
  stops. The field shows the spelling it will be saved in.
- **Every action is in the ⋯ menu** at the end of each row — or right-click the row:
  **Rename** (F2), **Edit details…**, **Move to group…**, **Sub-tag of…**,
  **Merge into…**, **Delete…** (Del). Click a row's name or press Enter for its page.
- **Move to group** checks first and says what is in the way, with numbers: items
  the new group's domain does not allow (e.g. images when moving into a person
  group), items that would hold two tags of a one-per-item group, or a tag of the
  same name already there (then: *Merge into it instead*). Sub-tags come along unless
  you untick it. Nothing moves while a conflict is shown.
- **Several at once:** tick the boxes (Shift+click ticks a range, Space toggles the
  focused row). The bar at the bottom moves them to a group, makes them sub-tags of
  another tag, merges them into one, or deletes them.
- **Delete** shows how many people, sets, images, … lose the tag, and that archive
  folders keep their `#…` files (the next scan lists them as unknown names). It
  cannot be undone — merge instead to keep the assignments.
- **Drag** a tag onto another tag: make it a **sub-tag** or **merge** the two. Drag it
  onto a **group's title** to move it to that group (the same check as above).
- **Groups & settings** opens Settings › Tag groups (domain, typical level, colour,
  one-per-item).

**A tag's page** (click its name):
- Its group, its parent, its description, its aliases and its sub-tags. Sub-tags count as the tag.
- **Edit** opens the editor: name, typical level, description and aliases (add or
  remove) in place, **Save**; plus **Move to group…**, **Sub-tag of…**,
  **Merge into…** and **Delete…** with the same checks as in the catalogue.
- **Images**, **Sets**, **Sessions**, **People** tabs show what carries it.
  - Images, sets and sessions appear as galleries, exactly like their browsers: the same cards and layout, plus selection and bulk tagging.
  - Images and sets include inherited tags. **Own only** switches to the item's own tags. *(Replaced 2027-01-01 for images:)* the
    **Images** tab shows the images' own tags first; **show inherited too** adds the set's and session's. Sets as before.
  - **Open as filter** jumps to the browser filtered by this tag.

**To-do** — every item carrying a workflow tag (needs-crop, check-cast, auto-uploaded, …), per tag. **Done** removes the tag from that item. The tab shows the number of open to-dos.

### Saved views and Smart Collections (ADR-0033)

**Saved views** — the bookmark row above the toolbar on /people, /sets and /sessions:
- It saves the whole current filter (tags, conditions, sort and every other filter) under a name.
- Saved views are now kept in the database, so they are the same on every device. Views this browser kept earlier move there by themselves the first time you open the page.

**Smart Collections** are saved image filters kept up to date automatically, across the whole library.
- **Create one** with **Save as smart collection** next to the tag filter of a set's, a session's or the favorites gallery (it starts with that filter), or **New Smart Collection** on /collections. The gallery button is always there; it stays dimmed until a tag filter is applied (pick a tag under **Tags**, or type a query and press Enter).
- **On /collections** they show as ⚡ cards with their live image count and query.
- **The smart collection's page** shows every matching image, newest first (the newest 1000 when there are more). The viewer works as everywhere else, and an image you untag leaves the grid when you close the viewer.
- **Change the query** with the Tags button, the chips or the query box. The page previews the result; **Save query** keeps it, **Revert** drops it.
- **Freeze** copies today's matches into an ordinary static collection, which then never changes by itself. The smart collection stays live.
- **Delete** removes only the saved query; no image is touched.

### Tagging many at once (ADR-0033)

Select images in a set or session gallery, or people, sets or sessions in their browsers. The
selection bar then offers:

- **Tags** (<kbd>T</kbd>) — the tag palette for the whole selection. Each tag shows whether the
  selection has it:
  - **✓** all of the selected items carry it; choosing it **removes** it from all.
  - **–** some carry it (with a count such as *3/12*); choosing it **adds** it to the rest.
  - **blank** none carry it; choosing it **adds** it to all.
- **Quick-tag slots** <kbd>1</kbd>–<kbd>9</kbd> — nine tags on the number keys, Lightroom-style.
  A key toggles its tag: on the current image in the viewer, or on the whole selection here
  (removes it when everything already has it, adds it otherwise).
  - In the viewer's info panel the slots sit in their own framed box, **Quick tags · keys 1–9**,
    below the image's real tags — they are shortcuts, not tags of the image. A slot whose tag the
    image carries is filled in the tag's colour with ✓; the others are dimmed.
  - **Set them up** with the pencil in the **Slots** popover (or under Tags in the viewer's info panel).
    Click a slot to choose its tag; ✕ empties it.
  - **Slot sets:** keep several named sets, e.g. *Poses* or *Review*, and switch between them
    with the drop-down. Adding a set makes it the active one.
  - A slot whose tag cannot go on the item (a person trait on an image) is greyed out.
  - On /people with people selected, the number keys work the slots instead of the card-framing chips.
- **Armed tag** (painter) — <kbd>Shift</kbd>+<kbd>T</kbd> picks a tag to hold ready.
  - <kbd>P</kbd> puts it on the current image or the selection; <kbd>Shift</kbd>+<kbd>P</kbd> takes it off.
  - The armed tag shows in the selection bar and the info panel; ✕ disarms it.
  - It is remembered in this browser.

### Collections List

A card grid showing all collections with:
- Thumbnail (first media item or placeholder)
- Type badge: **Global** (emerald) or **Person** (sky) with person name
- Item count

### Create Collection

Click **"New Collection"** to open the creation dialog:

| Field | Required | Notes |
|-------|----------|-------|
| Name | Yes | e.g. "Portfolio Candidates" |
| Description | No | |
| Layout | Yes | **Grid** (default justified gallery) or **Comparison** — groups of photos shown side by side (before/after, over time, across people). Pick *Comparison* for comparisons; for matched framing on both sides, add **Aligned images** (see the Atlas). Change the layout anytime via the collection's Edit dialog. |

Collections created from this page are global (no person scope). Person-scoped collections are created from the lightbox info panel on a person's reference session.

### Collection Detail

- **`GRID` collections** hold single photos in a justified grid (lightbox, drag-to-add, Browse & Add).
- **`SIDE_BY_SIDE` (Comparison) collections** hold **Comparisons** — each a group of 2…N photos that belong together. Each comparison shows in the grid **as you composed it** (its photos side by side, in the shape and crop you set), in rows like a photo collection. Click **New comparison** and pick 2+ photos (selection order = before→after) to make one — it opens ready to compose.
- **Edit** — modify name, description, and layout. **Delete** — removes the collection (photos themselves are untouched).

#### The Comparison viewer (click a comparison)

A comparison opens like a single photo does in a photo collection:

- **← / →** (or the side arrows, or a swipe) — previous / next comparison, in the grid's order. **Esc** — zooms out first, then closes. The browser's **Back** closes it too, and the address links straight to it.
- **Click to zoom**, drag to pan, click again to zoom out. Two zoom modes, switched with **Z** (remembered):
  - **Synced zoom** (default) — every photo zooms to the same spot and pans together: compare a detail directly.
  - **Whole zoom** — the composition zooms as one image.
- **S** — for exactly two photos, a draggable before/after **slider** instead of side by side.
- **Edit (E)** — compose mode, in place:
  - **Title** — names the comparison (shown on its tile).
  - **Fill vs Fit** — *Fill* (default) crops each photo to its cell. **Frame** a photo by **dragging** it inside its cell (it moves only where it is cropped and stops at the edge), or **click** a spot to centre it. The dot marks the saved point. *Fit* letterboxes the whole photo. **Focal** hides the dots and switches framing off.
  - **Aspect-driver (⚓)** — which photo's shape every cell takes.
  - **◀ ▶** reorder (before ↔ after), **🗑** remove a photo (min 2), **Add photos**, **Delete** the comparison.
  - **Done** (or Esc) returns to viewing.

### Adding photos

- **GRID collections** — from any lightbox's **info panel → Collections** (a person's Recent Photos, Photos/Details tab, a set/session), the collection's **Browse & Add** (multi-select), or **drag** a thumbnail onto the open collection.
- **Comparison collections** — a photo belongs to a *comparison*, not the collection directly, so you build comparisons:
  - **Compare tray** — in any lightbox, **Compare tray** (the ◫ button, or <kbd>X</kbd>) gathers photos into a tray (a bar at the bottom, kept as you browse). When you have 2+, **Make comparison** → pick a comparison collection (or make one) → it creates the comparison, or appends the tray to an existing one.
  - Inside a collection, **New comparison**; inside a comparison, **Add photos**.

---

## 6. Projects

**Routes:** `/projects`, `/projects/[id]`

### Projects List

**Search:** Filter by project name.

**Filters:**
- **Status** — Active, Paused, Completed

Project cards show: name, status badge, and description snippet.

### Create Project

Click **"Add Project"** to open the creation form:

| Field | Required | Notes |
|-------|----------|-------|
| Name | Yes | |
| Status | Yes | Active, Paused, or Completed |
| Description | No | |
| Labels | No | Multiple label selection |
| Tags | No | Pick from the tag catalog (Project / Any groups) |

### Project Detail

- Header with icon, name, status badge, description
- **Stats:** Session count, total participant count across sessions
- **Labels** — linked labels with navigation
- **Tags** — coloured chips with **+ Tag** to add (palette) and ✕ to remove
- **Sessions list** — each session shows name (linked), date, participant count, and participants with role badges. Click participant names to navigate to person detail.
- **Edit & Delete** buttons

---

## 7. Labels

**Routes:** `/labels`, `/labels/[id]`

Labels represent organizations or production companies.

### Labels List

**Search:** Filter by label name.

The list shows each one as a **tile**: its mark, the covers of its three newest sets, and its numbers (sets, videos, years; a label also its channels, an artist the channels they worked for), with ★ and — for a channel — its tier letter and label. **Sort**: Most sets (default) · Rating · Newest · A–Z. **Your rating**: Any ★ · 3+ · 4+ · 5. The **list** button (beside the tiles button) switches to a compact one-line-per-entry view. All of it is in the address, so a view can be bookmarked.

### Create Label

Click **"Add Label"** to open the creation form:

| Field | Required | Notes |
|-------|----------|-------|
| Name | Yes | |
| Description | No | |
| Website | No | |

### Label Detail

The same page as a channel's, drawn over **every channel the label owns** (a channel's owning label — not every channel merely linked to it).

- **Hero** — the label's mark, website, **Your rating** (★ 1–5), and **Channels**, **Sets** (photo · video), **Models** and **Active** years over its channels.
- **Tabs** (`?tab=`):
  - **Overview** — **Showcase** of photos from all its channels' sets (Random / Best / Shuffle / Slideshow, as on a channel), **Known for** (its best sets, with the channel of each), **Faces of the label**, **About** (the label's description, edited in place), **Notes**, **Tags**.
  - **Channels** — its channels as tiles: the channel's mark, tier, ★, sets (and videos), staged sets, years, *closed*. Most sets first. **Add Channel** creates one owned by this label. Editing and deleting a channel happens on the channel's page.
  - **Sets** — the wall of all its channels' sets (Library / All, as on a channel), each tile with its channel's mark.
  - **Models** — everyone seen on its channels.
  - **Projects** — only when projects are linked to the label.
- **Edit look**, **Edit**, **Delete** buttons

### Logos and generated marks

Every channel, label and artist has a **mark**, used wherever it appears: list cards, the detail page header, the set and session hero (next to the channel and label), the person's Career rows and tiles and **Known for** posters (the channel name there opens the channel), the Staging Sets list and the channel headers of the Archive (with a link to the channel that owns the folder).

- **Generated from the name.** Without a logo, the mark is the name set in one of eight display fonts (Serif, Fat serif, Condensed, Grotesk, Geometric, Rounded, Script, Elegant) and one of 16 colours — both picked from the name, so the same name always looks the same. The small square version shows the channel's Short Name (up to 5 letters, e.g. `MET`), else the name's initials. A **label's** small mark is **round with a solid frame** in its colour, a channel's a flat square — so a label and its channel (same letters, same colour, e.g. MetArt's `MA` twice on a set) still tell apart at a glance.
- **Edit look** (button on the channel, label and artist page): pick another font or colour with a live preview; the one marked *(from the name)* is the generated pick, and **From the name** goes back to it. **Save look** keeps your choice.
- **Upload logo** (an artist: **Upload portrait**) — PNG, JPG or WebP, at most 512 px, transparency kept. A damaged file is refused with the reason. A logo wins over the generated mark everywhere; **Remove** goes back to it. Logos are only ever uploaded by you — nothing is fetched from the web.

---

## 8. Channels

**Routes:** `/channels`, `/channels/[id]`, `/channels/check`

Channels are distribution outlets belonging to labels (e.g. a label's website, social media, etc.).

**Import aliases are the link.** An import file names a channel by name only (`TEAM SKEET`); that name links to a channel only when it is one of the channel's **import aliases** — set by hand and deliberately. One name belongs to one channel (a name already used by another channel is refused). Adding an import alias connects the open staged sets waiting under that name; removing it disconnects them again.

### Channels List

**Search:** Filter by channel name.

**Filters:**
- **Label** — filter channels by parent label
- **Tier** — All tiers · A · B · C · D · E

The list shows each one as a **tile**: its mark, the covers of its three newest sets, and its numbers (sets, videos, years; a label also its channels, an artist the channels they worked for), with ★ and — for a channel — its tier letter and label. **Sort**: Most sets (default) · Rating · Newest · A–Z. **Your rating**: Any ★ · 3+ · 4+ · 5. The **list** button (beside the tiles button) switches to a compact one-line-per-entry view. All of it is in the address, so a view can be bookmarked.

### Create Channel

| Field | Required | Notes |
|-------|----------|-------|
| Name | Yes | |
| Label | Yes | Parent label |
| Notes | No | |

### Channel check

**Route:** `/channels/check` — the **Channel check** button on `/channels` (with a count of open items).

Everything that does not hold to "linked only through an import alias", one item at a time:

The check sees only the archive roots the scan walks. A channel's *Archive folder* is just a name (`SB-ShowyBeauty`) — the app never creates, moves or looks for the folder itself — so keeping the folders of channels without sets outside the scanned roots (e.g. `I:\Unused`) changes nothing: when you move one into an archive root and fill it, the next scan picks it up; if its folder name and the channel's *Archive folder* differ, it shows up here.

- **Archive folders no channel claims** — channel folders in your archive (`SB-ShowyBeauty`) that no channel has as its *Archive folder*. Each lists the channels with the same Shortname (`SB`) or the same name (`ShowyBeauty`) as hints, showing their current archive folder: **Set as its archive folder** (or **Replace its archive folder**). **Create channel…** opens the channel form with Name, Short Name and Archive Folder filled in from the folder name; you pick the Label (or a new one, see below).
- **Linked by name only** — channel names whose staged sets got a channel because the names were alike, with no import alias behind it (`METART → MetArt`). **Add as import alias** anchors it; **Not this one** disconnects the open staged sets under that name (promoted sets keep their channel) — they then wait under the next section.
- **Sets and staged sets without a channel** — the rule (no archived set, no open staged set, no set without a channel) with a tick or a warning. Archived sets without a channel are listed with their folder. Each channel name of staged sets without a channel can be **linked to an existing channel** (adds the import alias, connects them) or used to **Create channel…** with that name as the import alias. A name the catalogue also writes is listed under *Catalogue channels* instead (a note says how many), so it is decided once.
- **Catalogue channels** — every channel name the person catalogue writes (in its sets and its aliases) that no channel holds as an import alias. Each row shows what linking it connects: orphan **archive folders** the catalogue matched on a set of this channel (and the channel folders they live in), **waiting staged sets**, **Contacts** with an alias on it, **catalogue sets**, and the years they span; other spellings of the same name (`NETWORK`, `Network`) are one row, because one import alias links them all. **Waiting first** (default) puts names with archive folders or staged sets on top; **A–Z** puts related names together (`ATK Galleria`, `ATK Petites` …) — they are never grouped for you. Hints offer the channel that owns the matched archive folders, or one with the same name or Shortname: **Link to …**. Otherwise **Link to an existing channel…** or **Create channel…** (the name becomes its import alias). Linking adds the import alias: the staged sets connect at once and the Contacts' aliases and catalogue sets show the channel from then on; removing the alias on the channel disconnects them again. The first 50 show; search or **Show all**.

**The archive folder follows the norm.** In the channel form, *Archive Folder* fills itself in as you type Short Name and Name: `SHORT-Channelname`, with the name's spaces and dashes dropped (`ARTL` + `Art-Lingerie` → `ARTL-ArtLingerie`, `TLE` + `The Life Erotic` → `TLE-TheLifeErotic`), shown in amber while it is the suggestion. Type your own to override; clear the field to follow the norm again. *Create New* in an import shows the folder it will set, and a channel created anywhere with a Short Name and no archive folder gets the same.

**A new label with the channel.** In every channel form (Add Channel on `/channels`, a Label page, *Create channel…* on the Channel check, and *Create New* for a channel in an import) the Label list starts with **+ New label with the channel's name**: the label is created with exactly the channel's name, together with the channel, and owns it. If a label of that name already exists, the form says so and offers **select it** instead — no second label of the same name is made.

### Channel Detail

The page shows the channel's work first; how it is wired sits on its own tab.

- **Hero** — the channel's mark (see *Logos and generated marks* under Labels; **Edit look** changes it), Short Name, tier (production quality), its label with the label's mark, *Closed* when it no longer publishes, and its website. On the right: **Your rating** (★ 1–5, how much *you* like it — tier stays separate; click the current star again to clear), **Sets** (photo · video), **Models** *in your library* (people leading at least one of your sets of it — the same number as the Models tab and its **In your library** filter) and **Active** (years of its sets, promoted and staged).
- **Tabs** (the open tab is in the address, `?tab=`, so it can be bookmarked):
  - **Overview** — the channel's work first, as on a person's page:
    - **Showcase** — a mosaic of photos from the channel's sets: **Random** (the default, a new deal on every visit; **Shuffle** deals again) or **Best** (what you marked — iconic, then ★, then outtake — filled up at random, changing daily). Random takes two photos per set in turn, so a big set does not crowd out a small one. Damaged images never show. **All N** opens the lightbox, **Slideshow** plays them full screen.
    - **Known for** — its sets as posters, your highest-rated first, then the newest.
    - **Faces of the channel** — the models who lead its sets most, with how many; click one to open them.
    - **About** (a few lines of markdown: its style, what it is known for) and **Notes** (your own), each edited in place with the pencil (Ctrl+Enter saves, Esc cancels); **Tags** — channels take content and general tags (*outdoor*, *golden-hour* …), and workflow tags put the channel on the To-do inbox.
  - **Sets** — the channel's sets as a **wall of covers**, by year. **Library** (default) shows your sets; **All** adds its open (and skipped) staged sets — with their pipeline status, a click opens them in Staging Sets — and the sets **only the catalogue knows** (dashed, dimmer, no page yet), so the gaps show. Each set appears once, however many sources know it (one entry per CoverId); a catalogue set staged under another channel is left out. The line on top says how many you have of all known (*You have 412 of 1,240 known sets (33 %) · 120 staged · 708 only in the catalogue*). Filter by **type** (photo / video), sort **Newest / Oldest / Rating**. The first 240 show; **Show more** adds the next ones.
  - **Models** — everyone seen on the channel, from its sets you have, staged and in the catalogue: developed **Persons** first, then **Contacts** (dashed frame, *Contact* label, nationality · birth year), then people not in the app yet — each as a **tile** with their portrait, the covers of their three newest sets on this channel (sets you have and staged ones; catalogue-only sets have no cover) and *N of M sets in your library*, most-seen first. **In your library** (the number on the tab and in the hero) / **Persons** / **Not developed** narrow the list. A Person opens their page, a Contact its Contact page. *Faces of the channel* on the Overview links here (*All models*).
  - **Manage** — **Closed** (switch), Archive Folder, Import Aliases and In pipeline (below).
- **In pipeline** — staged sets from this channel that are not promoted yet (Pending, In review, Approved). Shows a count per status, a link to the photo sets and to the videos in **Staging Sets** already filtered to this channel, and the 50 most recent staged sets. Click a row to open that set in Staging Sets. A channel can show 0 sets and still have work here: sets only count once promoted.
- **Edit & Delete** buttons

---

## 9. Artists & Networks

### Artists

**Routes:** `/artists`, `/artists/[id]`

Artists are the people behind the camera — photographers, directors. A set's behind-camera credit links to one.

**The list** (`/artists`) shows tiles like the channel list — portrait or monogram, three newest covers, sets, channels, years — and search finds aliases too.

**The artist page** has the channel page's shape:

- **Hero** — their portrait (upload one with **Edit look → Upload portrait**) or a round monogram, the name in its brand font, what they are credited as (*Photographer*, *Director* …), nationality, website, *also credited as …* (their aliases), **Your rating** (★), and **Sets** (photo · video), **Channels**, **Models**, **Active** over the sets credited to them. **Edit** changes name, nationality and website.
- **Overview** — **Showcase** of photos from their sets (Random / Best, as on a channel), **Known for**, **Models shot most**, **Channels worked for** (wordmark tiles with set counts), **About** (their bio, edited in place), **Notes**, **Tags**.
- **Sets** — the wall of their credited sets by year, each tile with its channel's mark.
- **Names & credits**:
  - **Also credited as** — other names they appear under. Add one and every open credit with exactly that name (and no other artist's) links to them at once — the message says how many.
  - **Credits that may be theirs** — behind-camera credits linked to nobody yet: the **same name** (green) first, then **similar names** (amber, with how similar). **Link** decides one; **Link all N** takes every same-name one. A name two artists share is marked *also another artist's name* and never linked by itself.

**Credits link by themselves.** When a set is promoted (or a staged set is merged into one), its photographer credit links to the artist whose name or alias it carries exactly — if only one artist does. Everything else stays open on the artist's **Names & credits** tab and in the set's credit panel.

### Networks

**Routes:** `/networks`, `/networks/[id]` — **no longer in the sidebar** (2026-11-08). Networks were never used; the data is kept and the pages still open by URL, but nothing new is built on them and the label page no longer lists them.

Networks are groups of labels (e.g. a parent company with multiple studios).

### Networks List

Network cards show: name, description, member label count.

### Create Network

| Field | Required | Notes |
|-------|----------|-------|
| Name | Yes | |
| Description | No | |
| Website | No | |

### Network Detail

- Header with name, description, website
- **Stats bar:** Total labels, channels, sets across all member labels
- **Member Labels** — grid of labels in this network, each showing channel count and set count. Click to navigate to label detail.
- **Edit & Delete** buttons

---

## 10. Media Management

### Upload

Media upload is available in three contexts:

| Context | Location | Media Ownership |
|---------|----------|-----------------|
| Reference session | Session detail page | MediaItem.sessionId = reference session |
| Production session | Session detail page | MediaItem.sessionId = production session |
| Set gallery | Set detail page | MediaItem.sessionId = set's primary session |

**Supported formats:** JPEG, PNG, WebP, GIF (max 50MB per file; larger than 4000 px is scaled down in the browser before upload, up to 4 concurrent uploads)

**Upload flow:**
1. Drag files onto the upload zone or click to browse
2. Files are validated (type and size)
3. Duplicate detection runs (SHA-256 exact match + dHash perceptual match)
4. If duplicate found, a dialog offers: Accept (upload anyway), Replace (swap file on existing item), or Cancel
5. Image variants are generated automatically (thumbnails at 128/256/512/768px, gallery at 512/1024/1600px)
6. Upload progress shown per file

### Browse & Add (Sets Only)

On set detail pages, the **"Browse & Add"** button opens a sheet to search existing media across all sessions:

1. Click "Browse & Add" next to the upload zone
2. Search by filename, filter by person or session
3. Items already in the set are excluded
4. Multi-select thumbnails (click to toggle)
5. Click "Add to Set" — creates SetMediaItem links without changing the media's session ownership
6. Source sessions are auto-linked via SetSession

### Lightbox

The lightbox opens when clicking any media thumbnail in a gallery. It provides full-screen viewing with navigation and editing.

**The toolbar (2026-10-17)** is the one bar above the photo — nothing is laid over the image — in three zones:

```
│ 1 / 42  file name │  🔖 ▸ ♥ ▸ ♛  ┊  📁  🏷│P ▾  🖼  ◫  │  ⌖ ▤ ▯ ┊ ? ┊ ⋯ ┊ ✕ │
  where you are       the work on this photo            how you look at it · more · close
```

- **Left:** position and file name — and, in Favorites, collections, smart collections and tag
  pages, a **↶ set chip** naming the set the photo comes from (see below).
- **Centre — the work on this photo:** the **mark ladder** Outtake ▸ Favorite ▸ Iconic (lowest
  on the left, so climbing fills it from the left — see *Photo marks*), then **organize**:
  add to a collection (<kbd>B</kbd>), tag (<kbd>T</kbd>) with the **painter segment** beside it,
  assign to a detail category (<kbd>D</kbd>, which warns when the photo is already in that
  category; see *"Already in this category"*) and the compare tray (<kbd>X</kbd>).
  <kbd>#</kbd> sets the current photo as the cover (no button — the key and the info panel).
  The painter segment shows **P** and the armed tag (dimmed when nothing is armed); click it for the
  painter and the quick-tag slots 1–9.
- **Right:** the view toggles — focal point (<kbd>F</kbd>), filmstrip (<kbd>S</kbd>), info panel
  (<kbd>I</kbd>) — then **?**, **⋯** and, alone at the edge, **✕**.
- **⋯ More:** Copy to reference session (<kbd>C</kbd>), Edit / annotate and — last, in red, behind a
  divider — **Delete…** (<kbd>Del</kbd>). Nothing destructive sits next to Close.
- **Hover a button** for its name and key. **Press <kbd>?</kbd>** (or click ?) for every key at once.
- **Buttons never move.** One that doesn't apply in a gallery (say the focal point in Favorites)
  stays in its place, dimmed, and its tooltip says why — so ★ is in the same spot everywhere.
- **Zoomed in**, the ‹ › arrows fade away and the bar dims; it comes back when you point at it.
- **On a phone** the bar keeps the position, the mark ladder, ⋯ and ✕; organize and view move into ⋯.

**Back to where a photo comes from (2026-10-18).** A gallery gathered from everywhere —
Favorites, a collection, a smart collection, a tag's page — doesn't tell you whose photo you are
looking at. There the bar's left zone shows a **↶ chip with the set's name**; click it or press
<kbd>O</kbd> and the set opens with the viewer **on the same photo**. Close the viewer and the
photo is in view (and focused) in the set's grid, and the address no longer carries `?photo=`.
- **In several sets?** The chip names the earliest and shows **+N**; the info panel's **Origin**
  section (first in the panel) lists every set, each opening on the photo.
- **The people:** the chip's tooltip and the Origin section name who is **in this photo**
  (`Name (ICG-ID)`, linked to the person) — the session's on-camera cast minus anyone marked as not
  shown on this image. The section also links the session.
- **No set?** A reference photo leads to the person it belongs to; a reference **copy** of a
  production photo leads back to its source's set. Anything else leads to its session.
- Links of the form `/sets/<id>?photo=<image id>` can be shared or bookmarked the same way.

**Navigation:**
- Left/right arrow buttons or keyboard arrows
- Filmstrip toggle (thumbnail strip at bottom) — <kbd>S</kbd>
- Escape to close
- **Delete** — <kbd>Del</kbd> (or <kbd>Backspace</kbd>), or ⋯ → Delete…, wherever the viewer can delete (set and session
  galleries, a person's Details / Appearance photos). It always asks first: the confirmation opens with
  **Delete permanently** selected, so <kbd>Enter</kbd> deletes and <kbd>Esc</kbd> cancels — only the
  confirmation, the viewer stays open. After deleting, the viewer moves on to the next photo.

**Standard features (all contexts):**
- Focal point editor — crosshair overlay for marking smart-crop center point. Click anywhere on the image to set.
- Cover selection (sets only) — custom "C" icon to designate the set's primary display image
- Find Similar — opens `/media/similar` in a new tab to search for perceptually similar images
- Info panel toggle

**Info panel — standard sections:**
- **Tags** — own and inherited tags; <kbd>T</kbd> or **+ Tag** opens the tag palette (see *Tagging images in the viewer*)
- **Caption & notes** — click to edit

**Info panel — reference context (person reference sessions only):**

These additional sections appear when viewing media in a reference session:

- **Usage toggles** — PROFILE, PORTFOLIO, DETAIL
  - PROFILE: person's display picture
  - PORTFOLIO: general portfolio image
  - DETAIL: linked to a body feature or a Profile/locus category
- **Profile framings** are set in the **Profile Manager** (reference session), not here — see *Profile framings (Profile Manager)*.
- **Entity linking** (when usage is DETAIL) — link to a specific Body Mark or Body Modification
- **Collections** — add/remove the image from any collection
- **Category assignment** — assign to a media category (used in person Detail tab)

Active elements in the info panel use **amber-500** color accents.

### People shown per image (set & production galleries)

A set or production session can involve several people, but a given photo may show only
some of them. The **People shown** info-panel section (visible in set and production-session
galleries with 2+ cast) lets you record this **per image**:

- Every cast member is a chip, **selected (shown) by default** — Pulseboard already knows the
  cast from the credits, so you only **deselect the people who are *not* in that photo**.
- The default cast for an image is **its own session's on-camera contributors** (behind-camera
  crew are excluded), which matters for sets built from multiple sessions.
- Nothing is stored until you deselect someone (only the exclusions are saved), so adding a
  contributor to the credits later automatically shows them in every image by default.
- **Someone only appearing** (role *Appearance*) is the other way round: they are listed under
  **Appearing**, **not shown by default** — click their chip on the images that do show them.
  "Only X" and "Deselect all" also unmark them. Bulk **Focus** or **bg** marks them on the selected images.
- **In the shot, not the focus — `bg`.** Every chip has a small **bg** segment. Someone at the edge or in the
  background of a photo stays *shown* (filters, `person:` and "photos of X" still find it), but the photo is left
  out of **their showcase**. Click **bg** again to make them the focus. On someone not shown, **bg** shows them in
  the shot. The look: **the focus** = filled green, **in the shot** = green outline with **bg** lit, **not
  shown** = struck through. Someone *appearing* can be made the focus of a single photo the same way (bg on, then
  bg off) — that photo then joins their showcase.
- **N** in the viewer toggles **bg** for the person the filter is set to, or for the only Model of the image; with
  several people it opens the info panel so you pick the chip.

**Where you see it:**
- **Thumbnail badge** — a small `shown/total` people badge appears **only on images that
  aren't showing the full cast** (a subset), and a **bg** hint where a Model is only in the shot.
  Other images stay clean.
- **Filter (set & session galleries)** — two rows above the grid:
  - **Groups** lists every combination of people that actually occurs, with its count —
    e.g. `Anna alone 42 · Bea alone 30 · Anna + Bea 18 · Nobody 3`. One click shows exactly
    that combination ("Anna and nobody else"); click it again to clear.
  - **Shows** has one chip per person that cycles **off → ✓ must be shown → ◎ must be the focus
    (not only in the shot) → ✗ must not be shown**. Chips combine with AND: ✓Anna alone means "Anna, whoever else"; ✓Anna ✓Bea means
    both; ✓Anna ✗Bea means Anna without Bea. The number on a chip counts the images in the
    current view that show that person.
- **Bulk** — select several images, then **People shown** in the action bar: per person **◎ Focus**,
  **bg** (in the shot, not the focus) or **Hide** across all of them at once (e.g. "these 20 frames show
  only Person A", "Bea is only in the background of these"). Images the
  change moves out of the current filter also leave the selection.

**Selecting many images (set & session galleries):**

| Gesture | Effect |
|---|---|
| Checkbox on a tile | Select / deselect that image; it becomes the **anchor** |
| **Shift**+click (checkbox or image) | Extend from the anchor to here, in the order shown. The range takes the anchor's state — if your last click *deselected*, the Shift range deselects |
| Click an image while something is selected | Selects/deselects it instead of opening it. Open with a **double-click** or the ⤢ button on hover |
| Checkbox on a group header (session / clip on a set; set / *Session only* under **Group by Set** on a session) | Select the whole group, or clear it when it is fully selected |
| **Ctrl/Cmd+A** or **Select all** | Every image currently visible — respects the people filter |
| **Invert** | Swap selected and unselected among the visible images |
| **Esc** or **Clear** | Clear the selection |
| **Space** on a focused tile | Toggle it (Shift+Space extends) |

Changing the people filter drops hidden images from the selection, so Delete or a bulk
action never reaches an image you can't see.

Typical run: click **Anna + Bea** → **Ctrl+A** → **People shown ▸ hide Bea** — the images
move to *Anna alone* in front of you.

Note: v1 is deselect-only. If someone appears who isn't credited, add them to the session's
credits first.

### Find Similar Images

**Route:** `/media/similar?id=[mediaItemId]`

1. Open any lightbox and click **"Find Similar"**
2. The page shows the source image and a grid of perceptually similar matches
3. Adjust the **threshold slider** to control sensitivity (default: 10, lower = stricter)
4. Results sorted by similarity score
5. Click any match to view it in its original context

---

## 11. Data Import

**Routes:** `/import`, `/import/[id]`

The import pipeline enables semi-automatic data ingestion from structured text files (one file per person). Data is parsed, staged for review, matched against existing DB records, and imported entity-by-entity with dependency tracking.

### Uploading a File

1. Navigate to **Import** in the sidebar
2. Drag and drop a `.txt` file onto the upload zone (or click to browse)
3. The file is parsed server-side and a new **Import Batch** is created
4. You're redirected to the **Import Workspace** for review

**Filename format:** `YYYY-MM-DD_Name_(ICG-ID).txt` — the date is used as the extraction date for versioning.

**If part of the file could not be read:** the upload still imports everything it *could*
read — a section the app fails on says nothing about the rest — but it will not call the
result complete. The summary is headed **"Imported, but not all of the file was read"** and
names each section with its count, e.g. *454 set blocks in the file, none parsed*. The same
note stays on the batch page for as long as the batch exists, so it is still there when the
numbers look wrong a week later. Treat it as a bug report: the file is fine, the app is not
reading it. Re-uploading the file after a fix picks up everything that was missed.

**If the ICG-ID in the file is not an ICG-ID:** the same amber panel says so and shows the
value it read. This one is worth acting on immediately. The ICG-ID is the key every staged
set is filed under and the person lookup is an exact match on it, so a malformed value does
not make the import *worse* — it makes it **detached**: the sets stage normally, but none of
them resolve to the person, they will not appear on her Career tab, and her cover basket will
match nothing at all because it has no candidates to match against. Fix it with **Change
ICG-ID** on the person, which rewrites the batch and every staged set with it, then press
**Re-match** in the cover basket.

### Import List & Batch Status

The Import page is a **triage inbox**, grouped by person and split into two sections:

- **Needs review** — people whose latest import still has actionable work (shown in full).
- **Done** — completed imports, sorted by name (or "Recently imported"), with infinite-scroll
  pagination + a "Load more" button.

Use the **search** box to filter by name or ICG-ID. Re-imports of the same person (matched by
ICG-ID) **collapse into one row** carrying a `vN` badge; expand it to see the earlier imports
in the chain, each linking to its own workspace.

Each row carries an honest **state pill**:

| State | Meaning |
|-------|---------|
| **Needs review** | One or more *reviewable* items still need your attention (`N to review`) |
| **Done** | All reviewable items are imported, skipped, or matched no-ops |
| **Blocked** | Reviewable items are blocked on missing dependencies |
| **Failed** | The batch itself failed |

Completeness is measured over **reviewable items only** — the person record and its
dependent details (aliases, digital identities, channels, labels). Sets, co-models, and
credits are **auto-processed at upload time** (sets → staging sets, co-models → contacts)
and are shown as informational chips (`N sets staged`, `N co-models`); they never gate the
"Done" state. This is why a batch with hundreds of staged sets can still read **Done**.

### Import Workspace

The workspace has a split-panel layout:

- **Header** — Subject name, ICG-ID, item count, extraction date, status summary (New/Blocked/Matched/Imported counts)
- **Entity tabs** — Person, Aliases, Identities, Channels, Sets, Co-Models
- **Left panel** — Scrollable item list with status badges, match details, and blocking reasons
- **Right panel** — Detail view for the selected item with all parsed fields

### Entity Statuses

| Status | Meaning |
|--------|---------|
| **New** | Not in DB, ready to import |
| **Matched** | Exact match found in DB (confidence 100%) |
| **Probable** | Fuzzy match found, needs confirmation |
| **Blocked** | Dependencies not yet imported (e.g., set waiting for channel + person) |
| **Imported** | Successfully imported to DB |
| **Skipped** | User chose to skip |
| **Failed** | Import attempted but failed |

### Matching

Matching runs automatically on every page load (dynamic sync). If you create an entity in the regular app, refreshing the import page will detect it.

- **Person/Co-Model**: **Exact ICG-ID only** — a different ICG-ID means a different person. There is no name fallback; the trigram tier was removed after it silently merged different people whose names looked alike. When nothing matches, an unmatched person is shown in **amber** with a *possible match* note if someone with a self-assigned ICG-ID shares the name — that's a pointer, not a match. Fix it by correcting that person's ICG-ID (Edit → Change ICG-ID) and refreshing, not by importing over them.
- **Channel**: **only an import alias links** — the name in the file must be one of the channel's import aliases. A channel with the same name is a **suggestion** (Probable): what depends on it (aliases, sets) waits, staged sets take no channel, and **Import all** leaves it alone — confirm it on its own (Import, or Link) and the name is recorded as an import alias, which links every later file and connects the staged sets waiting under that name. There is no fuzzy matching.
- **Set**: Exact external ID, then title + channel + date (within 30 days), then title-only (>0.8)
- **Label**: Exact normalized name only

Use the **Refresh** button to manually re-run matching.

### Dependency Order

Items must be imported in dependency order:

1. **Labels** (auto-derived from channel names)
2. **Channels** (depend on labels)
3. **Person** (the subject)
4. **Co-Models** (other people referenced in sets)
5. **Aliases** (depend on person)
6. **Digital Identities** (depend on person)
7. **Sets** (depend on channel + person + co-models)
8. **Credits** (depend on sets)

Blocked items show which dependencies are missing (e.g., "Waiting for: CHANNEL:FEMJOY, PERSON:CX-82HO").

### Importing

- Click an item, then click **Import** to import it individually
- Click **Import All** to import all ready items (New + Matched) in dependency order
- Click **Skip** to mark an item as skipped
- Sets with the same title + date across different channels are flagged as **Possible duplicates**

### Versioning

When uploading a newer file for the same person (same ICG-ID), the system links batches via `previousBatchId` for history tracking.

### Per-person Import History

A person's complete import provenance is shown on their detail page, under the
**Research tab** (imports are treated as a research resource). A collapsible **Import
history** card lists the full re-import chain — each import with its `vN` version, state,
extraction date, and an at-a-glance summary (imported / to review · sets staged ·
co-models), linking back to that import's workspace. Below the chain, a **Re-import
decisions** panel records relation deltas you **declined** and aliases / digital identities
you manually **removed** (ADR-0009 decision memory). The card is hidden for persons that
were never imported.

---

## 12. Staging Sets

**Route:** `/staging-sets`

The Staging Sets workspace is the pre-production review queue. Sets are collected here from the import pipeline (or created from orphan archive folders) and reviewed before promotion to the active Sets database.

The cast statuses and the matches to existing Sets are kept current as you work (2026-12-28): a promote, changing a Set's title, date, channel or external ID, deleting or merging a Set, and adding or deleting a person re-check just the staged sets concerned, within seconds. A confirmed match is never changed by that. Once a week in the night (between 02:00 and 05:00) every open staged set is re-checked as a safety net; the **Refresh** button (↻) starts the same run at any time — it works in the background, shows *Refresh running since …* and reloads the list when it is done; the list and every action stay usable meanwhile. (Until 2026-12-28 the first visit of the day ran this full check and held up clicks such as linking a folder until it was done.)

### Staging Set List

Each row shows:
- **Cover thumbnail** (with hover preview)
- **Date · Channel** metadata line
- **Title**
- **Artist · Image count** detail line
- **Participant avatars** (up to 3, with overflow count)
- **Status badge** (Pending / Reviewing / Approved / Promoted / Inactive / Skipped)
- **Priority dot** (colour-coded 1–4)
- **Match badge** — "Exact" or confidence percentage if a production Set match was found
- **Archive section** — inline strip below the row (see below)
- **⚑ flag and ★** *(2026-12-30)* — the flag puts the set on the [Shopping List](#shopping-list); on a flagged set a
  small ★ below it marks it "must buy".

**Channel filter (2026-12-30).** The **Channel ▾** chip in the filter bar opens a list of every channel with staged
sets (its mark and how many) — type to find one by name or short name, tick as many as you like. Each picked channel
stands as a chip with **×**. Picked channels show whatever their tier (the A–E chips would otherwise hide a D / E
channel you chose). A channel page's *n photo sets* link still opens the list narrowed to that channel.

### Jumping to one staged set

Your filters in the staging list are sticky: they are still there the next time you
open it. A link that jumps to **one** staged set works with that:

- **From a person's Career tab** (a staged set's tile or row): the list shows **that
  person's** pending, reviewing and approved sets, in all channel tiers. The set you
  clicked is scrolled into view and framed, and its panel is open. This view is
  **temporary**: an amber chip *From <person>'s career · Back to my filters* takes you
  back to the filters you had, and the next time you open Staging Sets normally they
  are there too. If you change a filter while in the jump view, that change becomes your
  filters as usual.
- **From anywhere else** (archive rows, the media queue, a duplicate's "Open"): the set
  opens in the panel over your own filters. If it is in the list, the list loads down to
  it, scrolls to it and frames it. A video set opens on the Video tab.

### Archive Section (per row)

Each staging set row shows its archive status as a compact strip below the main row:

| State | Indicator | Content |
|-------|-----------|---------|
| **Confirmed link** | Green dot (right badge) + green strip | Folder name · file count |
| **HIGH suggestion** | Amber dot + amber strip | `✓ date+code` label · folder name · file count · **Confirm** / **✗** buttons |
| **MEDIUM suggestion** | Dimmer amber dot + muted strip | `~ title match` label · folder name · **Confirm** / **✗** buttons |
| **No match** | Grey `○` in strip | Expected relative path · **Link folder** button |
| **Free folder that day** | Blue strip | The folders of that day and channel nobody has confirmed — one may be this set's · **Link folder** |
| **Folder taken** | Amber ⚠ strip | Every folder of that day is confirmed elsewhere; the one named fits this set (her name in the folder name, or the title) and `→` names the set it is linked to — a likely misclick · **Re-assign** |
| **No free folder** | Amber ⚠ strip | Every folder of that day is linked to other sets and none fits this one — her folder is probably not in the archive · **Re-assign** |

**Confirm** — links the suggested folder immediately, generating a stable `archiveKey` UUID.  
**✗** — rejects the suggestion (folder remains unlinked, will not be re-suggested unless re-scanned).  
**Link folder** — opens the **Archive Folder Picker** sheet.

A channel that released several sets on one day has several folders that day; one linked to a sibling set says nothing about this one. So *Folder taken* only appears when **every** folder of the day is confirmed elsewhere (2026-10-30 — it used to name the first taken folder alphabetically, the same one on every set of that day).

Suggestions are **person-aware**: the matcher reads the person from the folder name (`…-CODE Person - Title`) and matches it against the set's people — using *any* recorded alias, plus the names from the import — alongside title similarity. A folder that only shares the date and channel but has a different person and title is no longer offered as a HIGH suggestion, which cuts false positives on channels that publish many sets per day. When neither the person nor the title is a good enough match, no suggestion is made and you link the folder manually via the picker.

Channels are compared by their **owning Label**, not their code. If you file several channels of one producer under a single archive branch — NubileFilms sets under `NBL-Nubiles`, for example — a NubileFilms set still finds its `NBL` folder. A folder from a *different* channel of the same Label is only suggested when the release **day** matches **and** the person or the title agrees — a Label publishes several sets a day, so the day alone is not enough across channels. A similar title alone is only enough within the set's own channel.

### The folders around a set's date (archive key)

Title and name drift between the import and the archive; the **day and channel** — the archive key, `2017-10-05-MA` — rarely do. Hover the **date** of a staged set (or click it, or tab to it and press Enter) and a popover lists every archive folder with that key, in the archive's own form `2017-10-05-MA Nancy A - Artica`:

- **Same day** — folders of the set's channel and of the other channels of its Label. What agrees with this set is green (the person, the title); the folders agreeing most come first.
- **Sets on this day** — the other side: every staged set and Set with the same day and channel (this one marked *this set*), with its people as `Name (ICG-ID)` and the folder it holds — *linked* (green), *suggested* (amber) or *no folder*. Two sets that swapped their folders, or a set holding the folder of another, show here at a glance.
- **Near misses** — the same channel ±2 days (`+1 day` in amber) and the day with day and month swapped (`day/month swapped`), where a typing slip usually lands.
- Each folder says whose it is: *free*, *suggested here*, *suggested to "Chilea"* or *linked to "…"* (greyed — a confirmed folder is never taken).
- **Link** confirms that folder for this set at once — also one the matcher suggested elsewhere. When the set already has its folder the list is for reading only.

Use it when the suggestion is wrong but you know the set is in the archive: the right folder is usually in this list, one click away.

### Archive Folder Picker

A search sheet for manually linking an unlinked archive folder:

1. Click **"Link folder"** on any staging set row
2. The search field is pre-seeded with the channel short name and year
3. Type to search unlinked archive folders by name, title, date, or channel. Folders filed under any channel of the same Label are included (a NubileFilms set lists folders under `NBL-Nubiles`)
4. Click a result to confirm the link — the row immediately shows the green confirmed state

Only folders not yet linked to any Set or StagingSet appear in results.

### Filters

- **Status tabs** — Photo Sets / Video Sets (top)
- **Status buttons** — Pending, Reviewing, Approved, Promoted, Inactive, Skipped (with counts)
- **Match buttons** — Exact match, Probable, No match, No date
- **Duplicate button** — shows sets flagged as exact or probable duplicates
- **Channel tier buttons** — A, B, C, D, E
- **Channel chip** — appears when the list is narrowed to one channel (e.g. from a channel's **In pipeline** section, which also selects that channel's tier so Low/Trash channels aren't hidden). Click it to remove the channel filter.
- **Archive filter row** — Has path, Verified, Changed, Missing, In queue, Needs media
- **Search** — free-text on title, channel, artist, person name
- **Date range** — from/to date filter
- **Sort** — Date, Title, Priority, Import Date, Undated First

### Duplicate Warning

When a staging set shares its channel and release date with another set — or is a confirmed re-import from another file — its slide panel shows a duplicate banner:

- **Possible duplicate** (amber) — another staging set has the same channel + release date.
- **Confirmed duplicate** (orange) — the same set was already imported from another file.

The banner lists the **candidate set(s)** that triggered it, so you can verify rather than guess. Each candidate shows a cover thumbnail, title, participant name(s), external ID, photo/video, and status, with an **Open** link to jump straight to that set (it loads in the panel even when its status is filtered out of the current list). Then choose:

- **Resolve (skip)** — marks this entry SKIPPED and cleans up the duplicate group.
- **Dismiss warning** — clears the flag when the sets are genuinely different.

This is unrelated to a split set's photo/video **sibling** (one import that has both a photo gallery and a video): the sibling shares the same external ID and is never flagged as a duplicate.

### Editing participants

In a (non-promoted) staging set's slide panel, the **Participants** block lets you fix the cast before promoting:
- **Remove** — hover a participant and click the **×** (unresolved participants are flagged "unresolved").
- **Add / exchange** — use **"Add participant — search person…"** to find and add a known person. To swap a wrong participant for the right one, remove the wrong one and add the correct person.

After promotion the **Set's cast** is what counts. If you change who is in a promoted set (on the set page or in a person's Career tab), the staging sets promoted into it follow automatically, so the set is listed under the right person in Staging Sets.

### Promoting a Staging Set

1. Select a staging set to open its slide panel
2. Review the comparison diff (if a production Set match exists)
3. Click **"Promote"** — creates or updates a production Set, marks the staging set PROMOTED
4. The `archiveKey` from the staging set is copied to the promoted Set and linked ArchiveFolder

**The cover comes along.** If the staged set has one and the Set has none, the
cover is copied into the Set's session as an ordinary image — so it sits with the
set's other pictures and can be replaced, favourited or deleted like any of them.

What happens when you upload the set's images afterwards depends on where that
cover came from:

| The cover came from | On upload |
|---|---|
| The **import** (the publisher's cover art) | It stays the cover. It is a picture of its own, not one of your files, and nothing else in the set shows it. |
| The **archive** (a thumbnail the app made of the folder's own image) | The first uploaded image takes the cover over. The thumbnail was only holding the place until the real picture arrived — it stays in the gallery, where you can delete it. |

Once you pick a cover yourself, it is yours: no upload ever displaces it.

---

## 13. Archive

**Route:** `/archive`

The Archive workspace shows the filesystem scan results — a record of every folder found in the configured archive root(s) and its link status to DB records.

### Is this set already in the archive?

Type part of the folder name or title into the **search box** — it is there on
**All**, **No Set** and **Linked**. On **All** it finds a folder whether or not it is
linked to a set yet, which makes it the quick "do I already have this?" check. The
search stays when you switch between these three tabs, so you can type once and then
narrow down.

### Making a set out of an archive folder

Two ways in, one outcome:

| Where | Gesture |
|---|---|
| **Archive → Attribution queue → Develop confirmed sets** | one click per folder — for folders whose people you have already confirmed |
| **Archive list → `+ Create`** | a dialogue, so you can fix a mis-parsed title, channel or date first |

Either way the new staged set gets the folder's **cover**, a confirmed **archive
link**, status **Pending** (it goes through review like any other), and the
folder leaves the develop queue. The people come from the folder's **confirmed
attributions** — with their ICG-ID, and resolved to a Person where one exists —
not from the name in the folder path; the alias from the path is kept as the
*credited as* name.

**Is it one of these?** Before a folder becomes a *new* staged set, the dialogue
checks which staged sets it could already be, and lists them at the top: the
set the matcher **suggested**, one with the same or a similar title, the same or a
nearby date, the same channel, or the person from the folder name in its cast.
Each shows its cover next to the folder's own, title, channel, date (and how
many days apart), image count, cast, status, whether it was imported, and why it
is listed. **Click a cover** to see it large beside the folder's cover. **Link
folder to this set** attaches the folder to that one (for a promoted set: to its
set) and closes the dialogue — nothing new is created. A set that already has its
own folder is shown greyed with that folder's name; it cannot take a second one.
If none fits, **None of these — create new set** creates the new staged set as
before.

### Finding the folder for a set

Scanning and matching are two different steps. The **scan** records what is on
disk; **matching** proposes which folder belongs to which set. A set imported
after the last scan therefore shows "not in archive" until matching runs again —
the folder is known, nobody has compared it to the new set yet.

| Where | Button | Scope |
|---|---|---|
| `/archive` | **Re-match** | Every folder without a confirmed link (~36,000 — minutes). Shows progress while it runs, and the result when it finishes; you can leave the page, the run continues and the page picks it up again |
| Set page → Archive card | **Search archive** | Just this set — instant. Appears while no folder is linked |
| Staged set → Archive section | **Search archive** | Just this staged set (or, once promoted, its Set) |

The refresh button on the **staged-sets** page is a different thing: it updates
participant statuses and checks whether a staged set already exists as a
production Set. It never looks at the archive.

### Working a fresh import quickly

Two filters in the staged-sets bar sort the work by how much you can trust it:

- **Person confirmed** — the suggested folder carries a person you confirmed or
  marked, and this set credits them. The fast yes-clicks; do these first.
- **Archive names others** — the linked folder names somebody the set does not
  credit. The ones that need a decision.

### Filling a promoted set with its pictures

After promoting, a set is empty. Instead of uploading the pictures by hand, run
`archive-upload.ps1` on the archive machine (see `docs/agents.md`): it uploads the
images of each promoted **photo** set's archive folder, in file-name order, with a
`-c` cover file as the cover. Only sets that **never had pictures** are filled — a set
you already uploaded to (even if you later removed the pictures) is left alone, and so
are stub folders. Files it could not upload (not an image, `bmp/tif`) are kept in a list
on the set and shown on the dashboard until they arrive in the set or you dismiss them; an interrupted run simply continues where it stopped.

**To-do: `auto-uploaded`.** Every set the agent finishes gets the workflow tag
`auto-uploaded`, so the sets still waiting for you are easy to find: the **To-do** tab
of **Tags** lists them, and `workflow:auto-uploaded` (or just `auto-uploaded`) filters the Sets
browser to them. When a set is checked and finished, remove the tag (**Done** on the
To-do tab, or ✕ on the amber badge). It is put on once, when the set is finished — a
later run that only fetches incomplete pictures again does not bring it back.

**Damaged pictures.** A damaged file — typically a JPEG cut short by an interrupted
copy ("premature end of JPEG image") — is uploaded anyway, as far as it can be read;
the missing part shows grey, usually at the bottom. Such a picture gets a **red frame**
and a *damaged* badge in the set, and the dashboard lists it under **Damaged images to
check**. Open it: a red bar names the problem. Click **Looks fine** if the picture is
usable, or replace the file with a good copy — either removes the frame. The same
applies to a damaged file you upload by hand.

If a picture from the archive upload agent **arrived incomplete** on the way (the
original in the archive is fine), the red bar says so: *Arrived incomplete (x of y MB)
— the next archive upload run fetches it again*. You still see the part that arrived,
and every run sends the file again until a complete copy is in; the red frame then
disappears on its own. You don't have to wait: **Looks fine**, replacing the file
yourself, or deleting the picture all stop the re-fetch. (Until 2026-10-15 every
picture over 10 MB arrived this way; those are being fetched again.)

### The archive suggestion on a staged set

Beside the proposed folder the row shows two things that answer different questions:

- **exact / approx** — how well the *structure* agrees: the release day, the title
  in the right channel.
- **a person badge** — whether **you** have already established who is in that
  folder, and this set credits them. Green with a person icon for a confirmed
  attribution, dashed violet with a `?` for a marker file you have not confirmed
  yet. Nothing at all when you have said nothing about the folder.

The second is the stronger of the two and the fastest decision in the list: the
structure can coincide, an ICG-ID you confirmed cannot. It is kept out of the
confidence on purpose — the confidence measures date and title, and mixing the two
would make a structurally sound proposal look weak just because you have not
worked that folder yet.

### Confirming a folder ↔ set match

The suggestion under a folder row shows the proposed set's title, date and
channel — and, when you have already said who is in that folder, whether the two
agree:

| Badge | Meaning |
|---|---|
| **✓ person** | the set credits the person you recorded for this folder — corroboration beyond date and title |
| **⚠ not \<name\>** | the set does **not** credit somebody you recorded. Worth a second look before confirming |
| *(nothing)* | you have said nothing about this folder, so there is nothing to compare |

Only your own statements count — a confirmed attribution or a marker file.
Catalogue suggestions never trigger it.

### When the archive and a set disagree

Your statement about a folder — a **marker** on disk or a **confirmed** attribution
— and the **cast** of the set it is linked to are two different records, and
neither overwrites the other (ADR-0028). Where they disagree, the app says so:

| Where | What you see | What you can do |
|---|---|---|
| **Staged sets** browser | a dashed violet avatar beside the cast, and the filter **Archive names others** | **Add to cast** per person, in the slide panel |
| **Set** page → Archive card | "The archive names N people this set does not credit" | nothing directly — see below |
| **Archive → Attribution queue → My markers** | groups holding a marker nobody has confirmed | confirm it |

**A promoted set is different, and the reason is not laziness.** Its cast is
`SetParticipant`, a cache rebuilt from the session's contributions, and both need
a curated **Person**. So somebody known only as a Contact — the usual case for a
freshly marked name — cannot be added at all. The card says which of the two you
are looking at: *"add a session contribution"* when the person exists, *"not
imported yet"* when they do not. Import them first; the shortcut does not exist.

Catalogue suggestions never trigger any of this. Only what **you** wrote counts —
a marker or a confirmed claim.

### Who is in a folder

Every folder row in the archive list shows the people it is said to hold:

- **solid green** — your own attribution, recorded
- **outlined grey** — the cast of the set behind a confirmed link, i.e. who the
  publisher credited
- **dashed violet, with a `?`** — a marker file in `.pb\` that nobody has
  confirmed yet. It is waiting for you in **Attribution queue → My markers**

The two are never merged. A folder settled by an import usually shows only the
second: its people were answered by the set, which is why nothing needs doing.

The pencil beside them opens **that one folder** in the workbench — the only way
to reach a folder whose link was confirmed long ago, since the attribution queue
only offers folders still waiting for an answer. There you can add people (same
keys as a group session), remove them one at a time, and leave with `Esc`.

Adding somebody the linked set does not credit is allowed, and you will be asked
first: the claim and the cast then disagree, and that disagreement is settled in
**Archive → Conflicts** rather than by quietly changing the set.

### Filtering people by nationality

The **Nationality** filter lists only the nations somebody in the current list
actually has, each with its flag and how many people carry it. Pick several to
combine them.

The small button above the list switches between **A–Z** (find the nation you
have in mind) and **by count** (see where the weight sits). That order is a way
of looking, not a filter — it is not carried in the URL.

Nationality is stored as the 3-letter IOC code, so the filter compares exactly
rather than guessing at spellings.

### Archive Status Dots

Every Set card and Staging Set row shows a small status dot for its archive folder link:

| Dot | Status | Meaning |
|-----|--------|---------|
| 🟢 Green | **Verified (OK)** | Folder confirmed, file count matches expectation |
| 🟣 Violet | **Stub** | Folder confirmed, but it is a deliberate placeholder copy — see *Stub archive copies* below (staged-set rows) |
| 🟡 Amber | **Suggestion** | Matching folder found (not yet confirmed) |
| 🟠 Orange | **Incomplete** | Folder found but file count below expected |
| 🔴 Red | **Missing** | Previously linked folder no longer found on disk |
| 🔵 Blue | **Not scanned** | A path was recorded, but no scan has looked at it. Only happens for a path that came from an import file — a link you made to a folder in the Archive inherits that folder's file count straight away |
| ⬜ Empty outline | **None** | No archive folder linked |

Hover the dot for a tooltip with folder name, path, and file count.

### Stub archive copies

Sometimes you file a set on purpose as a **stub**: a handful of images, or a low-quality
copy, standing in until you get the real set. Mark the folder so it isn't mistaken for
the finished thing (ADR-0032).

- **Mark in the app:** **Mark as stub** in an archive row (`/archive`), in a set's
  **Archive** panel (open it from the *In archive* chip), or in a staged set's
  **Archive** section. Pick why: *Few media*, *Low quality* or both, plus an
  optional note (e.g. "12 of 80 images, 800 px").
- **Mark on disk:** put an empty file named `STUB` into the set folder's
  `.pb\` (an extension such as `.txt` is fine; any text inside becomes the
  note). The next **Full** archive scan picks it up. A stub marked this way has no
  reason yet — the pill says "reason not given" until you pick one in the app.
- Either side follows the other: mark or end a stub in the app and the next Full
  scan writes or removes `STUB` (only that one file — nothing else in
  `.pb\` is touched).
- A violet **Stub** pill then shows on the set page, the staged-set row and panel,
  and the archive row. Hover it for the reason, note and date. Click it to change
  the reason or note.

**Finding them:** the **Stubs** tab on `/archive` (also the dashboard's *Stub
copies* line) opens `/archive/stubs`, every stub folder in one list:

- per folder: files on disk, photos in the set, when it was marked and when the
  folder last changed, and the set or staged set it belongs to;
- **changed since marked** (violet) — files were added, removed or renamed after you
  marked it, so the real set may be in by now. These come first, and the
  *Changed since marked* switch shows only them. Files overwritten under the same
  names do not change the folder's time, so an unflagged folder may still be done;
- a line saying what ending it sets off: *the archive upload fills the set*, or
  *had images once — upload by hand* (the agent only fills sets that never had
  images), or *promote it after ending* for a staged set;
- the **Stub** pill in the row → **End stub** — the folder leaves the list.

On `/sets` the stub sets are under **Advanced → Archive → Stub**, or type
`archive:stub` in the query box (sets and archive folders).

**Upgrading:** replace the **media** inside the same folder and leave `.pb\`
alone — the folder keeps its identity, its people and its link. Changing media does
not end a stub by itself (you may swap a few images and still have a stub). A stub
ends only when you say so:

- click the pill → **End stub…** → **Yes, it's the real set**, or
- delete `.pb\STUB` on disk.

Either way the folder cover is rebuilt from the new media on the next cover run.

### Tagging folders before import

You often know a set's tags while filing it in Explorer — long before (or without
ever) promoting it. Tag the folder there (ADR-0034):

- **On disk:** put an empty file per tag into the folder's `.pb\`:
  `#outdoor`, `#bikini`. If two groups share a name, add the group: `#outfit=bikini`.
  `_` stands for a space, case and a `.txt` extension don't matter, aliases work.
  The next **Full** archive scan picks them up.
- **In the app:** each archive row (`/archive`) shows the folder's tags with a
  **+ Tag** button; a staged set's panel shows them under **Annotations → Tags**
  (it edits the linked folder; a staged set without a folder can't be tagged yet).
- **Both ways:** add or remove a tag in the app and the next Full scan creates or
  deletes the `#…` file; delete a file and the tag goes. Nothing else in
  `.pb\` is touched.
- **Unknown names** show as an amber `#name ?` chip. Click it, then pick the tag it
  means (the name becomes an alias) or create it — every folder carrying that
  name is tagged at once.
- **Conflicts:** two tags of one exclusive group (`#indoor` + `#outdoor`) adopt
  neither and show a red warning; delete the wrong file.
- **Renaming is safe:** a renamed tag keeps its old name as an alias, so old
  `#…` files still work; a renamed group doesn't matter as long as the tag name is
  unique. While a folder shows an unknown `#…` chip, deleting another `#…` file
  there takes effect only after you resolve the chip — the app never drops a tag
  it might just not recognise.
- **Promotion:** once a folder is confirmed to a Set, its tags move to the Set
  (the row shows *set* in front of them) and the files follow the Set's tags from then
  on.

**Working with folder tags in bulk**

- **Filter:** `/archive` (folder tabs) and `/staging-sets` have the same tag filter as the
  other browsers — the **Tags** button (facets), the query box (`beach -studio`,
  `is:untagged`, `has:workflow`) and removable chips. A folder confirmed to a Set
  matches through the Set's tags; a staged set matches through its archive folder
  (staged sets without a folder never match). On `/archive` the filter is part of
  the URL, so a link — and **← archive** from the workbench — keeps it.
- **Select:** on `/archive` press **Select**, tick folders, then **T** (palette,
  ✓/–/blank tri-state), **1–9** (quick-tag slots) or the armed tag, exactly as in a
  gallery. On `/staging-sets` the existing **Select** bar has the same controls; they
  write to each set's archive folder — sets without a folder are counted and skipped.
- **Workbench:** **T** tags the folder in front of you; its tags are listed at the
  top of the right rail.
- **To-do:** a workflow tag (`needs-crop`, …) on a folder lists it in `/tags` →
  To-do; the entry opens the folder in the workbench, **Done** takes the tag off.

### Suggestion Confidence

The matching system runs two tiers:

| Confidence | Match Criteria |
|-----------|---------------|
| **HIGH** | Exact release date **and** exact channel short name match |
| **MEDIUM** | Same year **and** same channel short name **and** title trigram similarity ≥ 40% |

HIGH suggestions show amber; MEDIUM suggestions show dimmer amber.

### Attribution queue

**Archive → Attribution queue** answers "who is in this folder" for folders that never came
from a person's import file. It is a two-stage workflow, and the two stages are deliberately
separate passes: deciding **who is in a set** and deciding **whether to develop that set** are
different questions with different criteria.

#### Stage 1 — who is in it

The queue at **Archive → Attribution queue** answers one question: *what do I work on
next.* Groups are ordered by size, because that is what makes ~8,900 groups finite. Opening one
hands it to the **workbench**, which answers the different question — *who is in this set* — and
takes the whole screen to do it.

At group level only two verdicts remain, because only they are really about a whole group:
**Not a person** (for `W4B | w4b magazine`, a magazine title across 204 folders) and **Skip**.

##### The workbench

A large cover in the middle, the person on the right, a filmstrip of the whole group along the
bottom so you never lose your place.

Everything the decision needs sits with the cover: the folder name **centred directly above it**,
the face you are matching against in the picture's top-right corner. The name used to sit under
the picture, which cost a look down and a look back for every single folder — a few hundred
pixels each way, over groups of 150. Above the cover and on its centre line, the eye moves
straight up and back, and nothing ever covers the face you are judging. `I` gets it all out of
the way when you want only the picture.

It asks in one of two directions, and picks the right one for the group:

**Person-led** — when one person clearly dominates the group (`MPL | nata`: 80 of 83). Their
face is pinned on the right and every folder asks the same yes-or-no question. This is the fast
one: one glance, one key.

| Key | |
|---|---|
| `J` | yes, this is them |
| `N` | no, someone else — and the folder stays open for the real answer |

**Folder-led** — when several people hide behind one alias (`AA | Anna`). The folder asks *who
is this*, and the candidates sit on the number keys.

| Key | |
|---|---|
| `1`…`9` | confirm the n-th candidate |
| `⇧`+`1`…`9` | add a further person and stay on the folder (right-click a candidate does the same) |
| `C` | **single person ⇄ multiple people.** In *multiple people* every key adds and the folder stays open until you finish it — Shift latched, for a run of sets with more than one person in each. The mode is shown at the cover and remembered between sessions |
| `Enter` | done with this folder: the next one in a group session, **back to the archive list** when you opened a single folder |
| `A` | confirm everyone the folder itself suggests |
| `X` | drop the top candidate; the next moves up to `1` |

And in both directions:

| Key | |
|---|---|
| `←` `→` | move through the folders |
| `Space` | skip for now |
| `U` | undo this folder |
| `/` | search for someone the matcher never proposed — `⇧`+`Enter` there adds them **and keeps the folder open**, so a set with several unproposed people is entered in one pass |
| `M` | switch between the two directions |
| `G` | contact sheet — for "are these the same person?" |
| `I` | how much the overlay says: name → name, channel and date → off |
| `S` | show or hide the filmstrip — nothing below the image at all |
| `Esc` | back to the queue you came from |

`I` and `S` are remembered, so a way of working set up once is still there next time.

Decided folders leave the grid **and** the keyboard's path, so a group shortens as you work.
The `open / all / decided` switch brings them back. When the last folder is answered, the
workbench offers the **next group with work**, so you need not return to the queue between
groups.

The face beside the person's name comes from whichever source is known first — a curated
person's headshot, the portrait from the person catalogue, or, failing both, the covers of
folders you have **already** confirmed as them. Which one it is, is written under the picture:
a curated headshot is your own choice, a cover from a folder you confirmed is a hint that could
still be circular.

> The programs that run on the archive machine — scan, covers, HD re-bake, catalogue
> avatars, catalogue inventory and load — are collected with their switches in **`docs/agents.md`**.

##### Finding a person's sets without the app

Every archive folder the app knows people for carries a small file,
`.pb\cast.json`, naming them as `Name (ICG-ID)` in two labelled lists: **credited**
(who the publisher named for the linked set) and **claimed** (what you asserted about the
folder). It is written by the scan agent, so what you confirm today appears on disk after the
next Full scan — the app has no route to the archive filesystem.

Everything the app writes lives in that `.pb\` folder, next to the identity anchor.
The set folder itself holds only the set, which is what makes it possible to exclude all of it
from a backup or verification run with a single rule.

That means the archive answers on its own. With the database, MinIO or the whole server down:

```
rg 'AI-00QAS' I:\Sites L:\Sites02 L:\VSites   # every set that person worked on
```

Each archive root also gets a generated `.pb\index.tsv` — ICG-ID, name, standing, path —
which answers the same question from one file you can copy onto a stick. It is derived from the
per-folder files: if it ever looks wrong, delete it and grep the folders, which cannot go stale
independently of the folders they sit in.

None of this is a backup. `scripts/db-backup.sh` restores the database and restores far more.
What these files give you is an archive that still describes itself when nothing else is running,
and a folder that keeps its people when you copy it somewhere else.

##### Telling the app about people from the filesystem

Put one **empty file per person** into the folder's `.pb\`, named `Name (ICG-ID)`:

```
.pb\Iveta_C_(IC-87VY)
.pb\Anna Y (AY-006S)
```

The filename is the whole statement — the file's content is never read. That is what makes the
common case cheap: if you know one person is in twelve sets, you copy **one file** into twelve
folders. A set with two people is simply two files, with nothing to merge and nothing to edit.

The name may be written however it comes to hand. `Iveta_C_(IC-87VY)` — the form the catalogue
uses for its own folders — `Iveta C (IC-87VY)` and `iveta c (ic-87vy)` are all the same person:
the ICG-ID identifies, the name only says how the source spelled it. An extension makes no
difference either, so a file Windows created as `Iveta C (IC-87VY).txt` still counts.

The next scan turns each marker into a candidate at the top of that folder's list in the
workbench, above anything the catalogue proposed, and one keystroke confirms it. Names it cannot
read are reported in the scan output rather than dropped.

**Where they turn up:** `Archive → Attribution queue`, in the **My markers** view. It lists only
the groups holding a folder you marked yourself, most-marked first, with a green hand badge
saying how many. Opening one goes straight to the workbench, where one keystroke confirms.
Without that view your markers would be scattered across ~8,900 groups ordered by leverage —
the highest-ranked source in the system, and the only one you could not look up.

Two things worth knowing:

- Markers only **add**. Deleting one takes nothing back — undo that in the app.
- If you used the older `_cast.txt`, one run of `archive-scan.ps1 -MigrateCast` converts it into
  markers and removes the file.

##### When the import brings a set you already hold

If you developed an archive folder into a set and the person import later delivers that same set,
the import no longer creates a second entry beside it. It **runs into the one you already have**:
the fields only it can know — external id, description, cover, image count — fill the gaps, while
the archive link and anything you edited stay as they are.

The credits then come from the import, because that is who the publisher named. Anyone who falls
out of the list is not lost: they go back to being a claim on the archive folder, and turn up in
the contradiction session with the cover in view. The one exception is a person with no ICG-ID —
there is nowhere else to keep them, so they stay in the credits.

One gap worth knowing: this only works when the import's channel is one the app recognises. A set
on an unknown channel still lands as a separate entry, exactly as duplicate detection does today.

##### When the set already credits someone else

Developing a folder onto a set that came from an import used to add your person to that set's
cast without asking — so a set credited to two people quietly became three. It no longer does.
If the set already credits somebody and your person is not among them, the folder is still
linked, but the cast is left exactly as the import delivered it, and the develop queue says
whom it did not add.

Neither side is automatically right: an import list can be incomplete, and your attribution is
your own assertion made with the cover in front of you. So the disagreement is kept rather than
resolved, and you settle it where you can see it: the attribution queue shows how many are open
and links straight into the **contradiction session**, which puts the cover in the middle, your
claim and the set's credits beside it, and asks one folder at a time.

| Key | |
|---|---|
| `1` | the set is right — drop my claim, and never propose them for this folder again |
| `2` | I am right — the credits were incomplete, add them to this set |
| `3` | wrong link — this folder is not that set; unlink it, my claim stays |
| `←` `→` | move through the contradictions · `Space` moves on without deciding |
| `I` `S` | overlay and filmstrip, exactly as in the workbench |

For a set that has already been **promoted**, `2` is a link rather than a key: a promoted set is
credited through its session, so the app sends you there instead of writing into a cache that the
next rebuild would wipe.

There is deliberately no "leave it as it is": the list is computed from the data itself, so a row
only disappears when something has actually been decided.

#### Stage 2 — develop it or wait

**Archive → Develop confirmed sets** lists folders whose person is settled but which have no
staging set yet, grouped **by person**. Per folder: `E` develops it into a staging set with the
participant attached, `W` parks it because you would rather it arrived with that person's import
file. Nothing here is automatic.

Confirming in stage 1 creates **no sets**. Most suggested people are not in the app at all, so
confirming registers who they are — as **contacts** — not what they made. The contacts register
shows the evidence: *"49 archive folders"* next to the usual mentions, and a **face** — the
harvested thumbnail, or the portrait from the person catalogue. The dashed ring around it still
means "not a person yet"; only the emptiness inside it is gone. When you later create the
person, the attributions follow them.

### Why channel definitions matter

Define every channel you meet **with its short code and its owning label**. Both tiers above
match on the short code, so a channel that has none can never be suggested for a folder.

For the catalogue-based attribution suggestions the stake is different but sharper. Those match
on **date + title**, so an undefined channel costs you no suggestions — but it disables the
safety check that rejects a match landing on a *different label* (the Hegre-versus-FemJoy
class). Where the check cannot run, the suggestion is marked **UNKNOWN_CHANNEL** rather than
passed off as clean.

Run **Settings → Database Maintenance → Undefined Archive Channels** to see which short codes
in the archive have no channel behind them, and which channels are missing a short code or an
owning label. It is read-only: define what it lists; the next archive matching (or **Match now** on
the catalogue runs page) clears the marks.

### Linking an orphan folder

An **orphan** folder is one the scan found but that isn't linked to any Set or Staging Set. Each orphan row offers:

- **Confirm** — accept the suggested Set/Staging match (when one is shown).
- **+ Create** — open the **Add Known Set** sheet **pre-filled from the folder** (title, channel, release date, photo/video, and the **participant parsed from the folder name** — exact alias match → known, otherwise an *unresolved* candidate you resolve via person search). Once a participant is resolved to a person, a **"Credited as"** field appears (pre-filled with the folder name) capturing the alias they appeared under in *this* set — editable, so you can fix an archive typo before it becomes an alias (ADR-0024). Saving creates a staging set **and links the folder** to it; you then promote it to a full Set (the archive link carries over). This is the canonical "make a set from an archive folder" path.
- **Link to existing set/staging** — search and attach the folder to a record that already exists.
- **Delete** — remove the scan record (safe; a rescan recreates it).

To attach a folder to a Set you've **already created**, use the Set detail page's **Archive → Link folder** picker instead (the inverse direction).

### Archive Roots (Multi-Root)

Configure archive roots in **Settings → Archive Roots**. Multiple roots are supported (one path per line, or a JSON array). The system will check all roots when computing expected paths and when scanning for folder moves.

---

### Archive Scan & Sidecar Workflow

This section explains the full lifecycle from running the scan script for the first time through to having stable sidecar files written into every linked folder on disk.

#### Overview

The stable identity for each linked archive folder is an **`archiveKey`** — a UUID generated by the server the moment you confirm a link between a folder and a Set or Staging Set. The `archiveKey` is:

- Stored in the DB on the `ArchiveFolder`, `StagingSet`, and `Set` records.
- Written into the archive folder on disk as `_pulseboard.json` (the *sidecar file*) — but **only after you explicitly run the scan with `-WriteSidecars`**.
- Used on future scans to detect if a folder has been moved to a different drive or root, without requiring re-linking.

The `archiveKey` is **never generated by the scan** — the scan only reads and reports. The key is created server-side when you confirm a link in the UI.

---

#### Step 1 — First scan (discover folders + generate archiveKeys)

Run a **Full** scan so the server learns about every folder on disk:

```powershell
.\archive-scan.ps1 `
    -Mode Full `
    -PhotosetRoot "D:\Sites\" `
    -BaseUrl "http://10.66.20.65:3000" `
    -ApiKey "your-api-key"
```

Add `-VideosetRoot "V:\Video\"` if you also have a video archive. After this run:

- Every leaf folder under the root(s) is recorded in the DB as an `ArchiveFolder`.
- **A stable `archiveKey` UUID is generated immediately for every folder** — no confirmation step is required. This is the folder's permanent identity.
- **Empty leaf folders are skipped**, not registered: a new leaf that holds no content *and* has no `_pulseboard.json` is treated as a maintenance/backup leftover and reported as `Skipped (empty)` in the summary. It gets neither an `ArchiveFolder` record nor an `archiveKey`/sidecar. (Folders that still carry their sidecar — e.g. you removed the images for maintenance — keep their record and are never skipped.) Once a skipped folder gains content, the next scan registers it normally.
- **Empty folders never overwrite an existing record's content.** If an empty, sidecar-less folder re-appears at a path that a record still occupies (e.g. a backup recreates the old folder name after you renamed/moved the real one), the scan skips it instead of clobbering that record to "empty" — so you can't lose a folder's tracked content to a badly-timed scan. The authoritative state stays with the real folder (which carries its `_pulseboard.json`).
- The **matching pass** runs automatically. Sets and Staging Sets that have a HIGH or MEDIUM confidence match will show an amber suggestion dot in the UI.
- At the end of the scan the script counts how many on-disk folders are missing `_pulseboard.json` and asks:
  ```
  Write _pulseboard.json into 243 folder(s) missing a sidecar? [Y/n]
  ```
  Press **Enter** (default Yes) to write sidecars immediately, or `n` to defer.

---

#### Step 2 — Confirm links in the UI (optional but recommended)

Go to **Staging Sets** (`/staging-sets`) or **Sets** (`/sets`) in the browser.

- Rows/cards with amber dots have a suggested folder — review the folder name and file count shown in the archive strip.
- Click **Confirm** (HIGH suggestion) or **Confirm** (MEDIUM suggestion after reviewing) to link the folder.
- For rows with no suggestion (grey `○`), click **Link folder** to open the picker and search manually.

When you confirm a link, the folder's existing `archiveKey` is propagated to the `Set`/`StagingSet` record. The sidecar file for this folder (if already written) remains unchanged — the same UUID it already has is now also the Set's identity.

---

#### Step 3 — Sidecar write prompt

After every Full scan the script counts on-disk folders that lack `_pulseboard.json` and presents an interactive prompt:

```
Write _pulseboard.json into 38 folder(s) missing a sidecar? [Y/n]
```

- Press **Enter** or `Y` → sidecars are written immediately.
- Type `n` → sidecar writing is deferred until the next scan.

For scheduled/automated runs, add `-NoSidecarPrompt` to skip the prompt (sidecars are always written):

```powershell
.\archive-scan.ps1 -Mode Full -PhotosetRoot "D:\Sites\" -NoSidecarPrompt ...
```

What happens during the write phase:

1. The script iterates all `ArchiveFolder` records that have an `archiveKey`.
2. For each record: if the folder path exists on this machine and `_pulseboard.json` is not already present → fetches `GET /api/archive/sidecar/{archiveKey}` and writes the file.
3. Folders that already have a sidecar → **skipped** (never overwritten).
4. Folders not present on this machine (e.g. on a different volume) → silently skipped.

Output:

```
Writing sidecar files (_pulseboard.json)...
  Checking 243 folder(s) for missing _pulseboard.json...
  [SIDECAR] D:\Sites\FJ\2023\2023-05-14-FJ Jane Doe - Beach Day\_pulseboard.json
  ...
  Sidecars written: 38 | Already present: 205
```

Use `-DryRun` to preview what would be written without touching any files.

---

#### The sidecar file format

```json
{
  "archiveKey": "a3f8c2d1-...",
  "folderName": "2023-05-14-FJ Jane Doe - Beach Day",
  "setId": "clxyz...",
  "stagingSetId": null,
  "title": "Beach Day",
  "releaseDate": "2023-05-14",
  "channel": "FJ"
}
```

- `archiveKey` — the stable UUID; source of truth for move detection. Always present.
- `folderName` — the leaf folder name. Always present.
- `setId` / `stagingSetId` — populated only if a link has been confirmed; otherwise `null`.
- `title`, `releaseDate`, `channel` — informational metadata; null for unlinked folders.

The sidecar is served by: `GET /api/archive/sidecar/{archiveKey}` (requires `x-archive-key` header).

---

#### Step 4 — Cross-drive / cross-root move detection (subsequent scans)

On every scan the script reads `_pulseboard.json` from each folder it visits. If it finds an `archiveKey` but the folder's path is not in the preloaded known-paths list (i.e. the folder looks "new"), the script classifies it as a **MOVE** instead of a **CREATE**:

```
[MOVE via sidecar] Beach Day — key:a3f8c2d1…
```

The server then:
- Finds the existing `ArchiveFolder` record by `archiveKey`.
- Updates its `fullPath` and `relativePath`.
- Propagates the new `archivePath` to the linked `Set` or `StagingSet` (if any).

This works transparently across drive letters (e.g. `D:\` → `E:\`) and across archive root changes. **No re-linking is needed — even for unlinked folders.**

---

#### Recommended scan schedule

| When | Command | Purpose |
|------|---------|---------|
| Initial setup | `-Mode Full` | Discover folders, generate archiveKeys, write sidecars (prompted) |
| Routine (daily/weekly) | `-Mode Full` | Detect new/renamed/moved folders; prompt for any new missing sidecars |
| Automated/scheduled task | `-Mode Full -NoSidecarPrompt` | Same as routine but non-interactive |
| After bulk archive reorganisation | `-Mode Full` | Full reconciliation + sidecar check |

> **Tip:** Every routine `-Mode Full` run already handles sidecars via the end-of-scan prompt. There is no need for a separate sidecar-only run.

---

## 14. Settings

**Route:** `/settings`

The **panel button** at the top of the settings navigation folds it into an icon rail and hides the catalogs list — more room for wide editors like the intensity catalog. The button brings both back; the browser remembers the choice.

### Appearance

- **Theme** — toggle between dark and light mode
- **Color Palette** — choose from predefined color schemes
- **Preview palettes** — link to a side-by-side comparison page

### Display Density

Dropdown to adjust UI spacing across the app: Compact, Normal, or Comfortable.

### Person Detail Layout

Controls information density for the person detail hero card: Minimal, Normal, or Detailed.

### Profile framings

Profile framings (Headshot, Photo 2, …) are now ordinary **categories** of the **Profile** group — rename or reorder them under **Media Categories** (below). There's no separate "Profile Slots" settings page anymore; their names drive the people-browser **Card photo framing** selector and the **Profile Manager** on each reference session.

### Media Categories

Organize photo documentation by category. An accordion interface allows managing category groups and individual categories.

**Built-in groups:**
- Physical Features
- Body Marks
- Body Modifications

**Per category:**
- Name and slug
- Sort order (drag to reorder)
- Entity model link (optional): BodyMark or BodyModification

Categories with an entity model automatically enable entity linking in the lightbox when a photo is assigned to that category.

**Operations:** Add group, add category to group, edit category, delete category, reorder.

### Physical Attribute Catalog

Define custom physical attributes for tracking measurements over time. An accordion interface (like Media Categories) allows managing attribute groups and definitions.

**Default groups:**
- Body Measurements (Waist, Hips, Bust/Chest, Inseam, Shoe Size)
- Facial Features (Nose Shape, Lip Fullness, Jaw Shape)
- General (Skin Tone, Tan Level)

**Per definition:**
- Name and slug
- Unit (optional, e.g. "cm", "cup size")
- Sort order (drag to reorder)

These definitions are used in **Recording physical changes** — extensible attribute inputs appear in the Record/Edit Physical Change sheets below the 5 fixed fields. For a **status-bearing** attribute (breast size), an inline **Kind** picker sits directly under the field (default `Natural`); choosing `Augmentation` / `Reduction` / `Reversal` drives the derived status badge (ADR-0018). The Kind belongs to that one attribute — it is never a change-set-wide control and never affects unrelated fields.

**When did this change? (Phase G Slice 7 / ADR-0006).** The Record sheet no longer has an Era picker. Instead you pick one of three intents:

- **On this date** — pick a date and precision. The delta is auto-clustered into a draft Era of nearby changes (within ±6 months). If no draft is in range, a new one is started for you.
- **I don't know when yet** — files the delta into your *Undated changes* drawer (a dedicated dateless draft Era — distinct from baseline). Set the date later and it re-clusters into the right draft.
- **Actually, this was always true (baseline)** — adds the value to baseline. Use this when you're filling in measurements that were always true but weren't captured at import.

The default reflects history: a fresh person opens with **baseline** preselected; a person with existing measurements opens with **On this date**. **On this date needs a date** — Record stays disabled until you pick one (or choose *I don't know when yet*); nothing lands in Undated by accident. When every field you changed is one that **never changes** (e.g. Eye Pattern), a note offers **Use baseline**. Once a draft Era reaches a meaningful size, the Overview History panel will nudge you to name it (curation nudge — coming in Slice 9). Naming an Era promotes it from draft → curated and locks its membership.

**Editing a recorded change.** Open the Edit sheet on any History row to change values, the date, or the intent. While the containing Era is still a **draft** (unnamed), editing the date freely re-clusters the change into a better-fitting draft — and a now-empty source draft cleans itself up automatically. Once you name (curate) the Era, membership becomes sticky: you can still edit the date itself, but the change stays in the curated Era.

**Traits that never change** (attributes marked *Always static* in the catalog, e.g. Eye Pattern, Height). Their row in Physical Stats has a **pencil**: edit the value in place and it is saved as always true (baseline). Empty it to clear it; *Don't know* is offered for Tier-1 attributes. If a change recorded later still overrides it (e.g. one filed under *Undated changes*), the editor shows it in amber with **Remove**.

**Taking a value back.** A value recorded by mistake can be removed on its own:
- in the **Undated changes** drawer, each row has a red trash next to *Set date* (also inside its mini-form: **Remove**);
- in the **Edit** sheet of a Change History row, empty the field (select fields have a **×**) — it leaves that change on Update;
- from a never-changing trait's pencil editor, for a change that overrides it.
Whatever else is recorded for the attribute shows again; a draft Era left empty disappears.

**Undated changes drawer.** Changes saved with "I don't know when yet" land in a per-person drawer surfaced on the Overview History panel as **Undated changes** (soft-amber styling). Each row has a `Set date` affordance opening an inline mini-form: edit the value, pick a date + precision (or change intent), and Save. The change re-clusters into a dated draft Era of its own (or joins one nearby per the ±6-month rule). When the drawer empties, it disappears.

**Curation nudge & promotion.** When a draft Era accumulates ≥3 populated changes, a soft inline prompt appears on the Era card: *"N changes saved here — Name this phase?"*. Clicking opens an **inline promotion editor**: enter a name + a checkbox list of the member deltas (all checked by default). Save promotes the Era from draft → curated; **unchecked rows split out** into their own draft Eras (clustered by date). At least one change must stay in the source Era. Dismissing the nudge (×) hides it for 7 days. The aggregate count of nudge-eligible drafts also surfaces as a badge on the **Overview tab label** itself.

**Attribute status** (derived automatically per ADR-0007/0018 from each delta's **Kind**, shown as badges in the Appearance tab; only attributes with `statusBearing=true` surface a badge):
- **Natural** — no surgical-kind delta on this attribute
- **Enhanced** (purple badge) — the winning delta is `Augmentation`
- **Reduced** (amber badge) — the winning delta is `Reduction`
- **Restored** (green badge) — the winning delta is `Reversal` (explant), or a surgical kind exists in history but a later natural delta overrode it

**Operations:** Add group, add definition to group, edit definition, delete definition (blocked if in use), reorder.

### Intensity catalog

**Settings → Catalogs → Intensity** (ADR-0036). *Intensity* is how intense it is for a person, mentally, to do an act in a scenario. It replaced the old *Skills* (retired 2026-10-22: abilities such as acting or stunts are now tags in the *Person traits* group; there is no Skills tab, catalog or session section any more).

The catalog is a **board**: rows (lanes) are intensity values, lowest at the top; the first column, **Intensity**, holds the **scale** — each value gets a **title** and a **description** of what it means, so it stays clear later. **Everything is edited in one side panel** — a card, a value or a boundary: click it and its panel opens beside the board (a double-click renames a title or a boundary right where it is). Acts work the same way: the **title** is what a session will offer to tick, the **description** explains it.

**Actlets** (2026-11-29) — an act's own refinements and bonuses, in its panel (click the act): e.g. *Vaginal Sex · Unusual position* **+0.5**, or *Flaunting Pussy · Close-up* **±0** to say which meaning was shown. An actlet belongs to that act alone and is chosen only on it; act + actlet counts as an act of its own. Each has **points** (0.5 steps, negative too), a description, an optional **group** (a photo shows at most one actlet of a group, e.g. *View: Close-up | Wide*) — otherwise they combine — and **implied tags**: a photo marked with the actlet is found by those tags (and their parents) in every search, though they are never written onto the photo. ↑ ↓ order them. Deleting one names what goes with it (ticks, marked photos); the photos stay evidence for the act. A board card shows "+ N actlets". **Sides:** an actlet group can be marked **side** — its actlets *giving* and *receiving* are then set per person in the viewer, like a role. **Fold pair into sides…** (in the panel of a *X (giving)* or *X (receiving)* act) turns a pair into one act *X* with these sides: receiving ±0 at the receiving level, giving with the difference; every tick and photo is marked with its side, the giving act moves in and goes. Every value stays; the preview says what moves. **Make actlet of…** (the act's panel, bottom) turns an act that is really a refinement of another into an actlet of it, losslessly: pick the target act, name the actlet; the points that keep every value as it was are proposed (old level − target level). The preview says how many ticks and photos move, how many join a tick of the target already there (its own extras stay), and which presets it leaves; then every tick becomes the actlet ticked on the target act for the same person and session, its photos move along marked with it, and the old act goes. Saved filters naming the old act need `actlet:` instead. Not offered while the act has actlets of its own.

Lanes and columns are told apart by a hint of colour only: each lane carries a breath of its heat colour, and every other scenario column is a shade darker.

The matrix is **compact** by default: only titles show, and a dotted underline marks one with a description — hover it to read it. A value's **▸** (left of its title; shown on hover while it has no description) unfolds its own description to read; tick **Descriptions** to unfold them all. **Click a value's title** to open its panel: the title, the description (Ctrl/Cmd+Enter saves; emptying a text removes it), the acts on that level (each opens its own panel); for Max, what the Max extra does. **↑ ↓** walk down the scale — values and boundaries in turn — **Esc** closes; the address carries it (`?level=4.5`). Whole values below Max, the cap and Max are always shown; a half step appears when it is described or an act sits on it — tick **Half steps** to show all of them.

- **Work in one scenario:** the ⤢ button in a scenario's head shows only that scenario, at full width beside the scale — room for long titles and descriptions. ⤡ brings all scenarios back.
- **Scenarios** are the columns, ordered left to right: Solo (one person alone, from classic modelling to action of one's own) · G-G · G-B · Group · Special. Rename one by clicking its name, move it with ‹ ›, add one in the dashed box at the end. To delete one, open its **⋯** menu (left of the name) and confirm — its acts go with it; a scenario whose acts are ticked in sessions cannot be deleted.
- **Drag an act to any cell** to give it that scenario and level in one go: press and move (on a touch screen, hold it a moment first); the card stays in your hand where you gripped it. While you hold it, every half step shows as a lane and the **lane under the card is lit** — its value on the left marked — so you always see the level you are on; the cell it would land in lights up, with a line where it goes — before the act you point at, or at the end. Within its own cell the cards make room, so you set the **order** by hand (the session's act list follows it). A toast says where it went, with **Undo**. Keyboard: focus a card (Tab), **Space** picks it up, the arrow keys move it, **Space** drops, **Esc** cancels. A name the target scenario already has is refused.
- **Max — the top of the scale** — is set in the field **Max** above the board: a whole number from 3 to 20, 10 unless changed. The cap follows 0.2 below it (Max 12 → acts and sums up to 11.8; half a step until 2026-12-09), and the Max extra sets Max. Raising it just adds lanes; the Max row's title and description move up with it. Lowering it is refused while acts sit above the new cap or values above it are described — the message names them; move or clear them first. No act's level changes: every value is re-rated at once (peaks, filters, the header bar, which gets a segment per whole value).
- **Boundaries between the levels** — a line a person crosses, or gives up. A boundary sits on the seam between two lanes and belongs to the value above it (*at 4.5* = between 4 and 4.5). Hover a seam in the Intensity column and click **+ Boundary** to name one (Enter saves); with *Half steps* off the seams lie between whole values — turn it on for a boundary at a half step. A boundary shows as a **dashed line across the board** with a small pill **◆ title** on the seam in the Intensity column — like *+ Boundary*; the lanes don't move. Hover the pill — or **anywhere along its line** — for its title and description; its **▸** unfolds the description to read in the column (the **Boundaries** switch beside *Descriptions* unfolds all). **Click the pill** to open the boundary's panel — between which values it lies, its name, what is crossed or given up there, and **Delete boundary** (the toast offers **Undo**); a new boundary opens its panel at once. A double-click on the pill renames it in place. One boundary per seam, from 0.5 up to Max; lowering Max is refused while boundaries lie above it.
- The scale's values are **coloured** in a continuous heat ramp from 0 to Max — green, yellow, orange, red, violet — half steps between their neighbours; the same colours mark values on sessions, people and in the person's course.
- Each scenario has **its own acts**, each with an **intensity level** from 0 up to the cap in tenths (half steps until 2026-12-09), sitting on the row of that level. Hover a cell and click **+ Act** to add one there (Enter adds, Esc closes). An act's **level changes by dragging** it to another lane; hovering it shows its description above. An act ticked in sessions shows how often (e.g. *3×*). **Double-click** a card (or focus it and press **F2**) to rename it right there — Enter saves, Esc leaves it.
- **How levels are placed** (2026-11-28) — acts are classes of equal hurdle, with the detail in Composer tags; Solo is the baseline and a partner column adds a surcharge (G-G +0.5, G-B +1, Group +1.5), never below the boundary the act crosses; anal = vaginal + 1.5; from Solo level 6 an act possible alone keeps its Solo value with a partner (the stretch is the hurdle, not who brings it about). A plain name in a partner column means the partner does it, *Self …* that she does it herself. Where both women are rated and giving weighs differently from receiving, an act comes as a pair *… (giving)* / *… (receiving)* — e.g. Rimming (giving) 6, (receiving) 5.5; tick each woman's side. Where both sides weigh the same (Stimulation, Opening …) one act is ticked for both. The full rules: ADR-0036, amendment 2026-11-28. Nothing enforces them — they keep the columns comparable when you add acts.
- **The act's panel:** click a card (or focus it and press **Enter**) and its panel opens beside the board — the board stays usable. There you change the **name**, the **description**, the **level** as a number (the card moves to the end of that lane) and the **scenario**; you see **where it is ticked** — each person as *Name (ICG-ID)* with the session's date and name, linking the session; and you **delete** it after confirming — only while no session has it ticked (replacing or archiving a ticked act comes later). **↑ ↓** walk to the previous / next card (down a column, then the next column), **Esc** or ✕ closes; the address carries the open act (`?act=…`), so a link opens it and **Back** closes a panel you opened. On a narrow screen the panel slides in from the right.
- **Extras** add points to an act's level — e.g. *Public +2*, *First time +1*. Extras in a **group** exclude each other (the *Location* group: Private / studio +0, Secluded outdoors +0.5, Semi-public +1, Public +2); extras without a group combine freely. Change the points in place. The extras sit in two columns: Max and the ungrouped extras on the left, *New group* and the groups on the right; each extra is one slim line, ordered by its points (then its name) — in the catalog and when ticking on a session. In a group its small ⛓ icon takes it out (it moves to *No group*); in *No group* its folder icon puts it into a group. Add a group in *New group*. Deleting a group keeps its extras, ungrouped. Moving an extra into a group is refused while a person in a session (or an act) holds it beside another extra of that group — both would count; take one of them off first.
- **Renaming carries saved views along:** a saved filter or Smart Collection that names an act (`act:Name`, `act:Scenario/Name`) or a scenario (`act:Scenario/…`, `intensity:Scenario>=5`) is rewritten in the same step, so it keeps finding what it found. A bare `act:Name` stays as it is while another act still has that name.
- **Where an extra counts:** by default every extra counts in every scenario. Some make no sense in one — a partner does not exist *Solo*. A group's **layers icon** (left of its name) opens *Counts in* with a tick per scenario: untick one and the group's extras don't count for acts there; the card then says *not in Solo*. An extra without a group has the same icon in its line; an extra in a group follows its group. Max always counts. On a session the extra stays set for the person, but for an act in that scenario it doesn't count — the value's explanation says so (*Topless 5 (Husband — not in Solo)*), and the act's own extras don't offer it. A new scenario is counted in.
- An extra can also **take points off** — a circumstance that makes an act easier (e.g. *Familiar place −1*): type a negative number (half steps, down to −20). The value then never drops below **0**; the hover explains it (*Topless 5 − Familiar 1 = 4*, *… → at least 0*).
- The sum never goes above the **cap** (0.2 below Max — 9.8; half a step until 2026-12-09). Only the **Max** extra reaches **Max** — it sets Max whatever the act and the other extras add up to. Max can be renamed but not deleted.

- **Presets** — retired 2026-12-02 (rating starts from the photo) and removed 2026-12-03 with their tables. Existing ticks keep their value; an older catalog file's *Presets* sheet is ignored on import.
- **Playing and the means** (2026-12-05) — *Playing* (Solo 3, Partner 4, Hand ladder) is playful touch at the genitals: fingers at the lips, clit or anus, a toy or object against them, teasing. Where it ends: spread open with the hands → *Unfolding*; something goes in → *Insertion* (3.5 Solo, 4.5 Partner); visible pleasure → *Stimulation*. Search finds it as *toying*, *teasing*, *playing with herself*. On Insertion, Stimulation and Playing the **Means** line says what is used — *1–2 fingers* (*Finger(s)* on Playing) and *Toy* at ±0, the step-ups *3+ fingers*, *Large toy*, *Everyday object*, *Absurd object* — one per photo, **—** when not said; choosing one also tags the photo (fingering, sex-toy, object-insertion).
- **Seductive** (2026-12-05, was *Sensual*) — +0.5 on Lingerie, Topless, Implied Nude, Nude Posing and Crotch Shot when she is visibly into it without the genitals: caressing herself, an inviting look, cheeky or provocative. The picker finds it as *sensual*, *naughty*, *flirty* too — it searches actlets' descriptions. How the picture feels (weird, romantic, dark) is a Mood tag, not intensity.
- **Both at once** (2026-12-05) — in pussy *and* anus at the same time: tick the Region's Anus (the highest counts) and the actlet **Double** (+1) on Insertion or Stimulation. Ticking Pussy and Anus alone only says both are in view.
- **Pulling and pain** (2026-12-05) — *Playing · Pulling* when she pulls at her labia without opening them (Solo 4, Partner 4.5). Pain she **wears** — clamps, pegs, weights — is the sign group **Pain** (*Clamps* +1, *Heavy clamps* +1.5), set per woman on the photo like Bondage; it lifts every act of hers there. Pain she **inflicts** on herself with visible effect — spanking, a cane, hot wax — is the Solo act *Self-Inflicted Pain* (8, the Pain boundary).
- **Ladders** (2026-12-01) — a family of acts that rises over the levels across the columns (Display, Hand, Stimulation, Body limit …). Each has a colour: the board tints its acts with it, and the chips above the board light one ladder up (the others fade; **All** shows everything again — dragging and editing keep working). Put an act on its ladder in its panel (*Ladder*); add, rename, recolour and order ladders in the **Ladders** section. A ladder's **Presentation** button (2026-12-04) opens its **Exposure × Details** table: switch presentation on or off, type the points of each cell (0.5 steps, −5 … +5; minus blue, plus warm — the cell is added to an act's value on a photo with that Exposure and Details), **Start from Display ×1 / ×0.5** replaces the table with the start values, and below it the words for each Exposure grade on this ladder (shown in the act's card). An act on such a ladder says its own words in its panel (*Exposure — what each grade means for this act*; empty grades keep the ladder's). The **Actlets** switch shows each card's actlets with their points (dashed: one of its group per photo).
- **Signs** (2026-11-30) — something you see on a photo of one person that makes every act of hers on that photo harder: real arousal (the body shows it — not acted lust, which the acts already measure), being tied, several partners at once. Each has **points** and a short description of what on the photo shows it; signs in a **group** exclude each other on a photo (*Bondage*: Lightly tied / Tied / Restrained). Signs are set in the act's card in the picker (**A**) — its last line, *Signs* per woman — and shown under *On this photo* with × to take one off; a sign needs an act of hers on that photo, since it lifts the acts there. An **actlet** belongs to one act, an **extra** to the whole session, a **sign** to the photo.
- **Retiring an extra into a sign** — the stamp icon on an extra's line: it keeps counting where it is already set, but is no longer offered. Mark the sign on the photos that show it, and the extra comes off that session by itself. *Atlas → Intensity → Signs to place* lists the sessions that still hold one. *Atlas → Intensity → Exposure to check* (2026-12-04) lists the photo acts whose Exposure was carried over from the retired Pose actlets (value-neutral, not looked at): **Open photo** opens it in the session — setting Exposure in the act's card checks it — or **Right as is** confirms the grade.
- **Extras that stand for a person** — on a person's *Intensity* tab, **For her in every session**: an extra set there (e.g. a cultural taboo) counts in each of her sessions without being set on any; a session can switch it off in its Intensity panel. Only extras without a group can stand (not Max).
- **Copy to column…** (an act's panel, bottom; 2026-12-05) — the same act in another column, e.g. *Prolapse* or *Gaping* for Partner (the picker shows only the column of who takes part): the copy has the level, description, ladder, Exposure words and every actlet with its points and implied tags — never ticks or photos. Into **Partner** it also gets a side group (*receiving* / *giving*) and *Woman* / *Man*, all at ±0 — set their points in the copy's panel (e.g. giving lower: the one who caused it). Refused when the column already has that name.
- **Merge into…** (an act's panel, bottom) — for an act that is the same as another (a copy in another column): every tick, photo, anchor, note and extra moves to the act you pick, saved filters are rewritten, and the old act goes. The preview says how far values move when the levels differ.
- **Finding an actlet by its words** — in the act picker (A), typing a word of an actlet's implied tags, one of their synonyms or a kind under them finds it: with *extreme pose* implied and *splits* (alias *Spagat*) under it, typing "spagat" shows *Showing · Extreme — via Spagat → splits*. A photo tagged *splits* suggests the actlet (dashed).
- **Columns follow the participants** (2026-12-02) — in the act picker the people (and men) chosen as taking part decide the column: one → Solo, two → Partner, more → Group first; a man among them makes a partner act *Man*.
- **Export and import** (2026-10-26, top right) — to work on the catalog offline. **Export** downloads an Excel workbook (`intensity-catalog-<tenant>-<date>.xlsx`) with a sheet per part: *Settings* (Max), *Scale*, *Boundaries*, *Scenarios*, *Acts*, *Extra groups*, *Extras* and a *Read me*. Edit it in Excel or LibreOffice: change cells, add rows, delete rows.
  - **Id** ties a row to its entry — leave it, and a rename stays the same entry (its ticks and saved filters follow). A row **without an id is new**.
  - The sheets refer to each other **by name**: an act's *Scenario*, an extra's *Group* (several names in one cell separated by `;`). Rename something and use the new name in the other sheets too. Scenario and group cells offer a pick list.
  - **Order**: smaller first; empty keeps the row's place. Levels, boundaries and points in tenths (0.5 steps until 2026-12-09); the Max extra keeps "yes" in its *Max* column and only its name can change.
  - **Import…** reads the file and shows a **preview** first: what is *added*, *changed* (field by field: `level: 2 → 2.5`) and *removed* — nothing changes until you press **Apply**. A row you deleted is removed, **unless sessions use it** (a ticked act, a chosen extra, a scenario with ticked acts): it stays and is listed under *Left out of the file, but stays*. Problems are listed with sheet and row (an unknown scenario, a level above the cap, two extras of one group in a preset …); fix them in the file and import it again.
  - Apply only works on the catalog you previewed: if somebody changed it meanwhile, import the file again.

### Tag Catalog

**Settings → Catalogs → Tags.** Tags are organised in **groups**; each group has a colour.

**Group settings:**
- **Domain** — where its tags may be applied. This is a hard rule.
  - **Content** — sessions, sets and images.
  - **Person**
  - **Project**
  - **Any**
- **Typical level** (Content groups only) — Session, Set or Image. This only decides which tags the picker shows first; any content tag can still go on any of the three levels.
  - Location and Mood are session tags.
  - Outfit is a set tag.
  - Pose and Framing are image tags.
- **Exclusive** — at most one tag of the group per item. Picking another one replaces it. (Setting: Indoor / Outdoor / Studio.)
- **Workflow markers** — the group holds to-dos (needs-crop, check-cast, …) rather than descriptions.

**Tag settings:**
- **Parent** — a tag can sit under another tag of its group, e.g. Bikini under Swimwear. Filtering by Swimwear will also find Bikini. A tag cannot become its own ancestor.
- **Level** — overrides the group's typical level for this one tag.
- **Aliases** — other spellings that find the tag in search ("outdoors", "outside" → Outdoor).

**Starter vocabulary:**
- Setting, Location, Mood & Light, Outfit, Pose, Framing, Publication theme
- Person traits
- Workflow, Judgment

Rename, extend or delete freely.

**Clean-up tools:**
- **Orphaned tags** — never used.
- **Near-duplicates** — similar names, with a one-click **Merge**. Merging moves every assignment to the target. The merged name becomes an alias, and sub-tags move under the target.

---

## 15. Workflows

### Documenting a New Person

1. Go to `/people` and click **"Add Person"**
2. Fill in the display name and status. If they're in the external database, switch the ICG-ID to **"Has an external ICG-ID"** and paste it; otherwise leave the default and one is minted for you
3. After creation, click the **"Reference Media"** card on the person detail page
4. Upload reference photos via the batch upload zone
5. Use the **Profile Manager** to set the Headshot framing (Standardize or Link) → its representative becomes the avatar
6. Set focal points for smart cropping
7. Assign usage types (Profile, Portfolio, Detail)
8. For detail shots, assign a media category and link to body features
9. Add photos to collections for organization

### Creating a Standard Set

1. Go to `/sets` and click **"Add Set"**
2. Fill in title, type, channel, and release date
3. Upload media in the gallery section
4. Click **"Add Credit"** to add participants
5. Search for existing persons or type new names
6. Resolve credits by linking to persons (or ignore unresolvable ones)
7. Add label evidence if needed
8. Set a cover image by hovering over a thumbnail in the gallery

### Creating a Compilation Set

A compilation set pulls media from multiple production sessions without moving it.

1. Create a set normally (this auto-creates a host session)
2. Upload any compilation-specific media (cover art, promo images) — these anchor to the host session
3. Click **"Browse & Add"** to open the media picker
4. Search and select existing media from other sessions
5. Click **"Add to Set"** — SetMediaItem links are created, and source sessions auto-link via SetSession
6. The "Compilation" badge appears automatically when multiple sessions are linked
7. Optionally use **"Add Source Session"** to manually link additional sessions

### Reassigning a Set's Session

If you created a set and realize the media actually came from an existing session:

1. Open the set detail page
2. In the Sessions section, click **"Reassign"**
3. Search for the correct session
4. Review the merge preview (shows how many media items will be reassigned)
5. Click **"Confirm Reassign"** — the auto-created session is merged into the target, and all media is reassigned

### Merging Production Sessions

1. Open the session you want to keep (the "surviving" session)
2. Click **"Merge"**
3. Search for the session to absorb
4. Confirm — participants, media, and set links all consolidate into the surviving session. The absorbed session is permanently deleted.

### Resolving Set Credits

1. Open a set with unresolved credits
2. In the Credits section, unresolved credits show an amber badge
3. Click a credit to see suggestions from (highest to lowest confidence):
   - **Known alias on this channel** (violet badge) — person has this exact alias linked to the channel
   - Previous credits with the same name in other sets
   - Frequent participants in the same channel
4. Select the correct person or search for a different one
5. After resolution, if the credited name is not yet an alias for the person, an inline prompt appears: **"Add as alias?"** — click **Add Alias** to create it (linked to the channel), or **Skip** to dismiss
6. To skip a credit, click **"Ignore"**
7. To undo, click **"Unresolve"** on a resolved credit

**Alias-aware search:** Searching for a person by a non-common alias shows the matched alias in the dropdown as `(a.k.a.: [alias])`. The person's common name remains the display identity.

**"Credited as" display:** Set participants and session contributors show a secondary "as: [name]" hint when the credited name differs from their common alias.

### Organizing Media with Collections

**Create a global collection:**
1. Go to `/collections` and click **"New Collection"**
2. Name it (e.g. "Portfolio Candidates" or "Beach Shoots")

**Add media from any lightbox:**
1. Open a lightbox on a person's reference session
2. Open the info panel
3. In the Collections section, click a collection name to toggle membership

**Browse collections:**
- `/collections` shows all collections with thumbnail, type badge, and item count
- Click a collection to see its gallery with lightbox

### Linking an Archive Folder to a Staging Set

**Using a suggestion (HIGH/MEDIUM):**
1. Navigate to `/staging-sets`
2. Any row with an amber dot has a suggested match — the archive section below the row shows the folder name and confidence label
3. Click **Confirm** to link immediately, or **✗** to reject the suggestion
4. After confirming, the row shows a green strip with the folder name and file count

**Manually linking (no suggestion):**
1. Click **"Link folder"** on any staging set row (shown when no suggestion exists)
2. The picker sheet opens, pre-seeded with the channel short name and year
3. Search for the correct folder — only unlinked folders are shown
4. Click a result to confirm the link

**After any link is confirmed:**
- A stable `archiveKey` UUID is generated and written to the staging set, production set (after promotion), and archive folder record
- The external scan script can use `GET /api/archive/sidecar/{archiveKey}` to write a `_pulseboard.json` sidecar into the folder — this makes the link survive drive migrations

### Finding Duplicate or Similar Media

1. Open any media item in the lightbox
2. Click **"Find Similar"** (opens in a new tab)
3. The source image is shown alongside a grid of perceptually similar matches
4. Use the threshold slider to adjust sensitivity
5. Useful for finding duplicates, re-edits, or alternate crops of the same shot

---

## Keyboard Shortcuts

| Key | Action | Context |
|-----|--------|---------|
| `←` / `→` | Navigate between images | Lightbox |
| `Escape` | Close lightbox / Close dialog | Lightbox, Dialogs |
| `i` | Toggle info panel | Lightbox |
| `?` | All the viewer's keys | Lightbox |
| `x` | Compare tray — add / remove | Lightbox |
| `n` | In the shot, not the focus (bg) ↔ the focus — the filtered person or the only Model | Lightbox (set & session galleries) |
| `←` / `→` | Previous / next in the list you came from (or the gallery) | Person, set, session pages |
| `Escape` | Back to that list | Person, set, session pages |

---

## Data Model Concepts

### Entity Hierarchy

```
Network
  └── Label (organization)
        └── Channel (distribution outlet)
              └── Set (photo/video collection)
                    ├── SetMediaItem → MediaItem
                    ├── SetCreditRaw → Person (via resolution)
                    └── SetSession → Session

Session (production event)
  ├── MediaItem (photos/videos)
  ├── SessionParticipant → Person
  └── SetSession → Set

Person
  ├── Reference Session (auto, 1:1)
  ├── PersonMediaLink → MediaItem
  ├── Era (curated phases — baseline first, deltas/events filed within)
  ├── PersonAlias (names)
  ├── PersonRelationship → Person
  └── SetParticipant → Set

Project
  ├── Session (linked production sessions)
  └── Label (primary + secondary)

MediaCollection (global or per-person album)
  └── MediaCollectionItem → MediaItem
```

### Key Principles

- **MediaItem.sessionId** = creation provenance (which session produced the media). Immutable.
- **SetMediaItem** = curation/placement (which sets include the media). Many-to-many.
- **Compilation** = a set with SetMediaItems pointing to MediaItems from multiple sessions. Derived from `sessionLinks.length > 1`.
- **Hard deletes** — all destructive operations permanently remove data. Use `scripts/db-backup.sh` for disaster recovery.
- **Partial dates** — dates can have precision: Unknown (null), Year (YYYY-01-01), Month (YYYY-MM-01), or Day (exact).
- **Date modifiers** — dates can carry a confidence modifier (see below).

### Eras — how a person develops over time

An **Era** is a curated phase of a person's development — a meaningful, user-named span like "2019 — went blonde, added sleeve tattoo". Eras form the spine of the History panel on the person Overview tab.

**Baseline.** Every person has exactly one **baseline Era**, auto-created. It carries no date of its own — it is "time zero" and holds the initial value of every changing attribute (the values formerly called "natural" hair color, breast size, etc.). It cannot be deleted; non-baseline Eras can be deleted (the events filed into them are cascaded).

**Filing changes.** A "change" is anything that develops — a body mark added, a hair color shift, a piercing modified, a digital identity gained. Every change carries its own date and is **filed into** an Era by the user. Membership is **sticky**: re-dating a change does not move it out of its Era. The fold that derives current state sorts changes by their own date and ignores Era boundaries — Eras are folders, not gates.

**Draft eras.** When you make a quick edit (e.g. add a tattoo with a specific date) and there's no Era covering that year yet, the app auto-creates a year-bucket Era flagged as **Draft** — shown with a dashed amber dot + amber "Draft" pill in the History panel. The Era still works correctly; the pill is just a nudge to give it a meaningful name. Editing the label, date, or notes clears the draft flag.

**Era-linked participation.** When you add a contributor to a session, the **Add Contributor** sheet shows an Era picker for the person and defaults to the Era whose date best covers the session. After creation, each participant row on `/sessions/[id]` shows a clickable amber Era pill — clicking it opens a small dialog to change the linked Era. The pill also surfaces an `at-shoot:` summary line (hair color · weight · build at the time, computed by point-in-time fold).

On `/sets/[id]`, each participant avatar shows a tiny amber Era label below the age. A compilation Set that spans multiple Eras for the same person shows "N eras" instead — there's no single shoot moment to anchor a single Era.

**Plausibility flags** (soft, never block saves):
- *Era is dated before birthdate* — likely a typo.
- *Change is dated before birthdate* — same, for individual deltas.
- *Era ranges overlap* — Eras may overlap (the design permits it), but the warning nudges manual tidy-up.
- *Participation is pinned to an Era that doesn't cover the session date* — either the pin or the session date is wrong.

---

## Date Modifiers & Data Quality

### Date Modifiers

When entering or editing dates (birthdate, career dates, era dates, session dates, set release dates), you can set a **modifier** indicating how confident you are in the value:

| Modifier | Display | When to use |
|----------|---------|-------------|
| **Exact** | *(no prefix)* | You know the precise date |
| **Approximate** | `~` | Close to the real date but unconfirmed (e.g. `~1995`) |
| **Estimated** | `est.` | Derived from indirect evidence (e.g. `est. March 2020`) |
| **Before** | `before` | The actual date is on or before this value |
| **After** | `after` | The actual date is on or after this value |

The modifier selector appears next to every date input that supports precision (birthdate, career dates in Edit Person, era dates, session dates, set release dates).

### Source Field

Each date also has an optional **Source** text field where you can record where the date information came from (e.g. "interview 2024", "social media post", "estimated from set release dates"). This helps track provenance and aids future verification.

### Career Dates

Career dates (Active From, Retired At) now support **full date precision** — not just a year. You can enter a specific day, month, or year, with a modifier and source, just like birthdates. For example: `~March 2019` or `after 2020`.

### Data Quality Warnings

Pulseboard automatically checks date plausibility and flags potential issues:

- **Hero badge** — an amber warning badge appears on the person's hero card when plausibility issues are detected. Hover or click to see the count.
- **Data Quality card** — on the person's Overview tab, a "Data Quality" card lists all detected issues with descriptions (e.g. "Birthdate is in the future", "Career start before age 14").
- **People list indicator** — an amber dot appears on person cards in the `/people` list when that person has plausibility warnings, making it easy to spot records that need attention.

These warnings are informational — they do not block saves or edits. They help identify data entry errors or records that need verification.

---

## Navigation Reference

| Route | Page |
|-------|------|
| `/` | Dashboard |
| `/sessions` | Sessions list |
| `/sessions/[id]` | Session detail |
| `/sets` | Sets list |
| `/sets/[id]` | Set detail |
| `/collections` | Collections list |
| `/collections/[id]` | Collection detail |
| `/people` | People list |
| `/people/[id]` | Person detail |
| `/projects` | Projects list |
| `/projects/[id]` | Project detail |
| `/labels` | Labels list |
| `/labels/[id]` | Label detail |
| `/channels` | Channels list |
| `/channels/[id]` | Channel detail |
| `/networks` | Networks list |
| `/networks/[id]` | Network detail |
| `/import` | Import batch list |
| `/import/[id]` | Import workspace |
| `/staging-sets` | Staging Sets review queue |
| `/archive` | Archive workspace (filesystem scan results) |
| `/media-queue` | Media import queue *(retired — see `/shopping-list`)* |
| `/shopping-list` | Shopping List — flagged sets by channel, bought / done (2026-12-30) |
| `/settings` | Settings |
| `/media/similar` | Find similar images |

## Search syntax (2026-12-10)

Every search box that has a small **?** understands a few signs; plain words search as always (each word is contained somewhere, case does not matter, all words must match).

| Type | finds |
|---|---|
| `mar` | contains mar — as always |
| `mar*` | **a word begins with** mar (`^mar` the same — on a German keyboard `^` is a dead key, so the star is the easy way) |
| `*ez` | **a word ends with** ez |
| `=anna` | the **whole** text is anna (`="anna maria"` with spaces) |
| `!lop` or `-lop` | does **not** contain lop |
| `"anna m"` | the phrase, spaces included |
| `name:mar*` | only in one field — each box names its fields in its **?** |

Signs combine (`!mar*`, `name:=anna`). Once a sign or a field is typed, a chip under the box says how it was read (*only Common name · a word begins with: mar*).

Where (step 1): **People** (the toolbar search and the advanced *Name or alias* filter) — fields `name:` (Common name), `alias:` (the other aliases), `id:` (ICG-ID); **Sets** (`title:`); **Jump to … (⌘K)** — people with `name:` `alias:` `id:`, the other kinds by their name; the **tag palette** (`name:` `group:` `alias:`; plain words keep its fuzzy ranking) *(since 2026-12-29: plain words rank by name and aliases — see* Tagging images in the viewer*)*; the rating card's **act search** (`name:` `alias:` `text:` = the description) and its **object picker** (`name:` `alias:`).

