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
