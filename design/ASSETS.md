# Assets: Down With the Dead

Budget: $50 (up to $20 for design mockups; unspent mockup money returns to the pool). imagegen2 (gpt-image-2.6-flare) priced by token, as checked 2026-11-24 for knit-knack: $8 per million image input tokens, $30 per million image output tokens, $5 per million text input tokens. A medium 1024² image with one reference is about $0.06; estimates round up to $0.08. nanogen pro (gemini-3-pro-image) 1K/2K = $0.134.

## Mock pictures (for the shared design; reused as production references)

| ID | File | Tool | Prompt (short) | Tries | Est. cost |
|---|---|---|---|---|---|
| anchor-deuce | mockups/anchor-deuce.png (+ -32, palette.png) | imagegen2 medium | Deuce idle, dual pistols, brown jacket, quiff | 2 | $0.09 |
| mock-hero-{mags,whisper,kaboom,patch,nick,unit9,vesper} | mockups/mock-hero-*.png (+ -32) | imagegen2 + anchor | each hero idle, side view | 7 | $0.37 |
| mock-zombie-{shambler,runner,screamer,bloater,crawler,brute} | mockups/mock-zombie-*.png (+ -32 / -48) | imagegen2 + anchor | each zombie idle | 6 | $0.32 |
| mock-risen | mockups/mock-risen-32.png | code | risen Deuce by ramp shift | 1 | $0 |
| mock-nick | mockups/mock-nick.png (+ -64) | imagegen2, 2 refs | Nick portrait | 1 | $0.06 |
| mock-lineup | mockups/mock-lineup.png (+ -1x, -web) | code | all characters | 1 | $0 |
| mock-zone1..5 | mockups/mock-zone{n}.jpg (+ -480) | nanogen pro 16:9 | cutaway per zone | 7 | $0.94 |
| roof-hub | mockups/roof-hub.jpg (+ -600x270) | nanogen pro 21:9 | empty rooftop, radio, mast | 1 | $0.13 |

Running total: $1.92 (mockups). Notes: palette has 40 colours (added dark suit grey, olive, pale blue); mocks show real guns, not magenta, so weapon masks of base sprites are marked by hand; roof-hub radio display has a few text-like squiggles to paint out in production.

## Audio (done 2026-11-27)

Music: 6 tracks × 120 s + 2 stings (game/assets/audio/music/). Sound effects: 92 files incl. variants (audio/sfx/). Voice: 25 files, one premade voice per hero by role (audio/vo/). All in game/assets/audio/manifest.json, loudness evened, no clipping. Not yet heard by a person.

Cost: ElevenLabs credits 193,258 → 181,695 (≈11,560 used ≈ $4.20 real). At gamegen's flat estimate rates: music $3.68 + 97 sfx tries $11.64 + 24 voice $0.24 = $15.56. Budget is tracked at the flat rate (the cautious figure).

Running total (flat rates): mockups $1.92 + audio $15.56 = $17.48

## Scenery, props and UI (done 2026-11-27)

209 PNGs in game/assets/{tiles,items,bg,ui}, listed in game/assets/env-manifest.json: tiles for 5 zones, every named prop and two-state prop, weapons, radio monitor, skyline (2 layers), title, street-dawn, roof-hub, UI panel/buttons, 20 Workshop icons, app icon. nanogen 10 × $0.134 = $1.34; imagegen2 23 calls ≈ $1.27. **$2.61.** Notes: shared tiles across some zones (z3 vent = z2; z1/2/5 shaft = z4); palette flattens textures, so add warm room light as a code tint; door sprite drawn behind its frame.

Running total (flat rates): $20.09

## Characters (done 2026-11-27)

8 heroes (idle, run 4, shoot 2, kick 3, crouch-shoot 2, crawl 2 [not UNIT-9], special 2), 6 zombies (idle, walk 4, attack 2), 8 portraits, 7 risen sets in code. 167 imagegen2 images (via anim8gen) for 161 accepted frames and portraits, ≈ $0.063 per accepted frame. **$10.10.** Files: game/assets/sprites/ (+ manifest.json), game/assets/ui/portraits/. Contact sheets: .gamegen/candidates/chars/sheets/.

Running total (flat rates): $30.19 of $50

## Sound Check art (done 2026-11-27)

bg/sound-booth.png (nanogen, $0.134), items/soundcheck/boombox.png and target-zombie.png (imagegen2, $0.106), ui/soundcheck/ 16 pad icons (imagegen2, 2 sheets, $0.09; radio icon drawn in Pillow). **$0.33.**

