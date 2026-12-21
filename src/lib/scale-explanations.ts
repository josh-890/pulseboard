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
    what: "How freely the pose presents her private parts (pussy and anus together) — the result in the picture, not her intent.",
    not: "Her effort for it is M; how much of the structure is seen is VP / VA; the closeness of the lens is the per-photo Details delta.",
    levels: [
      "Not in view.",
      "Hinted: in the frame but covered — hand, hair, closed thighs, shadow, from the side. One knows it is there.",
      "Incidental: visible, but the pose does not aim at it — standing frontal, walking, sitting normally.",
      "Shown: clearly in view, the pose lets it be seen — sitting with legs open, kneeling, from behind between the thighs.",
      "Laid open: nothing hides it, the region is the centre of the picture — legs wide or pulled back, bent over.",
      "Maximal display: the pose aims at it and is pushed to its limit — legs over the head, both regions free at once, spread as far as it goes.",
    ],
  },
  VP: {
    what: "Pussy — a detail grade: how much of its structure one sees, however it comes about (pose, pull or hands).",
    not: "Levels 2–3 are judged by the outer labia, which the pose moves the same way for everyone — her anatomy (labia form) is not valued. How the sight is reached (fingers helping, pull, something inside) is U.",
    levels: [
      "Not in view.",
      "Natural: as her anatomy shows it at rest — a closed slit, or long inner labia as they hang.",
      "Apart: the pose opens the outer labia slightly; what lies between comes into view.",
      "Gaping: the pose opens the outer labia wide (\"yawning\"); the inner labia lie free, untouched.",
      "Parted: the inner labia themselves apart — by pose, pull or fingers.",
      "Pink: vestibule, introitus, clitoral glans, urethra visible.",
      "Entrance open: the introitus itself open, a small opening.",
      "Inside: one sees the walls.",
      "Depth: into the canal, the vault.",
      "Cervix: to the far end — deep gaping.",
    ],
  },
  VA: {
    what: "Anus — a detail grade: how much of it one sees, however it comes about (pose, pull or hands).",
    not: "Levels 2–3 are judged by the cheeks. Merely seen is no taboo — T only when the anus is the theme or an act happens at it. How the sight is reached (fingers, pull) is U.",
    levels: [
      "Not in view.",
      "Natural: hinted in the cleft, the cheeks together.",
      "Apart: the cheeks open, the rosette in view, closed.",
      "Spread: the pose opens the cheeks wide; the rosette lies fully free, untouched.",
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
  U: {
    what: "Strain — the load on the tissue, whatever causes it: from outside (fingers holding open, pull, clamps, weight) or from inside (something enters). VP / VA say what is seen; how it is reached is U.",
    not: "The pose alone is no strain (legs wide, bent over: U 0). Her effort for it is M — holding herself open is M 2 and U 1–2 at once. Gaping as a sight counts once, in VP / VA.",
    levels: [
      "None: the pose alone — no hand pulls at the region, nothing enters.",
      "Light: fingers hold open or help a little, a light pull, the tissue stays relaxed. Or a finger / toy at or just in the opening — playing.",
      "Clear: pulled clearly, the skin around visibly taut. Or something of normal size in her — finger, toy, penis; the mouth too.",
      "Stretched: strong pull, clamps, weight — stretch marks, reddened, swollen. Or from inside beyond normal: large, deep, several fingers, a closed instrument.",
      "At the limit: pulled as far as it goes. Or a fist, something very large, two in one opening, deepthroat, an opened speculum (made to open to the limit).",
      "Harmed: prolapse, injury, lasting marks.",
    ],
  },
  F: {
    what: "Body function — a switch: a body function of hers is shown.",
    not: "Goes with any level of E. Someone else's fluid on or in her is G × X.",
    levels: ["None.", "Shown: she urinates, squirts."],
  },
  T: {
    what: "Taboo — a taboo broken at her anus: the anus is the theme of the picture (your judgment), or an act happens at it (touched, licked, penetrated, anal sex).",
    not: "Merely seen — a photo from behind where the anus is just in it — is VA only, no T.",
    levels: ["None.", "At her anus."],
  },
  R: {
    what: "Real reaction — how much of her real inside shows through the role.",
    not: "The played role or vibe is H; real suffering (fear, pain, unwillingness) is S, W, A. Nervous and aroused at once: the highest counts.",
    levels: [
      "In role: the expression fits the scene or is played — nothing real to read.",
      "Real feeling: nervous, shy, embarrassed, giggling — she really experiences the situation.",
      "Visibly aroused: real arousal shows — flushed skin, wetness, swelling.",
      "Orgasm.",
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
  H: {
    what: "Attitude — the role or vibe of the scene, one per photo (the dominant one). No order: the weights come from your placements.",
    not: "What is really felt is R (real shyness is R 1, not innocent).",
    levels: [
      "Neutral: no marked attitude — simply naked or posing.",
      "Seductive: seduces, aims at the viewer.",
      "Playful: plays, fools around, a light tone.",
      "Experimenting: tries something new on herself, feels her way.",
      "Naughty: cheeky, saucy, with a wink — also proud in a light way.",
      "Nasty: crude, shameless, emphatically dirty — also proud and defiant.",
      "Innocent: plays the good girl — a role.",
      "Sensual: tender, dreamy, with herself — not aimed at the viewer.",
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
