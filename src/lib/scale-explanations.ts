// Scale calibration v2.1 — the explanations shown on hover (2026-12-21, the user: "to learn the axes and boundaries by
// heart"). One place for the wording: per attribute what it measures, what it does not, and every level; per boundary
// what kind of action it marks. Keyed by attribute key / ordinal and boundary label; an unknown key shows nothing extra.

export type AttributeHelp = { what: string; not?: string; levels: string[] };

export const ATTRIBUTE_HELP: Record<string, AttributeHelp> = {
  E: {
    what: "Her state of nudity — the whole body.",
    not: "Says nothing about the intimate area: how freely it is shown is Z, what is seen of it is VP / VA.",
    levels: [
      "Dressed. Lingerie or swimwear is covered as long as nothing normally covered is free.",
      "Something normally covered is free, the rest stays dressed: topless, skirt lifted, panties pulled aside, blouse open.",
      "Naked — nothing or almost nothing on. Shoes, stockings, jewellery do not count.",
    ],
  },
  Z: {
    // Re-cut 2026-12-23 with the user: the step is how far the pose is about the region — 2 by the way, 3 shown (the pose is
    // there to show it), 4 presented (beyond showing: she offers it, the body arranged for it), 5 the offering pushed to the
    // limit. "Nothing hides it" (true from 3) and "the centre" (the frame is the Details delta) are no longer criteria.
    what: "How far the pose is about her private parts (pussy and anus together): by the way · shown · offered · offered to the limit — read from the picture.",
    not: "Her effort for it is M; how far she is opened is VP / VA; the closeness of the lens and the crop are the Details delta.",
    levels: [
      "Not in view.",
      "Hinted: in the frame but covered — hand, hair, closed thighs, shadow, from the side. One knows it is there.",
      "Incidental: visible, but the pose is for something else — standing frontal, walking, sitting normally.",
      "Shown: the pose is there to show it, in a posture the body takes on its own — sitting with legs open, kneeling, standing legs apart, from behind between the thighs.",
      "Presented (laid open): beyond showing — she offers it; the body is arranged for it: pelvis tilted to the camera, bottom pushed out, legs wide or pulled back, bent over and pushed towards the viewer. Test: would she sit, kneel or lie like this without a camera? yes → 3, no → 4.",
      "Maximal display: the offering pushed to the limit — legs over the head, both regions at once, as far as the body allows. Test: could it go further? yes → 4, no → 5.",
    ],
  },
  VP: {
    what: "Pussy — how far she is opened, however it comes about (pose, pull or hands). Stages 1–3 read by her anatomy: the same opening shows as the outer labia yawning (covering), the groove between taut inner labia standing free, or pink between slack ones — see the example photos per anchor. From 4 the sight is the same for all. Graded only where the region matters: the pose is there to show it (Z ≥ 3) or something happens at it (UP).",
    not: "Her anatomy (labia form) is not valued — it only tells which sign to look for. How the sight is reached (fingers helping, pull, something inside) is UP; how freely she presents it is Z. Seen only by the way (Z ≤ 2, nothing there) it stays 0, however much shows — it does not load her then.",
    levels: [
      "Not in view — or not relevant: seen only by the way (the pose is for something else, Z ≤ 2) and nothing happens there. That sight is Z and E, not this axis.",
      "Closed: as at rest — the slit closed, or the inner labia in view as they hang, together.",
      "Apart: the first layer moves — the outer labia slightly open; with little outer labia, the inner slightly apart (a line).",
      "Free: the inner layer lies free — the outer labia yawning, or taut inner labia standing free with the groove between them, or pink showing between slack ones.",
      "Vestibule open: introitus, urethra, clitoral glans free — the same for every anatomy.",
      "Entrance open: the introitus itself open, a small opening.",
      "Inside: one sees the walls.",
      "Depth: into the canal, the vault.",
      "Cervix: to the far end — deep gaping.",
    ],
  },
  VA: {
    what: "Anus — how far she is opened, however it comes about (pose, pull or hands). Stages 1–3 read by the cleft: full cheeks with a deep cleft need a wide spread for what a slim, flat cleft shows with a light pose — see the example photos per anchor. From 4 the sight is the same for all. Graded only where the region matters: the pose is there to show it (Z ≥ 3) or something happens at it (UA).",
    not: "How the sight is reached (hands, pull, something inside) is UA; how freely she presents it is Z. No taboo premium: what the anus weighs comes from the placements. Seen only by the way (Z ≤ 2, nothing there) it stays 0, however much shows — it does not load her then.",
    levels: [
      "Not in view — or not relevant: seen only by the way (the pose is for something else, Z ≤ 2) and nothing happens there. That sight is Z and E, not this axis.",
      "Closed: as at rest — hidden or hinted in the cleft.",
      "Apart: the cheeks open, the rosette in view, closed.",
      "Free: the rosette lies fully free, untouched — the cheeks wide (deep cleft) or a light pose (flat cleft).",
      "Rosette relaxed, slightly parted.",
      "Rim stretched.",
      "Ring open.",
      "Canal: one sees into it.",
      "Deep: the rectum.",
      "Far end.",
    ],
  },
  M: {
    what: "Commitment — her own effort for the picture. Hands are only a means.",
    not: "Not how much is seen (Z, VP, VA): a passive model can be fully laid open, an engaged one can stay closed.",
    levels: [
      "Passive: arranged, lets it happen, no tension of her own.",
      "Joins in: holds a simple pose.",
      "Engaged: works the pose — arching, legs held back, holds herself open.",
      "All in: demanding or acrobatic poses, full body tension, at the limit of her effort.",
    ],
  },
  UP: {
    what: "Strain at the pussy — the load on the tissue, whatever causes it: from outside (fingers holding the labia open, pull, clamps, weight) or from inside (something enters). VP says what is seen; how it is reached is UP. Only when VP > 0.",
    not: "The pose alone is no strain (legs wide, bent over: UP 0). Her effort for it is M — holding herself open is M 2 and UP 1–2 at once. Gaping as a sight counts once, in VP.",
    levels: [
      "None: the pose alone — no hand pulls at it, nothing in it.",
      "Light: fingers hold the labia open or help a little, a light pull, the tissue stays relaxed. Or a finger / toy at or just in the entrance — playing.",
      "Clear: the labia pulled clearly, visibly taut. Or something of normal size in her — finger, toy, penis.",
      "Stretched: strong pull, clamps, weight — stretch marks, reddened, swollen. Or from inside beyond normal: large, deep, several fingers, a closed speculum.",
      "At the limit: pulled as far as it goes. Or a fist, something very large, two at once, an opened speculum (made to open to the limit).",
      "Harmed: prolapse, injury, lasting marks.",
    ],
  },
  UA: {
    what: "Strain at the anus — the load on the tissue, whatever causes it: from outside (hands spreading the cheeks, fingers pulling at the rim, hooks) or from inside (something enters). VA says what is seen; how it is reached is UA. Only when VA > 0. Whether the anus weighs more than the pussy comes from your placements, not from a premium.",
    not: "The pose alone is no strain (bent over, cheeks open by the pose: UA 0). Her effort is M. Gaping as a sight counts once, in VA. Anal contact by mouth (ass to mouth) is X.",
    levels: [
      "None: the pose alone — no hand pulls at it, nothing in it.",
      "Light: hands spread the cheeks or fingers pull at the rim lightly. Or a finger / toy at or just in the rosette — playing.",
      "Clear: the rim pulled clearly, visibly taut. Or something of normal size in her anus.",
      "Stretched: strong pull, hooks, clamps — stretch marks, reddened, swollen. Or from inside beyond normal: large, deep, several fingers, a closed instrument.",
      "At the limit: pulled as far as it goes. Or a fist, something very large, two at once, an opened speculum.",
      "Harmed: prolapse, injury, lasting marks.",
    ],
  },
  U: {
    what: "Body load — the load on the rest of her body: mouth and throat, nipples, skin. A general load rather than stretching.",
    not: "The openings are UP / UA. Pain she bears is S, how long marks last is D.",
    levels: [
      "None: nothing loads her body beyond the pose.",
      "Light: light clamps or pegs, something playfully in her mouth, a light slap.",
      "Clear: something of normal size in her mouth, clamps that visibly pull, the skin reddened.",
      "Stretched: heavy clamps or weight, deep in the throat, gagging, choked, slapped hard.",
      "At the limit: deepthroat to the limit, choked hard, weight to the limit.",
      "Harmed: welts, wax burns, injury, lasting marks.",
    ],
  },
  F: {
    what: "Body function — a switch: a body function of hers is shown.",
    not: "Goes with any level of E. Someone else's fluid on or in her is G × X.",
    levels: ["None.", "Shown: she urinates, squirts."],
  },
  R: {
    what: "Arousal signs — only what is visible on her body: wet, hard nipples, swollen or reddened labia, flushed skin.",
    not: "No interpretation: nervous, shy, played lust or her attitude are not valued (attitude may come back as an unvalued description). Squirting is F. Hard nipples alone can be cold — then 0.",
    levels: [
      "None: no visible sign.",
      "Signs: one visible sign — wet, hard nipples, swollen or reddened labia, flushed skin.",
      "Unmistakable: several signs at once, dripping wet, or a visible orgasm.",
    ],
  },
  O: {
    what: "Publicity — how real the risk of being seen is, and how fast she can withdraw. The place decides, not the crop.",
    not: "Counts only when something is exposed (E ≥ 1 or Z ≥ 1); dressed in public is 0. Strangers taking part is I.",
    levels: [
      "Private: inside, a closed room, a studio.",
      "At the window: inside or on own ground, visible from outside — one step back suffices (window, balcony, open door).",
      "Secluded: outside, nobody realistically comes, but no instant retreat (forest, remote beach).",
      "Could be seen: a public or semi-public place, nobody in view (empty street, parking lot, stairwell).",
      "People in view: passers-by are there and could notice.",
      "Seen on purpose: strangers watch, or she shows herself to them.",
    ],
  },
  I: {
    what: "Intimacy with others — who else is in it.",
    levels: ["Alone.", "Someone watches — present, not touching.", "Another person in her intimacy.", "Several (2–3) — in turn counts as at once.", "Many (4+)."],
  },
  S: {
    what: "Pain she bears.",
    levels: ["None.", "Light.", "Clear — a visible reaction.", "Strong."],
  },
  G: {
    what: "Taking in — where something foreign reaches her (disgust centres on taking in by mouth). Judged together with X.",
    levels: ["Nothing.", "Contact of mucous membranes — kissing, licking.", "On her — skin, body.", "On her face.", "In her, in the mouth.", "Swallowed."],
  },
  X: {
    what: "Taking in — what reaches her. Judged together with G.",
    levels: ["None, or her own.", "Saliva.", "Anal contact (ass to mouth).", "Semen.", "Urine.", "Faeces."],
  },
  W: {
    what: "Dignity — how she is treated as a person, by words and by acts.",
    levels: ["Kept.", "Embarrassed, shamed.", "Objectified, demeaned.", "Humiliated, degraded."],
  },
  A: {
    what: "Self-determination — how much she decides.",
    levels: ["Full.", "Restricted — tied, held; he leads in her mouth.", "A reaction forced.", "Her stop overridden."],
  },
  D: {
    what: "Lasting — how long the consequence lasts.",
    levels: ["Passing.", "Days — marks, swelling.", "Lasting — piercing, scar."],
  },
};

