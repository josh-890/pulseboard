# ADR-0044: Rating as a scene description — sentences and interpretations, acts derived

- **Status:** Accepted, live since 2026-12-15 (model "description" on xpulse and pulse)
- **Date:** 2026-12-13 … 2026-12-15
- **Refines:** ADR-0036 (intensity: spheres, strands, the value engine)
- **Plan:** `~/.claude/plans/be-my-senior-software-parallel-stallman.md` (every decision, slice by slice)

## Context

Rating in the spheres model meant picking a strand and a step per act, then modifiers, sides, objects and sentences
around it. The user thinks of a photo as *who does what with what at whose body part*. Two problems kept coming back:
- the same observation landed on different steps (an insert with lust was O1 once and St4 the next time);
- every catalogue restructure needed a hand migration of the acts, because the act was the stored fact.

A deep comparison (node editors, sociograms, grappling maps, body maps, scene graphs such as Visual Genome and SGDraw,
annotation tools such as brat, Label Studio and Prodigy, OWL inverse properties) and a read-only test bench on the 450
rated xpulse acts (81 → 85% identical, the rest named gaps) led to the model below.

## Decision

**The description of a photo is the rating; strand, step and value are derived from it.**

1. **Sentences** port → port: *who · with what (means port, object, size) · does (verb) · to whom · where (port)*,
   plus leads (●), depth (barely inside · significant · maxed out), grade (show D1–D9, insert O1–O3), fluid, result,
   ways, extras. Direction is anatomical (what enters or touches → the receiving port); a verb told from the other side
   (suck, ride, sit on) is stored in its canonical form with the ends swapped (inverse verbs).
2. **Ports** are the catalogue's sites per sex (~22 woman, 9 man): closeness (none · intimate · genital), opening,
   depth reach, fluids, what they take (receiving, with points) and do (as a means). Objects are never ports.
3. **Families** group the verbs; each follows one **rule** of the code: show · contact (Caressing by closeness, play,
   Oral) · insert · manipulate (On the body) · fluid · audience · control · none.
4. **Interpretations hang on the person**, not on the sentence: aroused (+0.5 on show, caressing, on the body,
   openings), mood, abuse frame, person marks (ass to mouth, orgasm, resists …). Verbs and marks may **bring a minimum
   abuse frame** (tie → C0, slap → B1, leash → P1); her frame is the highest of set and brought, ranked by the frame
   value — each power gradient pays once.
5. **Photo properties:** focus, Exposure × Details, public.
6. **Szenen** split a session by hand (every photo in Szene 1 unless moved); a Szene carries frames (present / absent,
   public, played roles, moods, marks) and its own description whose "sits" sentences are suggested onto its photos.
   Cascade session → Szene → photo.
7. **Storage:** `PhotoDescription` (+ `DescriptionPerson`, `DescriptionSentence`) is the source; the derived acts are
   written as `PhotoAct` rows with `descriptionId` — a cache every reader (filters, set cards, Atlas, person tab)
   reads unchanged. A catalogue change that alters the derivation marks descriptions stale (banner, before → after,
   re-derive).
8. **Names and templates:** a sentence is titled by the most specific **name** pattern (Blowjob, Presenting anus …);
   a photo's **pose** is read from its posture tags. Multi-sentence **templates** (the presets' successor, with
   placeholders W1 / M1) are inserted from the search line and serve as **references** for calibration (value now vs
   target, drift; Settings › References and the Atlas Spheres map).
9. **Editor:** the description editor in the lightbox (`a`): the search line on top, the suggestion from the previous
   described photo of the Szene, ⏎ = save + next, marking (m) and transfer to marked photos, a live Derived list; the
   same editor in Szene mode and template mode. Node view (React Flow) and keyboard shorthand come later.

## Consequences

- Values are recomputed from facts after any catalogue restructure — no hand migration of acts.
- The Stimulation ladder is gone: its St1–St3 are the strand **Caressing**, St4 became the interpretation *aroused*.
- Bondage / Pain signs, the Location and Bondage extras, "Man present" and "Several partners in turn" retired into
  sentences, frames and marks; the Own family dissolved into marks.
- The old presets are frozen (the description model hides them); descriptions and acts link `DescriptionTemplate`.
  Deleting the presets, the old card's preset parts and the 196 `ContributionAct` rows is a later step ("retire the
  old models").
- Two migrations of real data were needed once (S3 on the switch day: 406 identical, 23 intended, 37 dropped and
  tagged *to-re-rate*); afterwards no act value moved in any slice.

## Addendum 2026-12-16 — the node view (S6)

The description gets a second projection beside the sentence list: blocks and lines (Simulink as the model, the user's
sketch). Decided with the user:

- A person is a **block**; its ports sit on a **fixed side** per port (`IntensitySite.side`, catalogue Ports tab):
  receiving left, giving right, dual at the bottom (start: Hand, Feet right; Penis bottom; the rest left). A line may
  attach at any port whatever its side.
- What she shows and her personal blocks are **rows inside** her block; flags (aroused) and badges (mood, abuse, marks,
  pose) in its header; the derived acts as its **status line**.
- A sentence between ports is a **line with the verb as a small block** on it; port modifiers at its ends (size, object
  at the giving port; depth, extras at the receiving one), connection modifiers on the verb block. A self-act is a loop.
- A block that spans people is a **masked block** (one node with its parameters); double-click / Tab dives in, Esc back.
- The lightbox becomes **Panel │ Blocks │ Photo** (key g); the panel is the **Property Editor** of the selection.
- Editing: drag port → port (only compatible ports light up, then the verbs possible), properties in the Property Editor.
- The layout is **automatic and never stored** — the view is a pure function of the description (`toGraph` in
  `description-graph.ts`); suggestions and transfers stay coordinate-free.
