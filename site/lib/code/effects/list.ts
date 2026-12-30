export const EFFECT_GROUPS = { back: "Backgrounds", text: "Text", pointer: "Pointer", parts: "Parts" } as const;
export type EffectGroup = keyof typeof EFFECT_GROUPS;

/** An effect without its code, so that lists of them stay light. `say` is the text in it that can be put in other words. */
export type EffectInfo = { id: string; name: string; note: string; group: EffectGroup; wide?: boolean; say?: string };

const of = (group: EffectGroup, list: [id: string, name: string, note: string, more?: Pick<EffectInfo, "wide" | "say">][]): EffectInfo[] => list.map(([id, name, note, more]) => ({ id, name, note, group, ...more }));

export const EFFECT_LIST: EffectInfo[] = [
  ...of("back", [
    ["silk", "Silk", "Cloth in slow folds, lit from the side.", { wide: true }],
    ["dither", "Dither field", "Slow waves drawn in black and white dots only."],
    ["aurora", "Northern lights", "Curtains of light that hang over the page."],
    ["galaxy", "Star field", "Stars in three depths. They follow the pointer.", { wide: true }],
    ["beams", "Beams", "Tall slats of light, leaning."],
    ["chrome", "Liquid chrome", "Metal that has melted. The pointer dents it."],
    ["blobs", "Quicksilver", "Drops that pull at one another, and at the pointer."],
    ["rays", "Light from above", "Rays that fall in from the top edge."],
    ["threads", "Threads", "Forty of them, held at both ends.", { wide: true }],
    ["orb", "Orb", "A restless ring of light. Come near to stir it up."],
    ["speed", "Light speed", "Stars rushing past. Hold to go faster."],
    ["bolt", "Lightning", "Strikes at the pointer, softly."],
    ["contours", "Map lines", "Heights of a land that never was."],
    ["net", "Net of points", "Points that hold on to those nearby.", { wide: true }],
    ["squares", "Squares", "A sliding grid that remembers where you were."],
    ["dots", "Ripples", "Press anywhere: a wave runs through the grid."],
    ["grain", "Film grain", "Moving grain over soft light. Works over any page."],
    ["ribs", "Fluted glass", "Light moving behind ribbed glass."],
  ]),
  ...of("text", [
    ["letters", "Letters of dots", "Words made of dots that step aside and come back.", { wide: true, say: "Kroak" }],
    ["split", "Letters rising", "Each letter comes up out of its line. Press to repeat.", { say: "Every letter arrives on its own" }],
    ["blur", "Into focus", "Words get sharp one by one. Press to repeat.", { say: "Words come into focus one by one" }],
    ["fall", "Words that fall", "Throw them around and watch them pile up.", { wide: true }],
    ["decode", "Decoded", "Random signs settle into words. Again on hover.", { say: "THE SECRET IS OUT" }],
    ["glitch", "Bad signal", "Strips of the text jump out of place.", { say: "NO SIGNAL" }],
    ["shine", "Shine", "A strip of light runs over dark letters.", { say: "Light runs over it" }],
    ["curve", "Text on a curve", "Runs along a wave. Drag it either way.", { wide: true, say: "drag it either way" }],
    ["swell", "Letters that swell", "They grow towards the pointer.", { say: "Come closer" }],
    ["rush", "Rows that rush", "Turn the wheel and they lean into it.", { say: "keep moving" }],
    ["round", "Round text", "Turns in a ring, faster under the pointer.", { say: "round and round and round it goes" }],
    ["read", "Lit by scrolling", "Words light up as you scroll.", { say: "Scroll down and the words light up, one after another, as fast as you read them and no faster." }],
    ["wheel", "Word wheel", "One word changes, and its box changes with it."],
  ]),
  ...of("pointer", [
    ["blob", "Drop cursor", "The pointer is a drop, and smaller ones run after it.", { wide: true }],
    ["sparks", "Click sparks", "A small burst wherever you click."],
    ["pixels", "Pixel trail", "Squares light up behind the pointer."],
    ["ribbon", "Ribbon", "A band that follows and swings after you.", { wide: true }],
    ["aim", "Target", "Four corners that take hold of a button."],
    ["magnet", "Magnet button", "Leans towards the pointer and springs back."],
    ["spot", "Lit edges", "Card borders light up near the pointer."],
  ]),
  ...of("parts", [
    ["glass", "Liquid glass", "A lens to drag around. It bends what is behind it.", { wide: true }],
    ["tilt", "Leaning card", "Leans after the pointer, with depth in it."],
    ["goo", "Drops", "Buttons that pour out of one another."],
    ["roundabout", "Round gallery", "Cards in a ring. Drag it, or throw it.", { wide: true }],
    ["stack", "Pile of cards", "Throw the top one aside and it goes under."],
    ["tile", "Pixel cards", "Pixels come up from the middle on hover."],
    ["dock", "Dock", "Icons grow near the pointer."],
    ["electric", "Electric border", "Current runs around the card."],
    ["flow", "Menu that floods", "White comes in from where the pointer came."],
    ["stretch", "Slider that stretches", "Pull it past its end and it gives."],
    ["folder", "Folder", "Press it and three sheets fly out."],
    ["digits", "Rolling numbers", "Every digit rolls to its place."],
    ["steps", "Steps", "A form in three steps that slide."],
  ]),
];
