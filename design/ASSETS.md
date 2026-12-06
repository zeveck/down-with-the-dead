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

## Arsenal (2026-11-27, requests 41–42)

Art for the 24 found weapons (with the review's swaps: pizza-cutter, tennis-cannon, super-soaker, fire-hose replace riot-shotgun, bouncer, prototype-ray, tesla-gun). Weapons were generated as sheets (side view, pointing right, the anchor + existing weapon sprites + sheet A as references), cut, the source outline peeled, box-downscaled to a fixed width per weapon, flattened with per-weapon k-means then mapped to palette.png (no weapon ramp; per-weapon exclusions keep oranges orange and gold gold), hard alpha, new 1-px shadow outline. Pickup = icon + 1-px tier outline. Files: game/assets/items/weapons/arsenal/ (<id>-icon/-pickup/-held.png, boombox-prop.png, fx/) + manifest.json (names ≤12 chars, sizes, hand, handFront for two-handed, muzzle, tier, melee flag, fx frames/fps). Contact sheet: .gamegen/candidates/arsenal/sheet-4x.png. Scripts: .gamegen/candidates/arsenal/{cutall,proc,fxproc,sawrev,handpix,finalize,sheet}.py.

| ID | File(s) | Tool | Prompt (short) | Tries | Est. cost |
|---|---|---|---|---|---|
| sheet A | fire-axe, golf-driver, staple-gun, leaf-blower, extinguisher, cork-cannon | imagegen2 medium 1536×1024 | six found weapons, side view pointing right, chunky pixels, dark outline | 1 | $0.08 |
| sheet B1 | flare-gun, bowling-launcher, acid-squirter, freeze-ray | imagegen2 medium | toy-like cartoon props (4) | 1 (+4 refused, free) | $0.08 |
| sheet D | gravity-grenade, chainsaw, saxophone (held), mini-gun, one-liner (+ spare boombox) | imagegen2 medium | six items incl. gold handgun, boombox, sideways sax | 1 | $0.08 |
| sheet E | pizza-cutter, tennis-cannon, super-soaker, fire-hose, boombox, saxophone (icon) | imagegen2 medium | replacement weapons + J-shaped sax + boombox | 1 | $0.08 |
| sheet F | sawed-off, big-iron, crossbow, harpoon-gun | nanogen pro 1K, magenta key, sheets A/D/B1 as refs | four weapons imagegen2's safety filter refused ("illicit") | 1 | $0.13 |
| fx chainsaw | (reference only) chainsaw-rev-1..3 built on chainsaw-held in Pillow: chain shimmer, jolt, exhaust, tip sparks (30×16) | imagegen2 high + Pillow | 3-frame rev; generated frames didn't match the held sprite's proportions so the rev is drawn on it | 1 | $0.08 |
| fx boombox | (reference only) boombox-prop (20×15) and boombox-blare-1..3 hand-pixelled in Pillow | imagegen2 high + Pillow | speakers pumping; 16-px downscale was mush | 1 | $0.08 |
| fx ice + bowling | freeze-shatter-1..4 (24×24, generated); bowling-ball-1..4 (10×10, Pillow; generated ball lost its purple) | imagegen2 high | ice block shattering; ball rolling | 1 | $0.08 |
| sfx arsenal-<id> ×24 | audio/sfx/arsenal-<id>.mp3 (0.3–1.5 s) | audiogen sfx (influence 0.5) | one fire/use sound per weapon | 24 + 2 retries (big-iron, super-soaker too weak) | $3.12 |
| sfx dropped weapons | riot-shotgun, bouncer, prototype-ray, tesla-gun (not installed) | audiogen sfx | made before the review swap | 4 | $0.48 |
| sfx extras | arsenal-minigun-spin, arsenal-chainsaw-loop (native 2 s loop), arsenal-pickup-rare, arsenal-pickup-legendary, arsenal-empty-drop | audiogen sfx | spin-up, steady chainsaw, sparkly stingers, click + clatter | 5 + 1 retry (empty-drop clatter too faint) | $0.72 |
| arsenal-boombox-blare | audio/sfx/arsenal-boombox-blare.mp3 (3.0 s) | audiogen music (8 s take, first 3 s + 0.25 s fade) | original 80s synth-funk groove, instrumental | 2 (3 s take was one hit and a decay) | $0.06 |

Images: 7 imagegen2 × $0.08 + 1 nanogen pro $0.13 = $0.69; 5 imagegen2 refusals cost nothing. Audio: 36 sfx × $0.12 + ~11 s music = $4.38. All 30 sounds normalised like the rest (norm.py: trim, -16 LUFS where peaks allow, -1.5 dBFS cap; the loop -20 LUFS untrimmed) and listed in audio/manifest.json with suggested volumes. **$5.07.**

Running total (flat rates): $35.12 + $5.07 = **$40.19**

## Run cycles (2026-11-27, request: "improve the hero's walk graphics")

The 4-frame run (10 fps) read as a two-pose shuffle at 32 px: both contact frames looked the same, there were no down/up beats, the head height jumped irregularly, and the planted foot travelled ~18 px a frame against the floor's 9 (feet slid). Every hero now has an **8-frame run** (contact, down, passing, up × 2 legs) at **12 fps**: the planted toe moves ~7 px a frame, which matches RUN = 90 px/s. Frames 0/2/4/6 are the old accepted raws (unchanged identity); 1/3/5/7 are new imagegen2 in-between edits (raw 1024 mock first, then the frame before and after as references). Same pipeline as every hero sprite (fixed per-character scale from the mock, feet row 29, brightness match, box downscale, palette.png quantise, rim light, magenta weapon mask). The up frames are lifted 1-3 px off the feet row (new `dy` option in proc.py), so the head bobs low on down, high on passing/up. Files: game/assets/sprites/<hero>/run-0..7.png (+ .mask.png), repacked <hero>.png/.mask.png (only the run row changed); risen-<hero>/run-0..7.png from risen_all.py (risen `attack` lunge now = run frame 4). Manifest: only the heroes' and risen `run` (+ risen `attack`) entries were rewritten. Packages: .anim8gen/runs/dwtd-<hero>-run8 (validation passed). Review: .gamegen/candidates/chars/sheets/run8-<hero>-4x.png, run-before-after-<hero>.gif. Old frames kept in .gamegen/candidates/chars/run4-backup/.

| ID | File | Tool | Prompt (short) | Tries | Est. cost |
|---|---|---|---|---|---|
| run deuce | deuce/run-0..7 | imagegen2 medium, edits | down / up in-betweens of the old run | 4 | $0.28 |
| run mags | mags/run-0..7 | imagegen2 medium, edits | same | 4 | $0.32 |
| run whisper | whisper/run-0..7 | imagegen2 medium, edits | same; down ×2 and up-left redone (crouch too deep) | 7 | $0.56 |
| run kaboom | kaboom/run-0..7 | imagegen2 medium, edits | same | 4 | $0.32 |
| run patch | patch/run-0..7 | imagegen2 medium, edits | same | 4 | $0.32 |
| run nick | nick/run-0..7 | imagegen2 medium, edits | same; both down frames redone (crouch too deep) | 6 | $0.48 |
| run unit9 | unit9/run-0..7 | imagegen2 medium, edits | same; down-left redone | 5 | $0.40 |
| run vesper | vesper/run-0..7 | imagegen2 medium, edits | same | 4 | $0.32 |
| risen runs | risen-<hero>/run-0..7 | risen_all.py (code) | — | — | $0 |

38 imagegen2 images, about $2.98 of tokens; at the flat $0.08 an image **$3.04**.

Running total (flat rates): $40.19 + $3.04 = **$43.23**

## New zombies (2026-11-27, requests 43–44)

New kinds, swarm crawlers, five bosses, elite overlays, the desk-fortress prop and their sounds. Each kind/boss was mocked first at 1024 (imagegen2 medium, native alpha; anchor-deuce + the brute mock as style references; same prompt shape as the zombie mocks) and checked at game size next to the anchor, a shambler and the brute at 1× and 5× (design/mockups/mock-lineup-mobs-1x.png / -5x.png; mocks design/mockups/mock-zombie-{riot,mascot,exec,janitor}.png, mock-boss-{maitre-d,middle-manager,specimen,mall-santa,doorman}.png, + -1x.png). Frames: anim8gen packages dwtd-<id>-<anim> (raw mock as the canonical reference; all validate), then the character pipeline unchanged (chars/proc.py process(): brightness match to the mock, one fixed factor per mob from its mock, feet row F-3, box downscale, quantise to palette.png, green outline). Sizes: kinds 40×32 (feetRow 29), mascot 40×40 (collapse 48 wide), bosses 56 tall (charge 64 wide, santa attack 64), specimen 64×56 ceiling-anchored (row 0 = ceiling). Files: game/assets/sprites/<id>/ + <id>.png sheets, entries in sprites/manifest.json (bosses flagged, extra anims, notes, doorman charge damageBox ≤24 px tall); elite overlays game/assets/sprites/elite/ + elite.png + manifest "elite"; prop items/zone2/desk-fortress.png (+ env-manifest). Contact sheet: .gamegen/candidates/mobs/sheet-4x.png. Scripts: .gamegen/candidates/mobs/{mobs,mock,lineup,gen_m,proc_m,pkg_m,pack_m,small_crawler,overlays,desk,contact}.py.

| ID | File | Tool | Prompt (short) | Tries | Est. cost |
|---|---|---|---|---|---|
| mock riot | mockups/mock-zombie-riot.png | imagegen2 | riot-cop zombie, clear glass-cyan shield | 2 (t1 shield read grey at 1×) | $0.16 |
| mock mascot | mockups/mock-zombie-mascot.png | imagegen2 | zombie in an original purple foam hippo costume | 2 (t1 teal bear: front-facing, too close to a known brand look) | $0.16 |
| mock exec | mockups/mock-zombie-exec.png | imagegen2 | zombie exec, burgundy 80s suit, briefcase | 1 | $0.08 |
| mock janitor | mockups/mock-zombie-janitor.png | imagegen2 | zombie janitor, grey coveralls, mop + yellow bucket | 2 (t1 olive coveralls merged with zombie skin at 1×) | $0.16 |
| mock maitre-d / middle-manager / mall-santa | mockups/mock-boss-*.png | imagegen2 | huge tux party host; manager with headset + clipboard; giant mall Santa with sack | 1 each | $0.24 |
| mock specimen | mockups/mock-boss-specimen.png | imagegen2 | fused lab mass on a ceiling plate, 4 glowing sacs | 2 (t1 too tall for the frame) | $0.16 |
| mock doorman | mockups/mock-boss-doorman.png | imagegen2 | giant brute doorman, long teal coat, gold braid | 2 (t1 front-facing, coat read navy like the brute) | $0.16 |
| riot | sprites/riot/ idle, walk 4, attack (shield bash) 2, knocked 1 | anim8gen/imagegen2 | shield forward walk; brace, bash; shield knocked up | 7 | $0.56 |
| mascot | sprites/mascot/ idle, walk 4, wobble 2, collapse 3 | anim8gen/imagegen2 | waddle; wobble; split, sag, empty heap | 9 | $0.72 |
| exec | sprites/exec/ idle, walk 4, attack (throw) 2 | anim8gen/imagegen2 | briefcase swing; wind-up, release | 6 | $0.48 |
| janitor | sprites/janitor/ idle, walk 4, slide 2 | anim8gen/imagegen2 | mop + bucket shamble; push-off, glide | 12 (first 6 made from the olive mock, dropped) | $0.96 |
| crawler-small | sprites/crawler-small/ idle, walk 4, attack 2 (24×16) | code: crawler raw takes at 0.6× | — | — | $0 |
| maitre-d | sprites/maitre-d/ idle, walk 4, attack (bottle throw) 2, summon 2 | anim8gen/imagegen2 | stomp; bottle wind-up, release; clap, welcome | 8 | $0.64 |
| middle-manager | sprites/middle-manager/ idle 2, shout 2 | anim8gen/imagegen2 | breathe; point, bellow | 3 | $0.24 |
| specimen | sprites/specimen/ idle 2 (pulse), burst 2 | anim8gen/imagegen2 | swollen sacs; swell, sac bursts | 3 | $0.24 |
| mall-santa | sprites/mall-santa/ idle, walk 4, attack (sack throw) 2 | anim8gen/imagegen2 | sack on shoulder; swing back, fling | 6 | $0.48 |
| doorman | sprites/doorman/ idle, walk 4, charge 2, stun 2 | anim8gen/imagegen2 | stomp; head-down charge; reel, sway | 10 (charge redone lower: back was 37 px high) | $0.80 |
| desk-fortress | items/zone2/desk-fortress.png (64×32) | imagegen2 (office-desk as ref) | desks, filing cabinet, monitor, binders barricade | 1 | $0.08 |
| elite flames / gas | sprites/elite/flames-0..2 (16×22), gas-0..1 (24×32) | imagegen2 strips, cut + downscaled | 3 flame frames; 2 green wisp-ring frames | 1 + 1 | $0.16 |
| elite helmet / vest | sprites/elite/helmet.png (12×7), vest.png (12×10) | Pillow (hand-drawn) | steel helmet with visor; plate vest | — | $0 |
| shield-clang, armour-ping, ignite, gas-hiss, briefcase-whoosh, mascot-squeak, mascot-rip, janitor-squeak, grate-burst | audio/sfx/*.mp3 (0.5–1.3 s) | audiogen sfx | one-shots per the review list | 1 each | $1.08 |
| boss-maitre-d, boss-middle-manager, boss-specimen, boss-mall-santa, boss-doorman | audio/sfx/boss-*.mp3 (2.1–2.5 s) | audiogen sfx | 80s action/horror name-card stings (gated drum + synth brass + a motif each) | 1 each | $0.60 |
| maitre-d-roar, specimen-shriek, santa-roar, doorman-roar | audio/sfx/*.mp3 (1.1–1.5 s) | audiogen sfx | boss roars / shriek / rotten laugh-roar | 1 each | $0.48 |

Images: 81 imagegen2 images (64 animation frames incl. 6 dropped janitor + 2 rejected charge, 14 mocks incl. 5 retries, 3 props/fx), about $4.39 of tokens; at the flat $0.08 an image $6.48. Audio: 18 sfx × $0.12 = $2.16 (Creator plan), normalised with norm.py like the rest and listed in audio/manifest.json (group "mobs", suggested volumes, notes). **$8.64.**

Running total (flat rates): $43.23 + $8.64 = **$51.87**

**Storage boxes (2026-11-28).** The decorative `crates` room prop drew the loot crate's art, so floor 1's storage room showed two supplies you could take next to two you couldn't. It now has its own art: a stack of taped cardboard storage boxes (no stencils, markings or glow), and no prop uses a pickup's art.

| box-stack | items/common/box-stack.png (26×20) | imagegen2 (anchor-deuce + the loot crate as refs), cut, k-means 6 colours to the env palette, 1 px outline, one ramp step darker, hard alpha | 3 taped cardboard boxes, one flap open | 1 | $0.08 |

Images: 1 imagegen2 image, about $0.055 of tokens; at the flat $0.08 an image $0.08.

Running total (flat rates): $51.87 + $0.08 = **$51.95**

## Named newcomers' voices (2026-11-28, request 71)

16 newcomer personas, 3 lines each (set out, rescued, Overload): audio/vo/newcomer-<persona>-<kind>.mp3, 48 files, listed in audio/manifest.json (`hero: "newcomer"`, `persona`, `line`, `voice`). audiogen voice, eleven_v4, Creator plan (no credit line), one voice per persona, none of the eight heroes' voices. Only three premade female voices are left unused by the heroes (Alice, Bella, Jessica), so five female personas use voices from the account's voice library (Kathie, Emma, Cat, Allison, Jasmine). Male: Brian (Big Lou), Roger (Tex), Liam (Benny), Bill (Gus), Chris "Charming" (Marty), Charlie (Rocco), Will (Ray), George (Nigel). Female: Jessica (Rosa), Alice (Dot), Bella (Jo-Jo), Kathie (Candy), Emma (Vera), Cat (Lorraine), Allison (Peg), Jasmine (Gina). Lines and delivery tags: .gamegen/candidates/audio/newcomers/lines.tsv. Normalised like the other voice lines with norm.py (silence trimmed, about -16 LUFS, peaks capped at -1.5 dBFS, 44.1 kHz stereo 128 kb/s); nigel-setout and rocco-setout had one hot plosive each and went through a short limiter first. Durations 1.22-2.57 s; not heard by a person.

| Files | Tries | Cost |
|---|---|---|
| 48 lines | 62 generations: 1 test take, 48 first takes, 13 re-rolls (9 over 2.5 s, 4 for a peaky Nigel/Rocco/Gus take) | 62 × $0.01 = $0.62 |

The newcomers' looks are recolours in code (newcomers.js LOOKS, sprites.js), no generated art: $0.

Running total (flat rates): $51.95 + $0.62 = **$52.57**


## The getaway: Kilowatt and the convoy (2026-12-04, issue #2)

Its own $20 budget. Details per file: .gamegen/handoff/getaway-art.md and getaway-audio.md.

| Asset | File | Tool | Tries | Est. cost |
|---|---|---|---|---|
| Convoy grey-box and scene mocks | design/mockups/mock-convoy-* | Pillow | — | $0 |
| Kilowatt mock | design/mockups/mock-kilowatt.png | imagegen2 medium (anchor-deuce ref) | 1 | $0.08 |
| Kilowatt sprite + 3-frame wave | sprites/kilowatt/ (32×32), sprites/kilowatt.png | character pipeline, anim8gen (3 frames), Pillow hand pass | 1 each | $0.24 |
| Kilowatt portrait | ui/portraits/kilowatt.png (64×64), kilowatt-32.png | imagegen2 medium | 1 | $0.08 |
| Broadcast van (vehicle anchor), ambulance, ice-cream van, bus | items/getaway/vehicle-*.png | imagegen2 medium, wheels cut in Pillow | 1 each | $0.32 |
| Wheel (2 frames) | items/getaway/vehicle-wheel.png | Pillow | — | $0 |
| Nine parts | items/getaway/part-*.png (≤16×16) | imagegen2 sheet, Arsenal item pipeline; keys, belt, wheel redrawn in Pillow | 1 | $0.08 |
| Reception radio | items/getaway/radio.png (14×23) | imagegen2 design, Pillow sprite | 1 | $0.08 |
| street-convoy backdrop | bg/street-convoy.png (600×270) | nanogen pro 2K 21:9 (street-dawn ref) | 1 | $0.13 |
| Kilowatt's voice: 38 lines (dj-*) | audio/vo/dj-*.mp3 | audiogen voice, eleven_v4, Jasper Arnold (cibGBHebxgbzkwF6iySQ) | audition 6; first script ("Mama Static", 37 lines) 65; rewritten as Kilowatt 84 | $1.55 |
| 14 effects (convoy-*) | audio/sfx/convoy-*.mp3 | audiogen sfx | 16 | $1.92 |
| Ice-cream jingle, convoy outro tune | audio/music/convoy-jingle.mp3, music-convoy-outro.mp3 | audiogen music | 1 each | $0.17 |

Four colours added for this change (magenta ×2, pink, army dark): design/mockups/palette-getaway.png.

Getaway total (flat rates): images $1.01 + audio $3.58 = **$4.59 of $20**. Running total: $52.57 + $4.59 = **$57.16**

## Fix all: issues #4–#20 (2026-12-06)

Its own $20 budget. Details per file: .gamegen/handoff/fixall-art.md.

| Asset | File | Tool | Tries | Est. cost |
|---|---|---|---|---|
| Dead bodies, 15 zombie types and bosses (#20) | sprites/<type>/dead-0.png + a new row in each sheet | imagegen2 via anim8gen, character pipeline (crawler-small reuses the crawler's take) | 14 | $1.12 |
| Crouch-walk, 8 heroes × 4 frames (#4) | sprites/<hero>/crouch-walk-0..3.png (+ masks), a new row in each sheet | imagegen2 via anim8gen, character pipeline | 38 | $3.04 |
| Nail gun pickup, icon, held (#6) | items/weapons/arsenal/nail-gun-*.png | imagegen2 design, then hand-pixelled in Pillow (redrawn after the polish pass) | 1 | $0.08 |
| Grenade pickup and icon (#14) | items/common/grenade.png, grenade-icon.png | nanogen pro design, hand-pixelled in Pillow (imagegen2 refused grenades) | 1 | $0.13 |
| Roof vending machine, 2 states (#9) | items/roof/vending-machine.png, -on.png | imagegen2 + edit, Pillow | 2 | $0.16 |
| Sounds: nail gun, nail impact, vending, grenade pickup | audio/sfx/*.mp3 | audiogen sfx | 4 | $0.48 |

Fix-all total (flat rates): **$5.01 of $20**. Running total: $57.16 + $0.02 (dj-reveal-2 re-record) + $5.01 = **$62.19**

## Patch's kit (2026-12-06, requests 116–119)

Takes, scripts and checks: .gamegen/candidates/patch/ (proc.py reuses the Arsenal pipeline in arsenal/proc.py: cut, peel, box-downscale, k-means then palette.png limited to greys/whites/reds/yellows so the tinted handles don't turn brown, hard alpha, 1-px shadow outline; mkjolt.py builds the jolt sound).

| Asset | File | Tool | Tries | Est. cost |
|---|---|---|---|---|
| Defibrillator + Code Blue icons (22×12 each) | items/weapons/defibrillator.png, code-blue.png | imagegen2 medium, one 2-item sheet (anchor-deuce + palette.png as refs) | 2 (first sheet's stacked paddles were square, 14×13 mush at 1x; second sheet drawn long and low) | $0.16 |
| defib-jolt (0.40 s) | audio/sfx/defib-jolt.mp3 | audiogen sfx; final = rising whine from take 1 + snap from take 3, joined in numpy | 3 (take 1 whine with no snap, take 2 flat buzz, take 3 snap with no whine) | $0.36 |
| code-blue (0.63 s) | audio/sfx/code-blue.mp3 | audiogen sfx | 1 | $0.12 |
| Workshop card icon (24×24) | ui/workshop/weapon-patch.png (was the nail spray) | the Code Blue icon placed on the 24×24 canvas in Pillow | 0 | $0.00 |
| Removed (stale) | items/weapons/nail-spray.png, audio/sfx/nail-gun.mp3, nail-spray.mp3 (Patch's old kit; the found Framing nail gun keeps arsenal-nail-gun.mp3) | | | |

Patch's kit total (flat rates): **$0.64**. Running total: $62.19 + $0.64 = **$62.83**