Running total (flat rates): $30.52 of $60

## Remakes (2026-11-27)

tiles/zone1/wall-b (mid-value warm), ui/radio-monitor (now 128×96), items/zone4/escalator (114×88, fits a room), items/common/snack (12×10). **$0.19.** tiles/zone1/wall-c recoloured in Pillow (m5) down the palette's warm ramp to sit between wall-a and wall-b ($0).

Running total (flat rates): $30.71 of $60

## Fun pass (2026-11-27)

Two ElevenLabs sound effects (audiogen sfx, eleven_text_to_sound_v3, Creator plan, no credit needed), ~$0.12 each:
- sfx/hero-sting.mp3 (1.5 s): an 80s title hit (synth brass stab, gated-reverb snare, a whoosh). Plays under the hero shot at the start of each life and the Street Doors freeze-frame. The file is quiet (peak -13 dB), so it plays at vol 1.4.
- sfx/chain-sting.mp3 (0.6 s): a short rising synth arpeggio blip, played higher with each step of a kill chain.
Both are in the manifest and on the Sound Check's UI tab ("Hero shot", "Kill chain"). No new art: the hero card, banners, beacons, roof atmosphere and loadout bars are drawn in code. **$0.24.**

Running total (flat rates): $30.95 (fun pass 2 spent $0.24 of its $15)

## Signature takedowns (2026-11-27)