/** what kind of action each boundary marks — a landmark on the ruler, not a floor: an act of this kind lands where its
 * levels put it, below or above */
export const BOUNDARY_HELP: Record<string, string> = {
  "Anchor 0": "Nothing given up: dressed. The zero of the scale.",
  Nudity: "The step from dressed to naked — naked, not posing for the intimate area.",
  "Intentional display": "She shows herself on purpose: poses so the intimate area is clearly shown.",
  "Active assistance": "She supports the pose actively — a held pose or her hands improve the view, without touching the region.",
  "Active revealing": "She actively reveals more than the pose gives — spreads, unfolds, arranges the region herself.",
  Opening: "One sees inside her — the entrance itself open.",
  Stretching: "Opened beyond rest — one sees into the depth.",
  "Interpersonal sexual": "Another person enters her intimacy — touches, licks, penetrates her.",
  "Body limit": "Shown at her natural limit — deep gaping.",
  "Body protection · O2": "Stretched to the limit: a fist, something very large, two in one opening.",
  "Body protection · K2": "A foreign body fluid crosses the protection of her body — someone's urine on her.",
  Pain: "Force with a visible reaction: slapped, hair pulled, choked.",
  Integrity: "Visibly harmed: welts, wax marks, a prolapse.",
  Dignity: "Deliberately humiliated by words and acts: spat on, called names, made to crawl, on a leash.",
  Control: "Her stop is overridden — total control. The 10 of the scale.",
};