3-frame `takedown` animation per hero (wind-up, strike, follow-through; side view facing right, the zombie not drawn), made with anim8gen + imagegen2 (gpt-image-2.6-flare, medium, native alpha; raw 1024 mock first reference, anchor-deuce second) and the character pipeline unchanged (proc.py's `process` via `.gamegen/candidates/chars/td_proc.py`: brightness match, the hero's fixed mock factor and feet row 29, box downscale, quantise to the palette, magenta held item -> weapon ramp + mask, rim light). Frames are 40×32 (anchorX 20, like crawl), 10 fps, no loop. Files: game/assets/sprites/<hero>/takedown-0..2.png + .mask.png (Nick's masks are empty: bare fists), repacked into <hero>.png / <hero>.mask.png (new last row) and the `takedown` entry in sprites/manifest.json. anim8gen packages `dwtd-<hero>-takedown` all validate. Contact sheet: .gamegen/candidates/chars/sheets/takedown-4x.png. Image estimate from reported token usage (≈ $0.054–0.063 an image).

| ID | File | Tool | Prompt (short) | Tries | Est. cost |
|---|---|---|---|---|---|
| deuce takedown | sprites/deuce/takedown-0..2 | anim8gen/imagegen2 | flip (tuck), heel-drop axe kick, deep landing crouch; pistols magenta | 4 (landing retried: read as idle) | $0.22 |
| mags takedown | sprites/mags/takedown-0..2 | anim8gen/imagegen2 | pipe wrench raised overhead, clonk down, wrench back on shoulder; wrench magenta | 4 (follow-through retried: same as strike) | $0.25 |
| whisper takedown | sprites/whisper/takedown-0..2 | anim8gen/imagegen2 | pistol raised, butt-first chop, calm recover; pistol magenta | 4 (strike retried: read as aiming) | $0.25 |
| kaboom takedown | sprites/kaboom/takedown-0..2 | anim8gen/imagegen2 | rear back, hard-hat headbutt lunge, push hat up; launcher magenta | 3 | $0.19 |
| patch takedown | sprites/patch/takedown-0..2 | anim8gen/imagegen2 | paddles up, thrust forward, pull back; paddles magenta (no text) | 3 | $0.19 |
| nick takedown | sprites/nick/takedown-0..2 | anim8gen/imagegen2 | wind-up, haymaker, follow-through; bare fists, no mask | 3 | $0.19 |
| unit9 takedown | sprites/unit9/takedown-0..2 | anim8gen/imagegen2 | open clamp reach, clamp shut, twist down; emitter magenta | 4 (clamp retried: emitter stuck out like a gun) | $0.25 |
| vesper takedown | sprites/vesper/takedown-0..2 | anim8gen/imagegen2 | cape flare, lunge-bite, wipe lips; claws magenta | 3 | $0.19 |
| takedown-deuce | audio/sfx/takedown-deuce.mp3 (0.44 s) | audiogen sfx | flip whoosh + heavy heel thud | 1 | $0.12 |
| takedown-mags | audio/sfx/takedown-mags.mp3 (0.47 s) | audiogen sfx | steel pipe-wrench clonk | 1 | $0.12 |
| takedown-whisper | audio/sfx/takedown-whisper.mp3 (0.32 s) | audiogen sfx | soft gun-butt thock | 3 (t1 was a 0.4 s sustained noise) | $0.36 |
| takedown-kaboom | audio/sfx/takedown-kaboom.mp3 (0.38 s) | audiogen sfx | hard-hat helmet clunk | 1 | $0.12 |
| takedown-patch | audio/sfx/takedown-patch.mp3 (0.80 s) | audiogen sfx | defib charge whine + zap | 1 | $0.12 |
| takedown-nick | audio/sfx/takedown-nick.mp3 (0.38 s) | audiogen sfx | meaty bare-knuckle punch | 2 (t1 only 0.26 s) | $0.24 |
| takedown-unit9 | audio/sfx/takedown-unit9.mp3 (0.61 s) | audiogen sfx | servo whir + claw crunch + sparks | 1 | $0.12 |
| takedown-vesper | audio/sfx/takedown-vesper.mp3 (0.54 s) | audiogen sfx | wet bite + hiss | 1 | $0.12 |
| patch-clear | audio/vo/patch-clear.mp3 (0.84 s) | audiogen voice (eleven_v4, Patch's voice "Laura") | "[urgent, shouting] Clear!" | 1 | $0.01 |

Images: 28 imagegen2 images, $1.72. Audio: 11 sfx generations × $0.12 + 1 voice line = $1.33 (Creator plan, no credit line; actual ElevenLabs use about 210 credits). Sounds normalised like the rest (silence trimmed, -16 LUFS where peaks allow, peaks capped at -1.5 dBFS, 44.1 kHz stereo 128 kb/s mp3; script .gamegen/candidates/audio/td/norm.py) and listed in audio/manifest.json. **$3.05.**

Running total (flat rates): $34.00

## Overload effects (2026-11-27, request 30)

The person found the old Overload "a bubble". New direction: no round shapes; the fire bursts up into the ceiling and rolls sideways, and a floor-hugging blast wave replaces the ring. All frames are on the 1× grid, quantised to palette.png, hard alpha. Files: game/assets/fx/overload/ (+ manifest.json with sizes, anchors, per-frame ms). Contact sheet: .gamegen/candidates/overload/sheet-4x.png.

| ID | File | Tool | Prompt (short) | Tries | Est. cost |
|---|---|---|---|---|---|
| overload-blast a | blast-a-01..14 (144×96), blast-a-big-01..14 (208×96, Bigger Bang) | imagegen2 high, 12-frame sheet + 1 in-between edit (2 frames) | ragged burst into the ceiling, rolling fire, smoke and embers, cyan sparks | 2 | $0.16 |
| overload-blast b | blast-b-01..12, blast-b-big-01..12 (variant look) | imagegen2 high, 12-frame sheet | lopsided column, fire fills the room, heavier smoke | 1 | $0.08 |
| overload-wave | wave-01..07 (200×48, travels right, code mirrors) | imagegen2 high, 7-strip sheet | flat cyan-white blast streak, dust, debris | 1 | $0.08 |
| overload-charge | charge-01..04 (32×32 loop) | imagegen2 medium, 2×2 sheet, grid-sampled | jagged spark core with cyan arcs | 1 | $0.08 |
| overload-danger | bracket-left/right (8×6) | Pillow | hazard-striped floor brackets | — | $0 |
| sfx overload-charge (+ overload-charge-loop) | audio/sfx/overload-charge.mp3 (1.6 s crescendo), overload-charge-loop.mp3 (2 s native loop) | audiogen sfx | rising electric whine; sustained overcharge hum | 2 + 1 | $0.36 |
| sfx overload-scan | audio/sfx/overload-scan.mp3 (1.0 s) | audiogen sfx | bright sweeping sonar pulse | 1 | $0.12 |
| sfx overload-blast-big | audio/sfx/overload-blast-big.mp3 (3.2 s) | audiogen sfx | colossal boom, sub drop, debris, rumble | 2 | $0.24 |

imagegen2 used about $0.22 of tokens; the table uses the flat $0.08 an image. **$1.12.** The old overload-blast and overload-whine are kept, and the audio manifest lists the 4 new sounds.

Running total (flat rates): $32.07

## Running total after takedowns and Overload effects (reconciled)

$30.95 + takedowns $3.05 + Overload effects $1.12 = **$35.12 of $70** (flat rates).
