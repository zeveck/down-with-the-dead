# Down With the Dead

*Send your crew down a zombie-filled skyscraper, one at a time. Each one who falls lights the way for the next.*

## Pitch

The dead chased you up a skyscraper, and the only way out is down. Send your crew out from the roof one at a time, easing or kicking open doors into dark rooms of zombies, turrets and loot, through a tower built fresh every run. Each survivor wears a black box: when they die, everything they saw is radioed back to the roof and lit up on the map, so the next hero knows which door hides the bloater and which vent skips the turret hall. Dying isn't failing. It's how you scout.

## Settings

- Platform: both (desktop and phones, landscape)
- Target: web (plain HTML and JavaScript ES modules, no build step)
- Scope: large. Judged from the request: a procedural tower of up to 100 floors, roguelike runs, a crew of eight distinct heroes (two secret), and permanent between-run unlocks. A 25-floor tower is about 25 to 40 minutes; a 100-floor tower is a multi-session haul.
- Kinds: action, platformer, roguelike (shooter)
- Budget: $70 for generated art and audio ($10 added for the Sound Check, request 12; $10 for a second fun and polish pass, request 14). Up to $20 of it may go on design mockups; what the mockups don't spend returns to the asset pool.
- Budget for the getaway change (issue #2: Kilowatt and the convoy): **$20**, forecast about $6–8 (the table at the end of "The getaway").
- Tools available: imagegen2 and anim8gen (OpenAI), nanogen (Gemini), audiogen (ElevenLabs, Creator plan), Pillow, playwright-cli for play-testing
- Controller: yes (PS5 and others). Save slots: 3. "Report a bug" button: on.
- Credit: game idea by Derek Z, with contributions from Dennis C, Sera G and Rich C
- Decisions made on the player's behalf:
  - The cop cameo is an **original homage**: Nick "Bare Knuckles" Kowalczyk, with his own name, look and line ("Giddy-up, deadheads!"). He winks at the 80s barefoot-cop movie without its character's name, the actor's likeness or the exact catchphrase. No film or actor name appears in any prompt.
  - **Every life starts from the roof.** Walking out of the roof door puts the survivor on floor 1's arrival stairs. Once a **relay landing** (every 5 floors) is powered, later survivors can ride the roof elevator down to it instead, so a 100-floor tower never means 80 re-walked floors.
  - **A dead survivor rises as a zombie** where they fell, carrying their keys and found weapon. Put them down to get those back. (UNIT-9 doesn't rise: its wreck drops them.)
  - **One payout rule:** supplies a survivor carries are banked the moment they die (the black box sends the count) or reach a relay landing. The risen body never drops supplies, so nothing is paid twice.
  - **Dying is fine; being stuck alive is not.** The generator proves there's always a way on from everywhere; it never makes a route safer.
  - The vampire (offered loosely) is in, as a secret unlock found by going through the building the right way.
  - **Vesper's weakness: snacks and medkits don't heal her** (issue #19; it was UV security lamps, which almost never mattered: they were only in zone 3 and easy to switch off, and she's found in zone 4). She heals only by feeding: her claw swipe and bat swarm, ½ heart a kill.
  - After a slot's first game, **all three heights are open**; the brief prefers tall towers, so none is locked away.
  - Grindhouse references are mood only; no characters from them.

## The player's fantasy

Being the crew's fixer at the top of a doomed tower: sending out one wisecracking action hero after another, each braver and better informed than the last, until one of them kicks open the lobby doors onto the street.

## Core loop

- **10 seconds:** Reach a door. Listen at it, ease it open to peek and sneak, or kick it in to stun whatever's behind it. The room lights up. Shoot, jump, dodge, grab the loot, find the next door or the stairs down.
- **1 minute:** Clear or sneak a path across one floor (6 to 10 rooms) to its stairs down, choosing routes: the hall with the turret, the vent above it, or blowing a drum to clear the room.
- **A life (1 to 5 minutes):** Pick who goes on the Roof, then run out of the roof door or ride the elevator to the deepest powered landing, push as deep as you can, die or power the next landing. The black box lights up everything you saw.
- **A run:** One tower. Lose the whole crew and the tower falls; reach the street and you've beaten it.
- **The session loop:** Supplies buy permanent unlocks at the Roof Workshop: new weapons, new crew types, better black-box sensors and Overload upgrades. The next tower is new, but you go in stronger.
- **The make-or-break mechanic:** the door. Every room is dimmed until it opens, and the choice between quiet and loud, made with the map's knowledge from earlier deaths, has to feel tense every time. Both must be worth choosing (see "Doors: quiet or loud").

## Controls

Phones play in **landscape**: the tower scrolls sideways along a floor, and a landscape screen shows more of it.

| Action | Keyboard | Touch | Gamepad |
|---|---|---|---|
| Move | A / D or ← / → | Left thumb stick (bottom-left) | Left stick or d-pad |
| Crouch (shoot low, dodge high beams; held at a closed door: listen; held with a direction: a slow crouched walk, 0.4x, with its own 4-frame crouch-walk animation per hero, issue #4) | S or ↓ (hold) | Stick down | Stick / d-pad down |
| Use: open a door quietly, a takedown, pick up, rescue, flip a switch, take stairs (up or down), enter or leave a vent, call the elevator, drop down a shaft | W or ↑ (a fresh press), or E | **Use** button (always in the row, dim "Use" with nothing to use; it names what a tap does: "Open", "Takedown", "Stairs down", "Vent") | R1 |
| Up: hold to take an *upward* way (stairs up, the Roof, elevator up, escalator up; also a ceiling grate) | W or ↑ (or E), held 0.3 s | Stick pushed up, or the Use button, held 0.3 s | Use button, stick or d-pad up, held 0.3 s |
| Jump | Space | **Jump** button | Bottom (✕ / A) |
| Fire (hold for auto) | J or X | **Fire** button (largest) | Left (□ / X), or R2 |
| Kick: kick a door in (stuns, loud) or shove an enemy (never kills one that's after you); near a sleeping or unaware back-turned zombie it's a **Takedown**, the hero's own silent finisher | K or C | **Kick** button | Right (○ / B) |
| Special (grenade, mist dash, etc.) | L or V | **Special** button (shows cooldown) | Top (△ / Y), or L2 |
| **Swap weapon** (a found weapon or the hero's own gun) | Q or / | Tap the found weapon in the HUD | R3, or a tap of L1 |
| **Overload** the black box: a full scan, then it blows (see Win, lose and progress) | B, held 1.5 s | In the pause menu: Overload, then hold the button 1.5 s | L1, held 1.5 s |
| Tower map (pauses) | Tab or N | Map button, top right | Create / View (8) |
| Show controls (the hint strip) on / off | H | Settings → Show controls | Pause menu or Settings → Show controls |
| Pause | Esc or P | Pause button, top right | Options / Menu (9) |
| Mute | M | In the pause menu | In the pause menu |
| Report a bug | Ctrl+Shift+F | In the pause menu and settings | In the pause menu and settings |

**Two keyboard layouts, both always on** (request 28): each one works entirely on its own, so one hand moves and the other acts without stretching.

| Action | WASD layout | Arrows layout |
|---|---|---|
| Move | A / D | ← / → |
| Use (doors, stairs down, grates, switches, pick up); held 0.3 s, takes an upward way | W | ↑ |
| Crouch / listen | S | ↓ |
| Jump | Space | Z |
| Fire | J | X |
| Kick / Takedown | K | C |
| Special | L | V |
| Overload (hold 1.5 s) | B | B |
| Map / Pause / Mute | Tab / Esc / M | Tab / Esc / M |

E (Use) and Space (Jump) also keep working. W/↑ is Use, so a tap at the stairs down takes them (as at any door, switch or grate); it counts only on a fresh press, so running never triggers it. A way back up (stairs up, the Roof, a lift or escalator up) takes W/↑ held 0.3 s, never a tap, so a tap on arrival can't send a survivor straight back to the Roof. How to play shows the two layouts side by side.

*As built:* controls.js keeps two keys per action, so the defaults are the WASD key in slot 1 and the Arrows key in slot 2 (B, M, H, Tab/N have one each). E (Use) and Space (Jump) are always-on extras unless the player gives that key to another action; on a controller R2 (Fire), L2 (Special) and d-pad up (the held way up) are the same kind of extra. The prompts follow the layout in the player's hands: whichever movement keys were pressed last (A/D/W/S or the arrows) decide which key a prompt names.

**On-screen controls hint** (request 33): a slim, unobtrusive strip along the bottom of the play screen listing the current bindings for the device in use (e.g. "← → move · ↑ use · Z jump · X fire · C kick · V special · hold B overload"), drawn from the live bindings, so it always matches the chosen layout or remap; on a controller it shows the button symbols. **On by default**, toggled any time with **H** on the keyboard, or from the pause menu and Settings → "Show controls" (on a controller, View/Create stays the Map), remembered with the settings. Context prompts (Open, Takedown, Stairs) keep working as before. On touch it's off by default (the buttons are labelled) but can be turned on in Settings.

*As built:* 11 px tall at the very bottom (on phones, just under the floor line, above the touch buttons); when the screen is too narrow it drops Map, the H reminder ("H show controls"), then Special, then Overload, in that order, so at 1280×720 on the keyboard it ends "… K kick · hold B overload". The setting has one name everywhere: "Show controls" (Settings, the pause menu, the H toast, the strip, How to play), and How to play uses the Controls screen's action names (Use, Crouch / listen, Kick / takedown, Overload (hold)). Which keyboard layout the strip and prompts show follows the movement keys pressed in play only: arrows or WASD used in the menus don't switch it. The first life's first 4 s show the same strip brighter (with the hint off, it shows anyway, with "H keeps this on"). The siege countdown moved up 8 px to stay clear of it.

**Door choices prompt** (request 36): at a closed door the prompt shows the three choices together, compactly, as key caps with tiny icons from the live bindings: **[↑] ease open · [↓] listen · [C] kick** (pad: ✕-style symbols; touch: the touch controls' own names, below). While you're moving it shows only the first ("↑ Open") so it isn't noisy; once you've stood still at the door for about 1.5 s with no movement or action input (any move or press starts the wait again) it expands to all three (it was 0.4 s, which showed all three at nearly every door). Holding listen fills the ring as now. Other spots keep their one prompt (Stairs, Takedown, Switch…). *As built:* the icons are 5 px (a door, an ear, a boot); the three-choice form hides while the listen ring is filling, and only ordinary doors get it (lockdown, vault and sealed doors keep their one line). On touch it shows too (it was keyboard and controller only), centred over the door, in the touch controls' names: **[USE] ease open · [STICK ↓] listen · [KICK] kick**, and the Kick button carries a door badge while you stand at the door.

**Controls screen** (Settings → Controls; `--controls`): pick a preset ("WASD", "Arrows", or both on, the default) or remap any action's keys (up to two) and controller button, with gamegen's controls.js. Pause (Esc / P / Options) is fixed so the menus are always reachable; menus keep their own keys. Every prompt, sign, key cap and How to play reads its labels from the bindings. Touch controls aren't remapped. Reset to defaults asks first.

*As built:* rows for Move left, Move right, Use, Crouch / listen, Jump, Fire, Kick / Takedown, Special, Overload, Map, Show controls, Mute and Pause (fixed), each with two key slots and one controller button; the list scrolls on phones, with a scroll bar on its right and a fade at the edge where more rows wait. Choosing a slot listens only once the press that chose it is let go; Delete clears a second key; a controller button binds when released, and holding ○/B 1 s (or Escape) cancels. Swaps are said ("Z was Jump's; Jump now has Space and J"), and a fixed or only key is refused with the reason. Picking a preset keeps the controller buttons. The map's key list toggles with E / R1 (a menu key) rather than Use, since W and ↑ now scroll the map. Waiting for a key, a tap of the controller's back button (B / ○) cancels too, and the line under the list says so. Ctrl and Alt can't be game keys (Ctrl+W would close the tab): the screen refuses them with a red line, and one saved by an older build is dropped on load (the action keeps its other key or gets its default). The tip under the list wraps to two lines inside the panel; the focus starts on the current preset; the "Reset every control?" box widens to its longest line.

**One rule for moving between places:** a tap of Use takes any way down or level at once (stairs down, a shaft, a hole, a door, and a ceiling grate you've climbed or jumped up to, since reaching one is never an accident). A way back up (stairs up, the Roof, a powered lift, an escalator up) takes Use or Up held 0.3 s, with a ring filling round the prompt, which says "hold [W] Roof" (on touch the Use button reads "Hold: Roof" and holding it works). Down only ever crouches: it never drops you a floor. The one exception is in a duct: there Down at a grate drops out into the room below, the same floor (request 69; Use still works too), and the prompt reads "[S] Drop out" (on touch, "Stick down: drop out"). Up counts only on a fresh push: the stick must come back near the centre (below 0.3) between pushes, and it must point within 30° of straight up with more than 0.6 tilt, so a drifting thumb never pulls a hero into a vent.

**Spacing rule (generator):** no stairs, grate or shaft door sits within 16 px of a door. Where two things could be used, the nearer wins, and a door beats anything else; the Use label always names the one it will do.

**Fresh presses:** an action counts only on a press made after the screen or state that uses it appeared. A button held through a death, a screen change or a menu opening does nothing until it's released and pressed again. A press made while the floor holds still (a hit-stop, the skipped steps of a slow-mo, the Overload's scan) is never lost: it waits for the floor's next real step (a menu opening drops it).

**Menus:** mouse and tap on every button; arrows/WASD + Enter/Space, Esc to go back; controller stick or d-pad + ✕ to confirm, ○ to go back. On touch screens the yellow focus ring stays hidden until a key or a controller is used (it read as "selected"); Sound Check's focus follows the tab you're on.

**Touch layout:** the stick sits in the bottom-left safe area (a 120-pixel ring, appearing where the thumb lands in the left third). Fire (88 px), Jump, Kick and Special (64 px each) sit in one low row at bottom-right (Special, Kick, Jump, Fire from left to right, Kick a little raised), all below the play view's floor line. The **Use** button (64 px) is always at the row's left end, never hidden: dimmed and reading "Use" when there's nothing to use, bright with the verb a tap does when there is ("Takedown", "Open", "Stairs down", "Take", "Swap", "Rescue", "Switch", "Fuse box", "Vent", "Drop", "Exit", "Read", "Cameras"; refusals read "Locked", "Needs key", "Needs card", "No power", "Too big", "Fuse first"), pulsing once when it changes; a way up reads "Hold: Roof" / "Hold: Stairs up" / "Hold: Ride up" with a yellow ring round the button that fills while it's held. Standing at an ordinary closed door, the Kick button wears a small door badge (a kick takes the door in). Pause and Map sit at top-right, 48 px, inside the notch inset. Every button is 60% opaque (the Use button 35% while idle, 90% with a verb). The camera keeps the hero in the upper-middle of the screen so the controls never cover the action. A fullscreen button shows on the title screen on phones.

*As built (mobile prompts):* the in-world prompt over the hero shows on touch too, the same label the keyboard gets ("Takedown", "Open", "hold Roof") with a small green-ringed Use-button dot where the keyboard draws its key cap. On touch every sign and prompt draws a control as the touch control itself: a round-ended cap with the button's name ("USE" in the Use button's green, "KICK", "FIRE", "JUMP"), and the stick as "STICK" with a tiny arrow ("stick down" / "stick up"), so every sign names a control that's on screen. The door choices expand on touch as on the keyboard, after the same 1.5 s standing still, centred over the door: **[USE] ease open · [STICK ↓] listen · [KICK] kick**. The takedown reach in front of the hero grew from 14 to 28 px (behind stays 14), so Use offers it, and Kick does it, as soon as the hero walks up to a sleeper (a phone player stopping with the sprites touching, about 15 to 25 px apart, got nothing before: no Use button, no prompt). The one-line prompt also steps aside while the listen ring fills.

**Controller extras:** a short rumble on a hit and on a kick, with a "Controller vibration" toggle in Settings (shown while a controller is plugged in). "Press any button" on the title screen. Pausing on unplug ("Controller disconnected").

## Structure and difficulty

### The tower

Before a run the player picks a height (the Tower Select screen):

| Tower | Floors | Relay landings | Trapped survivors (about) | A run takes about |
|---|---|---|---|---|
| **Short** | 25 | floors 5, 10, 15, 20 (4) | 8 + Nick | 25 to 40 minutes |
| **Tall** | 50 | every 5 floors (9) | 16 + Nick | 1 to 1.5 hours |
| **Skyscraper** (the full experience) | 100 | every 5 floors (19) | 34 + Nick | 2 to 3 hours, over several sessions |

Floor 1 is the top floor under the roof; the last floor is the street. A slot's first game is always Short (see "The first minute"); after that all three heights are open, and Tower Select marks the shortest one not yet beaten "Recommended".

The tower is split into **five zones**, each a fixed share of its height (5 floors a zone on Short, 20 on Skyscraper). The first floor of each zone is a hand-designed **set piece** (except on a slot's first tower, where floors 1 and 2 are teaching floors and the Penthouse Party is floor 3). Each set piece has a rule for what the next survivor finds:

| Zone | Floors | What's new | Set piece | Next life finds | Rare room |
|---|---|---|---|---|---|
| 1. **Penthouse & Executive Suites** | top 20% | Shamblers, a few runners, fuel drums, the first trapped survivors. Glass walls, city views. | **Penthouse Party:** a ballroom of sleeping party-goer zombies; ease through, or blow the drum by the bar. | Ordinary rules: who's dead stays dead, who woke stays awake. | Wine cellar (snacks heal 2) |
| 2. **Offices** | next 20% | Laser tripwires, lockdown doors, security offices. Screamers. | **Alarm Siege:** entering the copy room seals it (the one door that doesn't open from inside) and 3 waves of 4 zombies come, due at 0, 15 and 30 s; a wave cleared early brings the next 3 s later. A big banner on entering, **LOCKDOWN! SURVIVE 3 WAVES** (45 seconds on the clock), a **WAVE n / 3** plate beside the HOLD OUT clock throughout, **WAVE n CLEARED, WAVE n+1 IN 3… 2… 1…** after an early clear (WAVE n / 3 INCOMING when one is simply due), and **LOCKDOWN LIFTED** at the end; banners sit over the dark floor below, never over the fight; on phones the wave plate and clock stack at the bottom left, clear of the action buttons. Waves never land on you: each comes in at the sealed shutters or the ceiling panel at least 64 px from the hero (re-picked if you've walked over), after a 1 s telegraph (the shutter pounding and jumping, dust, a thud each third of a second, a red "!" tag over each way in), and new zombies can't bite for their first 0.5 s. No hero quips while the siege is on (a cleared wave isn't the end). The lockdown lifts at 45 s, or sooner once every wave is dead. | Lifted = done for good. If the survivor dies mid-siege, its wave zombies are gone and the siege starts over when the next survivor enters. | Mailroom (supplies) |
| 3. **Research Labs** | next 20% | Turrets. Bloaters. The robot's lab. | **Containment Breach:** each tank bursts a bloater as you pass; turn the turrets on them. | Burst tanks stay burst; their bloaters follow ordinary rules. | Armory lab (a found heavy weapon) |
| 4. **Hotel & Mall** | next 20% | Two-floor atriums, brutes, crawlers in vents. The vampire's vault. | **Mall Atrium:** a horde on the concourse below a balcony; drop in or go round by the escalator (two-way). | Ordinary rules. | Hotel suite (a trapped survivor and a medkit) |
| 5. **Lobby** | bottom 20% | Everything, denser. | The last floor is the **Street Doors**: a run across the lobby while a horde of 16 pours in from both ends, ending at the revolving doors (never sealed). | Each attempt meets the same 16; horde zombies still alive when a survivor dies are gone. | Security HQ (cameras show the next 10 floors) |

### How the tower is built (so floors line up)

- **Fixed width:** every floor is 1,440 px wide on a 16-px column grid; rooms (96 to 240 px wide, 90 px tall) snap to it.
- **The spine first:** for each zone, from the tower seed, the generator places everything that spans floors: each floor's stairs-down column (it becomes the next floor's arrival stairs, and the next stairs down is at least half the floor away, so every floor is crossed), elevator shafts (same column through the zone), atrium pairs, the relay-landing elevator column, set-piece floors (and the first-tower teaching floors), and zone-level placements: Nick (zone 1 or 2), the robot lab and its keycard (zone 3), the vault and its key in the zone-4 records room, and one trapped survivor in each block of 4 floors (never on a landing, set piece, teaching floor or the street floor), plus one waiting at every second relay landing.
- **Then the rooms:** each floor is filled from its own floor seed with **hand-authored room templates** (about 40: 5 to 8 per zone plus common ones and the 5 set pieces). A template fixes walls, platforms, props, grate positions and spawn spots, and lists its **anchors** (doors, grates, shaft doors, stairs, balcony edges, escalator ends, breach landing spots, inside switches) and the **edges** between them it claims for each movement kind. The seed picks templates and what's in them. An atrium pair is filled as one unit.
- **Checked as it's built:** after filling a floor, towergen.js builds a graph of every place you can enter it (arrival stairs, landing elevator, shaft bottom, vent exits, breach holes, atrium balcony, stairs up from below) and checks, for two movement kinds (standard heroes, and UNIT-9 with no vents): every reachable place has a way onward to the stairs down, and no spot is a sealed pocket you can't leave. The Alarm Siege's seal counts as passable (it always lifts within 45 s). It proves a way out exists, not that it's survivable: enemies, turrets and glass never count as blocking, and the check never makes a floor safer or easier.
- **Re-rolls:** a floor that fails is refilled from floor seed + n, up to 20 times; then the zone's spine is re-rolled (spine seed + n) and the zone refilled. All deterministic.
- **Runs anywhere:** towergen.js takes the templates as an argument and uses no fetch or DOM, so tools/gen-check.mjs runs the same module in Node over 5,000 seeds per height.

### A floor

- A row of **6 to 10 rooms**, joined by doors. Arrival stairs at one spot, stairs down at least half the floor away. Floors are seeded: the same tower is always the same.
- **Never sealed:** from every place a survivor can end up there's a way onward to the stairs down (a door, a vent, an inside switch) that needs nothing you have to find (no key, no ability), however deadly it is. Floors are as dangerous as generation makes them; dying is expected. Locked doors, vents and hidden rooms are shortcuts and treasure, never the only way out.
- **Room kinds** (weighted by zone): empty office, break room (snacks heal 1), storage (supplies crates), conference room (crowds), hallway (long, sometimes a turret), restroom (crawlers), server room (laser tripwires), **security office** (cameras light up the next 3 floors' layouts and contents on your map; a gun locker), **records room** (blueprints reveal the zone's vents, hidden rooms and locked rooms' contents), lab (zone 3), atrium (zone 4, two floors), trap room (a survivor behind a lockdown door; its switch is always outside, on the side you can reach), plus each zone's rare room (above, about 1 in 6 floors).
- **Snacks, spread evenly (issue #11):** the rooms roll their snack spots as before, then a last tower-wide pass (`snacks.js`, its own stream `hash(seed, 'snacks')`, after the Arsenal, the new zombies and the parts, so nothing else moves) evens them out over the generated floors (set pieces and landings too; every snack on a floor counts, a hidden, trap or set-piece room's own included: review round 2): each gets 0, 1 or 2 (odds 2.5 : 6 : 1.5), never more than 2, and never 3 such floors in a row without one (the third gets one), about one a floor (gen-check: Short ~1.0, Tall and Skyscraper ~1.0). Kept and added snacks use the template's snack spots first (their ids, `<room>-l<k>`, only ever name a snack), else a clear reachable spot in an ordinary room (`<floor>-sn<k>`, a new id), so an old save's taken loot never points at something else (save-roundtrip). Teaching floors and the Street keep what they have; snacks in hidden, trap, vault and set-piece rooms stay first (never more than 2) and count; a rolled snack the stairs can't reach is dropped. The fingerprint baselines leave snacks out (re-baselined 2026-12-06 on the build just before the pass).
- **Stairs:** Use at the stairs down to go down; hold Use (or Up) 0.3 s at the stairs up to go back up. Going up returns you to the floor above at its stairs down, as you left it. Stairs up from floor 1 lead to the roof: the survivor is back on the roof, alive, with their hearts, keys, heavy weapon and charges (not a new life).
- **Vents:** a duct along the top 16 px of some rooms. A shot fired in a duct leaves the crawling hero's gun (12 px ahead, 4 px up from the duct floor), so the tracer lines up with the gun and the duct (issue #10). Every ceiling grate has a desk, shelf or crate under it to jump from. Use at a grate to climb in; crawl at half speed; Use at another grate to drop out. Every vent grate works both ways. Vent exits never drop into a sealed room (a locked or lockdown room with no other way out). Crawlers live in some vents. UNIT-9 is too big for vents ("Too big to fit").
  - *As built (issue #1, "the walls block the vent"):* adjacent vent rooms share one duct, and where a single ordinary flat room without a duct (a laser server room, say) sits between two ordinary vent rooms, the duct runs on over it: one run, grates on both sides, so the vent is a real way round the room below. The bridged room gets the duct's 16-px band (and its ceiling at 16 px) but no grate. It is never a set piece, trap, vault, hidden, landing, atrium or boss room, never split by a solid prop, and neither neighbour is a special-door or hidden room. The joins are worked out from the generated rooms when a floor is built (graph.js `ducts`: no random draws, the tower data untouched, so every tower, fingerprint and save is as before); the floor graph's vent nodes, the hero's crawl, crawlers in ducts, the map's vent lines and the route bot all use the joined runs. Where a duct crosses a wall its sleeve is drawn across the wall column; where a duct ends it has a bolted end cap at the wall, so a duct never looks like it carries on behind a wall. About a third of generated floors have at least one bridge.
- **Elevator shafts:** Use at a broken elevator door to drop one floor, landing in the elevator lobby of the floor below (it always has a way onward). The drop doesn't hurt (issue #17: it was a surprise and not worth the heart): a thump and a puff of dust as you land.
- **Rolling drums** (request 65): kick a fuel drum and it tips over and rolls along the floor in the kick's direction (about 140 px/s, slowing to a stop over ~2.5 s), clanking, through open doorways, stopping against closed doors and walls, falling off ledges, nudging zombies aside (a small stun). Shoot it while it rolls to blow it up wherever it is; it never explodes on its own from rolling. Its blast radius stays 64 px. A stopped drum can be kicked again. *As built:* `game/src/drumsfloor.js` (mixed into Floor). Kick priority: door > turret box > takedown > drum > shove; the drum must be just in front (same facing, clear of closed doors). It rolls at 140 px/s, slowing evenly to a stop in 2.5 s (~175 px), drawn as the drum sprite turned in quarter steps (one every 11 px), and comes to rest on its side. Kicking it is loud (wakes its room, a CLONK word and dust); it clunks once a turn, quieter as it slows, and clangs against closed or sealed doors, walls, desks and a brute or boss (which stop it dead). Zombies it meets are nudged on (0.3 s stun, no damage, a sleeper wakes); a standing drum it meets takes the push and it stops. It falls under gravity off any edge (no generated floor puts a drum on a ledge today). Shots are now swept against drums like against walls, so a drum resting against a door or rolling at you can't be skipped; blasts, flames, the bowling ball etc. still light it where it is. The fire hose pushes drums in its cone (170 px/s) and the sax blast (200 px/s). A tipped drum's spot is saved as `drumAt: { id: [x, y] }` in the floor delta (old saves load with none). Prompt over the hero: "{kick} Roll drum" (touch: "Kick: roll drum", also on the touch Use button, and a Use tap there kicks), shown only when nothing else is in reach. Sound Check, Booms, Explosion: the second take is a kicked drum shot mid-roll. Proof: `node tools/drum-check.mjs`.
- **Fuel drums:** two to four on most floors. Shoot one and it blows up everything within 64 px (you too: 2 hearts).
- **Drums come back (issue #14):** every fuel drum is back at its spot each time a survivor comes onto the floor again (a blown one, a rolled one): leaving a floor clears what blew there, so a hidden room's cracked wall can always be blown. What blew stays blown for the rest of that visit, Save and quit then Continue included; scorch marks stay.
- **Grenades (issue #14):** a hand grenade item. A crew member carries up to 3 (saved with them; ridden up to the Roof and back they keep them; on a death the risen body carries them and drops them when it's put down, a wreck or an Overload drops them at the spot, like keys). Bought one at a time in the Workshop's Kit tab for the survivor picked on the Roof (30 supplies: 4.5% of a median beaten Short, more than the most one blast can pay back; balance.mjs checks it; it's not part of "everything"), and found in about 15% of supply crates (seeded by the crate, never past 3). Thrown with the **Grenade** action (G / the Arrows layout's . / d-pad up on a controller (not L3: a click while running threw one); a saved one-layout preset gets its layout's key, an older saved pad layout gets d-pad up (or L3 if that's taken); remappable on the Controls screen in both canned layouts; on touch a Grenade button with the count shows above Fire only while carrying any): a short arc (120 px/s out, 170 up) and Kaboom's grenade blast (1.2 s fuse, 32 px, 3 damage, you too: 2 hearts), with its sounds. Not in a vent. The HUD row shows "GRENADE xN"; the hint strip and How to play list it while relevant.
- ~~**Broken glass**~~ **dropped** (request 70): patches all over the early floors that hurt only Nick read as random, unexplained damage, and an extra danger just for the cameo's sake wasn't worth it. The generator still rolls the patches (so towers and saves rebuild the same), but floors neither draw them nor hurt anyone. Nick stays barefoot in look and bio only (his "Ow! Glass!" yelp is no longer played).
- **UV security lamps: removed (issue #19).** The lamp, its cone and switches, the `uv-lab` room template (and its recorded traversals), the map icon and the black box's entry, the generator's and validator's rules are gone; the labs' other rooms and the Containment Breach play as before. Old saves load (their `uvOff` record is simply unused). A tower in progress from before it (saves without `genV`) may have other rooms now: on loading, a risen body or a dropped item lies in the room its x is in (never a hidden room: else the nearest open room's floor, by the drop rule), and a part the box knew in a room nobody has seen on the new floor goes back to "somewhere on this floor". No other compatibility layer.

### Doors: quiet or loud

A closed door shows the room behind it dimmed: you see the layout (walls, platforms, furniture) but not who's in it or what's lying around.

- **Listen (crouch at a closed door, 1 s):** muffled groans and a toast: "Groans: 3, 1 awake" (or "Quiet"). The count goes on the map as a number on that door, at every sensor level, and is sent home like anything else the box records. **Outlines (issue #25):** as the listen lands, a pulse runs through the dark room from the door and leaves each zombie's outline where it was heard, in its own shape and pose: red awake, cyan asleep. They stay put and are gone in about 2.4 s; for a fresh look, listen again. The Mk II sensor is still worth buying: it shows the rooms on both sides at once, moving, without stopping to crouch, and puts them on the map (with it, the outlines keep to their zombies). Quiet: the pulse alone. A listen wakes nothing (tools/listen-check.mjs).
- **Through an open doorway (issue #25):** an open door folds back to its frame and the rooms show through it, and through an open vault door or a broken wall. If the room beyond is dark, its zombies show from next door in cool greys, moving, with no "Zzz", "!" or loot. That happens where a doorway has no door left to shut: one kicked in earlier onto a room that has since refilled, and arches.
- **Quiet open, the peek (Use):** a 0.6 s creak while the door swings ajar; you can't shoot during it. The whole room is revealed (and recorded). While you stay in the doorway, sleepers stay asleep and facing-away zombies don't turn; you're noticed when you step through, when you shoot unsilenced, or by an awake zombie facing the door (it acts after 0.5 s). Back away and the room stays revealed.
- **Kick:** 0.25 s. The door flies off. Everything within 48 px of the doorway is stunned for 1 s (stars over its head) and takes double damage while stunned. The noise wakes this room and the rooms on either side.
- **Sleepers:** each zombie in an unopened room is asleep ("Zzz" over it) with a chance of 50% in zone 1, 40%, 30%, 25%, 20% in zone 5. Awake ones face away half the time.
- **Waking:** a sleeper wakes on noise (a kick on a door, an unsilenced shot or explosion in its room or the next, an alarm, a screamer's shriek) or after 3 s with the hero within 64 px of it (not on the teaching floors 1–2, where only noise wakes them, so a new player can stop and read the signs). A "!" pops over it 0.4 s before it acts. Crossing a room past a sleeper at run speed takes about 1.5 s inside that radius, so sneaking past works.
- **Shove:** Kick on a zombie that is awake and coming at you (chasing, biting, lunging, winding up, dazed or stunned, or just facing you) shoves it back with a short stun (0.35 s) and 1 damage (double while already stunned), but a shove never kills: it can't take the last hit point. Brutes don't budge; a kick to a brute's back still stuns it 2 s.
- **Takedown:** only on a zombie that is asleep, or awake but unaware with its back to you (not chasing, attacking or lunging). Standing by one (up to 28 px in front, 14 behind), the Use prompt reads "Takedown" with the device's button ("E Takedown"; on touch the Use button itself reads "Takedown"); Use or Kick does it. The hero turns to it and finishes it in 0.4 s (the stomp: a hop with the kicking leg up, the leg driven down, a crunch and a puff of dust; the kill lands at 0.16 s and the zombie is held still till then). It kills without a sound and nothing notices (a bloater still bursts into acid). On a brute it's a 2 s stun instead. In a vent, a sleeping crawler goes the same way. Each hero's signature takedown (below) replaces the stomp's look and sound when its frames and sound exist.
- **Whisper's** shots never count as noise, and do double damage to sleeping or facing-away zombies.

So: kick when the map or a listen says the room is awake, or you want the stun; go quiet to see first, sneak past, and take sleepers down one by one.

### Enemies

| Enemy | Zone from | What it does |
|---|---|---|
| **Shambler** | 1 | Slow walk, bites. The bread and butter. 3 hits. (Party-goers in the Penthouse are shamblers in party clothes, recoloured in code.) |
| **Ambusher** (issue #10) | 2 and down | Not a kind of its own: now and then a shambler (a runner in zone 3+, 1 in 4) hides behind a desk, counter, bench or table and comes up over it when a survivor walks within 40 px. The fair tell first: the top of its head twitches over the desk with a groan and a little dust (0.6 s), then it rises (0.3 s, a screech, RAAH!) and lunges off the desk's top. At most one a floor, on half the floors that have such a prop in an allowed room (about 6% of all floors): never in zone 1, on teaching or set-piece floors, in landing, safe, hidden, special-door or boss rooms, or within 72 px of a way in. Decided at the floor from the seed (`mobs.js ambushOf`, hash(seed, 'ambush', n)), not by towergen, so towers and fingerprints don't change; hidden, it can't be shot or seen on the map; once risen it's saved like a drift-in (`delta.drift`, src 'ambush'): it never hides again, and killed it stays dead. Drawn from its own sprite, clipped at the desk's top. |
| **Runner** | 1 (rare), 2 | Fast sprint once it sees you, lunges. 2 hits. A bite or a lunge costs ½ heart, then it backs off for 0.6 s (walking backwards, facing you) and can't lunge again for 1.4 s; it stops 10 px short of you rather than standing in you, and runners queue behind whoever is just ahead instead of stacking (issue #12). A kick reaches one overlapping you and shoves it back off you. |
| **Screamer** | 2 | Shrieks when it sees you, waking the rooms next door. Kill it first. 2 hits. |
| **Bloater** | 3 | Slow; bursts into an acid puddle when killed (hurts ½ a second; fades in 4 s). Kill from range. 5 hits. |
| **Brute** (a huge security guard) | 4 | Charges in a line, head down (jump it), knocks you back; can smash a door. 16 hits; stunned 2 s by a kick to the back or a takedown. |
| **Crawler** | 4 | Low on the floor and in vents; only crouched shots hit it. 2 hits. |
| **Risen crew** | any | A fallen survivor of yours, in their own look gone grey-green and hunched; a little faster than a shambler. Drops their keys and found weapon. 4 hits. |

### More zombies for tall towers (requests 43–44)

Six kinds are enough for a Short tower; a Skyscraper's 20-floor zones need more. Three layers, scaled to the tower (Short keeps today's mix plus zone variants; Tall adds elites and the first new kinds; Skyscraper gets everything):

**1. Zone variants** (looks and a small twist, mostly code recolours/outfits on existing frames):
| Zone | Crowd | Twist |
|---|---|---|
| 1 Penthouse | party-goers (as now), caterers | caterers drop a snack on death |
| 2 Offices | office workers (shirt, tie, lanyard) | some carry a keycard-looking lanyard: cosmetic |
| 3 Labs | lab-coat zombies; bloaters in hazmat | lab zombies glow faintly in dark rooms (visible before the door opens with Mk II) |
| 4 Hotel & Mall | bellhops, shoppers with bags | shoppers drop supplies |
| 5 Lobby | security guards, doormen | guards are more often armoured elites |

**2. Elite modifiers** (any kind except brutes; chance grows with depth and tower height; each has a clear look):
| Elite | Look | Effect |
|---|---|---|
| Armoured | helmet and vest | front shots glance off (sparks); hit from behind, kick, or explosives |
| Burning | flames | its bite sets you burning (½ heart over 2 s); dies in a burst |
| Toxic | green gas wisps | leaves a gas cloud for 3 s when killed (½ heart a second) |
| Rager | red eyes, shaking | never stops chasing, 1.3× speed |
| Tough | bigger, scarred | double health |

**3. New kinds** (generated animated sprites; Tall and Skyscraper only, from the zone listed):
| Kind | From | What it does |
|---|---|---|
| Riot zombie | zone 2 | a riot shield blocks shots from the front; flank it, kick it to knock the shield up for 1 s, or use explosives |
| Mall mascot | zone 4 | a big foam costume soaks 20 hits, wobbles, then the costume falls apart and a shambler crawls out |
| Briefcase exec | zone 2 | keeps its distance and throws briefcases/staplers in an arc (½ heart) |
| Janitor | zone 3 | slides in on a wet floor it leaves behind (slippery for you too) |
| Crawler swarm | zone 4 | a vent grate bursts and 5 small crawlers pour out (crouch-fire or blast) |

**4. Zone mini-bosses** (Tall: zones 3 and 5; Skyscraper: the last floor of zones 1–4 and the Street Doors), each in a room of its own with a clear arena:
| Boss | Zone | Fight |
|---|---|---|
| The Maître d' | 1 | a huge party zombie that throws champagne bottles and summons party-goers |
| The Middle Manager | 2 | sits behind a desk fortress, sends office workers; flank and blow the desk |
| The Specimen | 3 | a fused lab mass on the ceiling; drops bloaters; shoot its glowing sacs |
| The Mall Santa | 4 | (always) a giant in a stained red suit with a sack of crawlers |
| The Doorman | 5 | a giant brute in a long coat guarding the street doors; charges, stuns on walls |

Rules: bosses have a health bar, a name card freeze-frame (80s style), drop a rare or legendary Arsenal weapon and supplies, and never leave their arena; the arena always has a way out after the boss dies and the room is passable (the graph treats the boss door like the siege: it opens when the boss falls, or after 90 s if the survivor dies and the next one arrives). Brute rules apply to bosses (never moved; only the One-Liner deals its full damage: a big chunk, not an instant kill). Mk II+ show elites and bosses on the map with their icon (a boss the survivor has seen is always drawn as the boss, magenta with its crown; the map key has Boss and Elite rows).

Art: zone variants and elites drawn in code over existing frames (recolours, outfits, helmet/flame/gas overlays); 5 new kinds and 5 bosses as generated animated sprites (walk 4f, attack 2f; bosses 48–64 px with 2–3 attack poses); about $8–12. Sounds: a few new barks and boss stings.

**Rules settled in review for the new zombies (2026-11-27):**
- **Old towers and Short stay the same:** populate() and KIND_TABLE are untouched. A post-pass adds the new content: kind swaps (Tall/Skyscraper only) from hash(seed,'mob',floor,reroll); elites from hash(seed,'elite',zombieId); zone variants from the id hash (look only, like party-goers); new-kind drift-ins from hash(seed,'drift2',lifeNo); extras get their own ids (<f>-sw<k>, <f>-boss, <f>-boss-a<k>). New towers carry tower.mobs = 1; saves without it are mobs 0 and keep the old mix.
- **Per height:** Short: zone variants look only (no drops, no glow), no elites, no new kinds, no bosses. Tall: elites from zone 2, the new kinds, bosses in zones 3 and 5. Skyscraper: everything, bosses in zones 1–5. Variant drops (snacks, supplies) only on Tall and up, modelled in balance.mjs. The zone-2 lanyard is a plain ID badge in a colour unlike the keycard; lab glow only shows with Mk II.
- **Boss floors** follow a fixed rule (no random draw): the floor before the zone's last relay landing (Skyscraper 19/39/59/79; Tall 29), and the Doorman on floor H−1 in his own arena, never on the Street Doors run. Never on a landing, set piece, teaching floor, rescue, Nick or secret floor. Tall gets the Specimen and the Doorman (no Santa). Boss drops come from the Arsenal stream by tier: zones 1–3 rare, zone 4+ rare or legendary.
- **Boss arenas never strand you:** the arena door seals on entry and lifts by 90 s (like the siege); lifting doesn't kill the boss, which stays in its arena. Boss damage persists across lives (delta boss: {hp, dead}); adds are transient. Every hero's own weapon can hurt every boss (the Specimen's sacs hang within claw reach from a platform). A body that falls in the arena rises outside its door. Save and quit mid-boss keeps HP, clears adds, resumes at the arrival stairs with the door open.
- **Bosses are fair:** fixed 56-px-tall frames, arenas with no duct; a boss charge's damaging box is at most 24 px tall (head-down) so the jump clears it, or the arena has a 40-px ledge with a 0.6 s tell. Bosses never fit doors (40 px). Brute rules apply.
- **Elites:** one modifier per zombie, at most one elite per room; none on riot zombies, mascots, swarms, bosses or set-piece crowds (the Street 16 stay the same). Armoured front takes ⅓ damage with sparks (not zero) and a shove turns it around. Ragers lose the trail on arrival like everyone else; "never stops" is within one visit; no rager runners, and rager speed is capped at the hero's 90 px/s. Tough = a 2-px outline and scars, not scaling. Each elite has one strong cue: its own outline colour instead of the green glow (armoured steel, rager red, tough gold, toxic green; burning keeps its flames) plus its overlay and a map icon.
- **Riot shield** blocks pierce; Arsenal pull, freeze and stun work on riot zombies under the usual caps.
- **Hazards:** janitor wet patches ≤32 px and 6 s, never within 48 px of stairs, shaft doors, grate climb props, balcony edges, escalator ends or lasers; wet floor only lowers deceleration (top speed and jump unchanged). No gas or burn source within 48 px of a way in. Burning and gas are transient (cleared on a floor change, landing or Save and quit). A swarm bursts only from a room-side grate while the hero is in that room, at most one per floor, small crawlers on 1 HP.
- **Art:** small crawlers downscaled from the crawler's raw mock at a fixed factor (no generation). Specimen: idle pulse 2f plus sac burst. Mascot: walk, wobble, collapse. Bosses mocked first next to the brute and the anchor and checked at 1× and phone scale. Sounds: shield clang, armour ping, ignite, gas hiss, briefcase whoosh, mascot squeak and rip, janitor squeak, grate burst, 5 boss stings (the name card reuses hero-sting). About $9–10.
- **Proof:** gen-check adds Short snapshot equality (5,000 seeds), mobs:0 rebuild equality, boss floor and tier assertions per height (boss door modelled as a siege door), no hazard spawns near ways in, mob rebuild equality. A mob soak via the debug hook: each kind × elite, each boss × all 8 heroes killed with god off within a time limit, dying in the arena then the next life, Save and quit mid-boss then resume. save-roundtrip covers the boss delta. play-route gets a flank-or-kick rule and plays one Tall boss floor and the Doorman by real input.


*As built (2026-11-28):* `src/mobs.js` (DOM-free: stats, the boss table, boss floors, zone variants and their drops, the post-pass), `src/mobsfloor.js` (every behaviour on a live floor, mixed into the Floor), `src/mobsart.js` + `src/mobsfx.js` (looks, the boss bar and name card), `data/rooms/boss-arena.json`. Where reality differs from (or fills in) the rules above:
- **Generation:** `generateTower({ mobs })`; new towers are `tower.mobs = 1`, a save without the field restores as mobs 0. With mobs 1 on Tall and up, the skeleton marks the boss floors (the rule above: Tall 29 Specimen and 49 Doorman; Skyscraper 19/39/59/79 and 99), `placeSpecials` keeps rescues, Nick, secrets and the quiet atrium pair off them, and `fillFloor` pins the **boss-arena** template (240 px, no duct, no features, no spawns, breach refused, a 48 px catwalk 28 px high in the middle) between the arrival stairs and the stairs down when it fits. Its doors are ordinary doors (the graph passes them, like the siege's). The post-pass then runs after the Arsenal: kind swaps (Tall 12-18%, Skyscraper 14-20% of ordinary shamblers and runners by zone; riot and exec zone 2+, janitor 3+, mascot 4+ and only in rooms 128+ px), elites (Tall 7-16% from zone 2, Skyscraper 5-17%, guards x2.2 and mostly armoured; burning/toxic never within 48 px of a way in), a swarm grate on 40% of zone 4-5 floors (a room-side grate 48+ px from every way in), the boss (`fd.boss`: type, x, its reward from `towerPool` by tier, never one an earlier boss in the tower drops while another fits (towers carry `drops: 1`; a save without it keeps its old picks), supplies 12 + 3 a zone, the Middle Manager's desk). Short and every mobs:0 tower are byte-for-byte the build before (gen-check).
- **Numbers:** riot 5 hp (a kick: shield up 1 s and 0.35 s stun), mascot 20 (a wobble and squeak every 5; the costume heap stays, its shambler is saved as `<id>-in`), exec 3 (keeps 56-110 px, a briefcase every 2.1-2.7 s for half a heart), janitor 4 (a 1.05 s slide at 135 px/s, 3.2 s apart; patches merge up to 32 px), swarm crawlers 1 hp, bite half a heart, only crouched shots hit them. Bosses (health raised in bug check 2 so a fight with the own gun lasts about 20-30 s, every hero still winning inside the 90 s seal in the mob soak): Maitre d' 80 (bottles half a heart every 3.1 s, 2 party-goers every 9 s, 4 at most), Middle Manager 64 behind a 40x30 desk fortress (solid: blocks shots; you climb it; blasts break it, 10, each blast taking at least 5, so two grenades or one drum; his staplers reach the whole arena, every 3.3 s; his 2 adds every 11 s come in on the hero's side of the desk, never behind it), Specimen 48 = 4 sacs of 12 (unchanged: a sac bursts acid as it goes; a bloater every 8 s, 2 at most; a goo drip on the hero's spot with a 0.6 s drip tell; a lash at anyone standing up under it), Mall Santa 70 (3 small crawlers flung every 10 s, 4 at most), Doorman 110 (0.6 s roar, re-aimed at a hero who slips behind it until its last 0.15 s; 205 px/s head-down charge whose damage box is 14 x 24 px with its top 27 px off the floor, a wall stun 2 s, a ram dazes it 1.2 s). Every boss swipes up close (0.4 s tell, a heart, 1.6 s apart; Santa 2.2 s). No dead zone at arm's length: the Doorman swipes inside 30 px and walks in from 24; the Maitre d' and Santa step in to swipe when the hero stands just out of reach for half a second. On sealing, any other zombie in the arena (a wandering mascot, a drift-in) is put out through the nearest door. Blasts take 10 from a boss (rocket 8, grenade 3), the Overload 30%, the One-Liner 40%; an axe does 3; freeze only slows.
- **Arena:** seals when the hero is 20 px inside with the boss alive; zombies caught in the doorway are pushed out; lifts at 90 s ("The seal lifts. It is still in there") or when it falls; once lifted it stays open for that visit; the next visit seals again. Its seal is never saved (Save and quit, a death: the doors go back as they were). The name card plays once per survivor per boss (the floor waits; any button after 0.45 s). The boss bar sits top centre with a padlock and the seconds left. A boss outside its fight walks back to its spot; adds are `z.add` (never saved, gone when it falls). Bodies that fall in the arena rise outside its nearest door.
- **Elites in play:** front = a hit travelling toward its face; armour takes 1/3 unless it's a blast; a kick from the front turns it round (0.6 s stun). Burning bite: half a heart 1 s later (2 s of flames, cleared with the floor). Toxic: a 22 px cloud 3 s, half a heart a second. Burning's death burst: half a heart within 22 px. Looks: outline recolours baked into sheet variants (`v:<variant>|e:<elite>`), the helmet and vest baked onto armoured frames (vest clipped to the body), tough's second pixel of gold outline and scars, a rager's red eyes and shake; flames and gas drawn live. Mk II+ map: a crown over a boss (shown on its floor even before you get there), an elite's mark in its colour; new kinds have their own map icons.
- **Variants:** the id hash picks them at draw time (`variantOf`); on Tall and up caterers drop a snack and shoppers 2 supplies (saved as `delta.mobLoot`), lab coats glow under Mk II silhouettes. Not modelled in a balance script (there is none in tools/).
- **Saves:** delta gains `boss {hp, dead, deskHp, deskGone}`, `swarmDone`, `mobLoot`; old deltas default them.
- **Sound Check:** the Zombies tab has 18 more pads (30): each kind, elite and boss doing what its sound is for, bosses with their name.
- **Proof:** `node tools/gen-check.mjs 1000` PASS (Short and mobs:0 fingerprints against tools/fixtures/pre-mobs-fingerprints.json from 529136c, 1,000 seeds a height; mob rebuilds every 10th seed). `node tools/mob-soak.mjs` PASS: 44 kind x elite runs, the swarm, drift-ins, all 5 bosses x 8 heroes x (a found weapon / own weapon only) = 80 fights won with god off inside 90 s by tools/boss-brain.js, dying in the arena then the next life, Save and quit mid-boss then resume. `node tools/save-roundtrip.mjs` PASS (the boss delta, a burst swarm, mobLoot, an old Tall save as mobs 0). Real keys in Chromium: seed 555 Short floors 1-6 in one life; Tall seed 4292 floor 29 (the Specimen, the whole floor) and the Doorman on 49 (design/solutions/route-run-mobs-*.txt).

Zombies never leave their floor. Only the current floor and the ones above and below are simulated; the rest are saved as they were.

**Security:** wall **turrets** (sweep the room and shoot anything that moves, zombies too; shoot or kick the control box to turn one off), **laser tripwires** (low beams: jump; high beams: crouch; breaking one sounds an alarm that wakes the floor and shuts its lockdown doors for 20 s), **lockdown doors** (close on alarm, or hold a trapped survivor; opened by a wall switch, or from the inside with Use; the Alarm Siege's copy room is the one exception, and it lifts on its own). (The UV lamps are gone: issue #19.)

### The difficulty curve

- Each zone brings in one new enemy or hazard and raises the density a notch (zombies per room 0 to 2 in zone 1, up to 3 to 6 in zone 5).
- A Short tower squeezes the five zones into 25 floors, so it ramps faster; a Skyscraper gives each zone 20 floors to breathe, with a set piece and rare rooms to break them up.
- **Easing the pain** (note: with Respawns On, drift-ins and the cleared-floor sprint are replaced by "The way back" rules): generous hitboxes (bites hit only within the mouth area), 1 s of flashing invulnerability after a hit, 4 to 5 hearts per hero, snacks and medkits, a dead survivor's keys and weapon are always recoverable, relay landings remove the long walk back, and **sprinting on cleared floors**: on a floor the map shows as clear (every room seen, no known living enemy), heroes move 1.5× faster and a route arrow points to the stairs down. A drift-in zombie, once seen, ends the sprint on that floor until it's dead. *As built (the way back):* with respawns in play there is no sprint, no route arrow and no "Clear" on the HUD or the map below the deepest floor; with Respawns off the sprint and arrow return and nothing drifts in; on a slot's first tower until landing 5 is powered, the old rules (drift-ins, sprint) run.
- **Drift-ins:** each time a survivor sets out, up to 3 zombies of the zone's kinds wander into cleared floors between where they start and the deepest floor reached (one per floor, nearest first), so a cleared path is safer, not empty.

### The first minute

On a new save slot, New Game skips Tower Select (it's a Short tower; the crew is Deuce, Mags and Whisper) and opens on the Roof, where the player picks who goes first (Deuce is highlighted as next in line; the monitor says "Radio check. Nobody has gone down yet. Pick who goes first and send them."). The picked survivor runs across the roof to the stairwell door (about 3 s, skippable after 0.5 s), the hero card plays, and the game opens on floor 1's arrival stairs, with a 4-second controls strip for the device in use along the bottom, not blocking play.

- **Floor 1 (hand-built):** the first door hides one sleeping shambler (a sign: "Ease it open: Use"); inside, a second sign: "Asleep? Takedown: silent {use}". The next room has a fuel drum among three awake shamblers ("Shoot the drum"). The last room before the stairs holds four sleepers in a long hall ("Loud wakes them all"): a kick there wakes the hall and the room behind you; a quiet open lets you finish them one by one or slip past.
- **Floor 2 (hand-built):** a door with a sign "Crouch to listen": a listen says "1 awake", and the runner is right behind it, facing you ("Kick it in"); kicking stuns it, easing it open gets you bitten. Then a vent over a turret hall, and the stairs.
- **Floor 3** is the Penthouse Party; procedural floors start at 4.
- Signs are drawn in code, naming the right key or button for the device.

## The crew

All heroes share the same run speed (90 px/s) and jump (40 px), so one set of recorded traversals fits them all; only UNIT-9 can't use vents. Each has hearts, a signature weapon, a Workshop alternate weapon, a special, three voice lines and a short bio.

| Hero | How you get them | Hearts | Weapon / alternate (Workshop) | Special | Character and look |
|---|---|---|---|---|---|
| **Deuce** | Starting crew | 4 | Dual pistols, fast, light / **Twin hand cannons**: slow, heavy, pierce one | **Roll** (3 s): dodge through enemies, untouchable | Cocky ex-stuntman. Brown leather jacket, quiff. |
| **Mags** | Starting crew | 5 | Pump shotgun, short range, knockback / **Double-barrel**: two-shot burst, wider spread | **Slam** (6 s): shoulder charge that breaks ordinary doors and shoves a room | Building maintenance chief. Orange overalls, tool belt. |
| **Whisper** | Starting crew | 4 | Silenced pistol: silent, double damage on unaware enemies / **Silenced SMG**: silent, automatic, lighter | **Smoke** (10 s): zombies lose track of her for 3 s | Quiet security analyst. Grey suit, red tie. |
| **Kaboom** | Workshop unlock, then rescuable | 4 | Grenade launcher, lobbed arcs / **Cluster launcher**: splits into 3 small blasts | **Breach charge** (2 a life): blows a hole to drop one floor (rules below) | Demolitions expert. Yellow hard hat, bandolier. |
| **Patch** | Workshop unlock, then rescuable | 4 | **Hacked defibrillator**: a short-range stun jolt / **Code Blue**: a shock ring all round her (see "Patch's kit") | **Patch up** (once a floor): heals 2 hearts (Patch's own; it heals only her) | Paramedic. Teal scrubs, white cross. |
| **Nick "Bare Knuckles" Kowalczyk** | Always trapped in zone 1 or 2 of every tower, floor 4 or deeper; once found, pickable as starting crew | 5 | Snub-nosed revolver and machine pistol, short bursts / **Lever-action rifle**: slow, pierces a row | **Elbow drop** (6 s): a jumping slam that stuns a group | Barefoot off-duty cop, hates heights, talks to himself. Stocky, big moustache, dark curly mullet, white torn grimy undershirt, badge on a lanyard, one bandaged bare foot. Hurt by broken glass. Shouts **"Giddy-up, deadheads!"** when rescued and every time he sets out. |
| **UNIT-9** (secret) | Find the keycard on its lab floor (zone 3) and power up the robot in its charging bay | 5 | Arm laser, pierces a row / **Arc zapper**: chains to 3 enemies | **Overcharge** (15 s): a shield that blocks all damage for 3 s. Immune to acid. No vents. | Polite old lab security robot, slightly glitchy. Pale blue casing, one red eye. |
| **Countess Vesper** (secret) | Find the vault key in the zone-4 records room, open the vault, wake her from her coffin | 4 | Claw swipe (melee), heals ½ heart per kill / **Bat swarm**: short-range homing bats, same healing | **Mist dash** (6 s): turns to mist and passes through one ordinary closed door; untouchable | 300-year-old vampire, bored and dramatic. Black gown, crimson cape. **Weakness (issue #19): snacks and medkits don't heal her**: she heals only by feeding (claw and bats, ½ heart a kill; her Bite takedown too). Use on a snack or a medkit gets a small "not for me" (a BLEH, a hiss, a line) and the item stays on the floor for the others; she never uses the Workshop medkit, and the Roof's vending machine won't sell to her. Patch's **Patch up** heals Patch only (it's her own special), so it never heals Vesper either. |

- **Starting crew:** 3 survivors (4 with the Workshop kit), picked from the heroes you have unlocked (at first: Deuce, Mags, Whisper). A type may be picked twice (never a secret hero): the second is a **newcomer** (below), shown on Tower Select as "Newcomer".
- **Rescues:** about one trapped survivor every 4 floors, plus one waiting at every second relay landing (it joins when the landing is powered), each a random unlocked type, plus Nick. Rescuing one adds them to the crew for this tower. Secret heroes, once found in any tower, can be starting crew later. A secret hero is in a tower at most once (issue #18): a random roll of a found secret goes to one of the other types while that hero is in this tower's crew or their own spot (Nick's floor, the charging bay, the coffin) is in the tower, so they are met there; and if one of them is already in the crew (picked for the starting crew), whoever is trapped at their spot is one of the other types (tools/newcomer-check.mjs: 990 towers, every rescue taken, each secret exactly once).
- **A mix early, not a pile (requests 76–82):** floor 1 is a calm start (no rescue, no hidden room, no weapon). Floors 2–5 always hold a weapon to find (beyond the hidden room's own), a hidden room, and a rescue (or Nick). Rescues never land on floors 1–2; Nick is on floor 4 or deeper (still zone 1 or 2), and he is his block's rescue, so that block has no other; every rescue, Nick included, is at least 3 floors from the next wherever the blocks allow. Applies to every tower, saves included (no compatibility layer: a tower in progress may shift when it loads). The trap room's wall switch sits 36 px out from its door when the neighbouring room has clear wall there (else the old 20 px), and any switch someone needs (a trap room's, a shut lockdown's) is drawn on a hazard-striped plate with a pulsing glow.
- **Clearer in play (requests 83–98):** a lockdown (a trap room's door, or an alarm lockdown mid-room) is drawn side-on as a steel bulkhead slammed down out of a ceiling housing into your path (striped foot, red light), not a door facing you; open, it's pulled up into the housing. Found weapons sit 30 px clear of any door and are drawn last, over doors and walls, on a warm pillar of light with a glowing floor in their tier's colour, a bob and a sparkle. A body thrown by a blast hits a closed door, shut lockdown or wall and drops back off it. Switching on the security cameras pops a CCTV panel for 4.5 s showing the floors that just went onto the map, each as a monitor strip of its rooms and contents, and the toast says so for 5 s. Buying an alternate weapon puts it in that hero's hands at once; the Roof panel's weapon row has a gold SWAP chip to switch back and forth, and the crew card's row reads "Switch to: <the other>" under "Carrying: <weapon>". The portraits no longer flash "TAP AGAIN" (a second tap or Send still sends).
- **Height names (requests 99–103):** the heights are shown as **Low-rise** (25), **High-rise** (50) and **Skyscraper** (100) (saves still use short/tall/sky); the title's Continue reads "Continue: floor 7 of 25" and a Load row "Low-rise, floor 7 of 25".
- **Named newcomers (request 71):** heroes are people, so there's never a "Mags II". A rescue whose type is a hero you've unlocked who isn't in this tower's crew yet (never sent out or lost here) is that hero. Otherwise it's a **newcomer**: a new person who fights like that hero, with the type's whole kit (weapon and alternate, takedown, special, hearts, Workshop upgrades) but their own name, voice, lines and look. Nick and the secret heroes are always themselves. Decided when they join, in `newcomers.js` (towergen's draws are untouched): a hash of the rescue's id and the tower seed picks one of **16 personas** that fits how the type's sprite reads (Deuce and Kaboom read male; Mags, Whisper and Patch female), never one already in this tower, each with an original name, a voice of its own (none of the heroes') and 3 spoken lines (set out, rescued, Overload) plus 2 text quips: Big Lou (retired boxer), Tex (trucker), Benny (pizza courier), Gus (night-shift janitor), Marty (nervous accountant), Rocco (wants to be one of the pros), Ray (mall security), Nigel (temp), Rosa (short-order cook), Dot (switchboard operator), Jo-Jo (aerobics instructor), Candy (stunt double), Vera (cabbie), Lorraine (receptionist), Peg (bowling champ), Gina (hairdresser). Once a tower has used every fitting persona, a newcomer gets a fresh 80s name from a reserve list (16 per read) with one of those voices; names never repeat in a tower. Their **look** is one of 5 recolours of the type's sheets, risen body and portrait (skin tone, hair, overalls/jacket/suit/scrubs/hard hat), done in code at load by exact colour swaps (cached, nearest-neighbour, outline and weapon untouched), never the same as another newcomer of that type in the crew while one is free. The crew card says "Fights like Mags" with Mags's face; the Roof's loadout card says it beside the name. A risen newcomer keeps their colours. Old saves: a "Mags II" loads as a newcomer, name and look from its crew id (tools/save-roundtrip.mjs, fixture tools/fixtures/old-save-duplicates.json); tools/newcomer-check.mjs plays every rescue of seed 555 and 60 more towers. The Sound Check has a **Newcomers** tab (after Crew) with all 48 lines, each shown on a type and look the persona fits; newcomer lines load after the loading bar.
- **Weapons:** each hero carries their signature weapon or, once bought, their alternate (chosen on their crew card). Both have unlimited ammo. A **found heavy weapon** (flamethrower: 6 s of fuel; rocket launcher: 3 rockets), from armory labs and gun lockers, takes over Fire until it's empty (an empty click), then the hero goes back to their own gun. Any hero can carry one.
- **Breach charge rules:** it works only where the room below has a way out (a red X shows where it's refused: over landings, the street floor, atriums, vaults, trap rooms and set pieces, so no one drops into a sealed pocket). The hole stays.
- **Mist dash rules:** only through ordinary doors (never lockdown, locked or vault doors), landing in the next room.

### Patch's kit: the hacked defibrillator (requests 116–119)

Patch is a paramedic, so she fights with what's in the ambulance: a defibrillator she's rigged to fire. It replaces the nail gun and nail spray (which had no reason to be hers; the found **Framing nail gun** now has nails to itself). Her hearts, special (Patch up) and takedown (the paddles, "Clear!") are unchanged.

| | Hacked defibrillator (signature) | **Code Blue** (alternate, Workshop) |
|---|---|---|
| What it does | A jolt from the paddles to the **nearest** zombie in a reach box **100 px ahead and ±45 px up and down** from her chest (the `melee()` box style, not a level shot), so a ceiling hanger, a crawler or a boss behind a desk inside that box is hit. Instant, no projectile. | She slams the paddles together: a **shock ring** out to **70 px on both sides**, hitting everything in it, front and back. In a vent it hits only ahead (no hits through the duct). |
| Numbers (mob-soak and balance confirm) | 1.5 damage, a jolt every 0.3 s held (5 dps, the nail gun's, at half its reach); **jolted**: an ordinary zombie is held in place 0.25 s, an elite (and a brute or mascot) 0.15 s; bosses get a hit flash only (never an interrupted attack) | 2.5 damage to each, knockback 90, jolted 0.6 s (elites 0.3; bosses a flash); one ring every 0.8 s held |
| Role | Hold a doorway: a rush stutters on each jolt, so she can wade in without the nail gun's reach | Her "get off me" button when surrounded, which no other hero has |

- **Tuned in the build (2026-12-06):** the ordinary hold went 0.3 → 0.25 s so it is shorter than the 0.3 s gap between jolts, as the rule below says. Code Blue went 1.5 damage / 1.0 s / hold 0.8 (elites 0.4) → 2.5 damage / 0.8 s / hold 0.6 (elites 0.3): at 1.5 dps Patch lost to the Doorman, the Middle Manager and the Specimen with it; at 3.1 dps she beats all five (mob-soak 2b), still well under the defibrillator's 5 dps on one target.
- **Jolted is not stunned.** It's its own short hold (`z.jolt`): the zombie stops moving and attacking, but it doesn't double damage the way a stun does (floor.js `damageZombie`), it never cancels a boss's wind-up, and it's always shorter than the gap between jolts, so nothing is locked forever. The Riot zombie's shield blocks a jolt from the front, as it blocks shots.
- **Looks and sounds unlike UNIT-9's Arc zapper** (a cyan bolt chaining between three, far away): two short white-yellow arcs leap from both paddles to the one target, a big spark burst there, a 1-frame screen tick; its own sound (a charge whine and a snap), never arc-zap. Code Blue: a white flash on her, an expanding white-yellow ring with sparks, a deep "thoom" and crackle.
- **"Clear!"**: about one jolt in six she shouts it (the existing vo/patch-clear), never within 4 s of the last and never while her takedown line is playing.
- **She's drawn holding paddles:** her sprite's gun pixels are hidden (the `bare` variant already used for heavy weapons) and two paddles with a coiled cable are drawn in code at the frame's hand point, the same in every frame, both weapons (Code Blue's paddles glow brighter). Her portrait, loadout card and the risen Patch use the same rule. New small icons (imagegen2): defibrillator and Code Blue, for the Workshop, crew card and loadout.
- **Words:** crew card and Workshop say what each does and **"Short range: stay close"**; Sound Check gets the jolt and Code Blue pads in place of the nail gun and spray (the found Framing nail gun's pad stays).
- **Saves:** crew members store `sig`/`alt`, not weapon ids, so old saves and newcomers who fight like Patch get the new kit with no migration.
- **The bots and the proof:** the weapon carries a `reach` the route and boss bots respect (close to about 70 px, fire only in reach); tools/mob-soak runs Patch with **both** weapons against every boss and asserts each boss's hittable body is inside the reach box from the bot's standing spot (Specimen from the catwalk, Middle Manager from his desk); balance re-run; every room route replayed and a whole tower run by real keys.

### Signature takedowns (request 28)

Same rule for everyone (asleep, or unaware with its back to you; instant and silent; brutes only stunned 2 s), but each hero finishes in their own style, about 0.3 to 0.5 s, from generated animation frames on the anchor style plus a sound:

| Hero | Takedown |
|---|---|
| Deuce | Flip into a heel-drop |
| Mags | Pipe-wrench clonk |
| Whisper | Quiet pistol-whip from behind |
| Kaboom | Hard-hat headbutt |
| Patch | Defibrillator paddles: "Clear!" and a zap |
| Nick | One bare-knuckle haymaker |
| UNIT-9 | Clamp-and-crush grip with sparks |
| Vesper | A quick bite (her usual ½-heart heal on kills) |

The hero card names it ("Signature takedown: Defib"). Risen versions don't take down.

*As built:* three generated frames per hero over the 0.4 s move and their own sound (`takedown-<hero>`), plus code-drawn extras on the cosmetic stream: Patch shouts "Clear!" (vo/patch-clear) with a CLEAR! word, a blue-white zap and sparks; UNIT-9 throws hot sparks (KRNCH); Whisper's pistol-whip gets a white tick of a flash (THOCK); Mags CLONK, Kaboom BONK, Nick POW, Deuce WHAM with a dotted flip arc (his frames are lifted off the floor so the flip reads airborne); Vesper's bite heals half a heart, as her claw does. Named on the hero shot and the crew card. The Sound Check's Crew tab has a pad per takedown that plays the hero's move on a sleeper.

### Found weapons: the Arsenal (requests 41–42)

A pool of **24 found weapons** (replacing and including the old two heavy weapons), so every tower plays differently. All names and looks are original; the 80s-movie winks are in descriptions and feel, never borrowed names.

**Rules**
- **Seeded per tower:** the tower seed picks which ~10–14 of the 24 appear in this tower and where (same tower = same loot). Rarity tiers: common (zones 1–5), uncommon (zone 2+), rare (zone 3+), legendary (zone 4+, hidden rooms, set pieces). Every tower has at least 2 rares.
- **Where:** gun lockers, armory labs, supply crates (small chance), hidden rooms (always one), set-piece rewards (siege lift, breach, atrium), rescued survivors sometimes hand one over, and fallen crew carry theirs (recover it from the risen body).
- **Never two lying on one floor (issue #6):** a floor holds at most one found weapon lying there (a gun locker's, an armory rack's, one by a crate, a cache); a set piece's reward, a hidden room's own and a rescued survivor's hand-over don't count. Where the rolls gave a floor more, the best stays (higher tier, then a rack, a locker, a crate) and the rest go (a locker then holds supplies), before the tower's rares and the early weapon are pinned (they go only to floors without one). gen-check checks it. **A little more common without one:** when a survivor carrying no found weapon first comes onto a floor with none lying there (not floor 1, set pieces, landings, boss floors, teaching floors), a seeded roll (`arsenal.js bonusWeapon`, hash(seed, 'arsenal', 'bonus', n), 20%) may put a common or uncommon from the tower's pool on a reachable spot; the floor records the roll (`delta.armsRoll`) so it's made once.
- **Never the same one again and again (issue #21):** no found weapon turns up twice on one floor, counting every source (lockers, racks, crates, hidden rooms, caches, set-piece rewards, hand-overs, boss drops and the bonus roll), and as far as the tower's pool allows none repeats within 3 floors. A last pass over the finished tower (`varyArsenal`, stream `hash(seed,'arsenal','vary',n,spot)`) changes which weapon a spot holds, never where the spots are: a repeat picks again, its own tier first; only a repeat on the same floor may go outside the pool, and the tower's two pinned rares stay rare. The bonus roll steers round the same floors live, weapons dropped there or on a risen body too (a survivor's own weapon is theirs and stays). New towers carry `arms: 1`; **a tower already being played (no flag in its save) keeps every weapon it has**, bonus rolls included. gen-check and save-roundtrip check both against the build before it (`tools/fixtures/pre-variety-weapons.json`).
- **Carrying:** one found weapon at a time, on top of the hero's own gun. Fire uses the found weapon while it has ammo; then it's dropped with an empty click and the hero's gun is back. Picking up another offers a swap (Use); the old one drops where you stand. A carried weapon is kept when riding up to the Roof and travels with that survivor.
- **Ammo** is fixed per weapon (shots, seconds of fuel, or swings for melee: melee weapons break after N kills) and shown on the HUD with the weapon's icon.
- **Gun Rack** (Roof button and Settings > Gun Rack): every weapon ever found, across towers, with its icon, name, one-line description and rarity; unfound ones are silhouettes. Saved per slot. "New!" badge on the Roof when one was found this life.
- **Determinism:** where weapons spawn and their gameplay (damage, spread, pierce, knockback) use seeded gameplay streams; muzzle flashes, casings and sparkle use the cosmetic stream.
- **Noise:** each weapon is silent or loud (wakes neighbours) as listed.

| # | Weapon | Tier | Ammo | What it does | Noise |
|---|---|---|---|---|---|
| 1 | Fire axe | common | 8 kills | Melee, one-hit on non-brutes; opens doors quietly in one chop | silent |
| 2 | Golf driver | common | 10 kills | Melee swing that launches a zombie down the hall (hits others it flies into) | quiet |
| 3 | Office staple gun | common | 40 | Rapid tiny staples, low damage, a little stun; silly | silent |
| 4 | Framing nail gun (issue #6: replaced the leaf blower, which wasn't much of a weapon) | common | 30 | Rapid quiet nails (0.7 damage, 0.16 s apart); one that hits a zombie standing within 14 px of a wall or a shut door behind it pins it there 1.2 s (brutes don't pin). Old saves' leaf blowers (carried, lying on a floor, on a risen body, in the Gun Rack) are nail guns | quiet |
| 5 | Fire extinguisher | common | 3 s | Foam: they moonwalk back, slip on the slick floor, bowl each other over and lie flat, open to a takedown; the empty canister takes off by itself | quiet |
| 6 | Champagne cork cannon | common (Penthouse only) | 6 | Pops corks that bounce off walls, fizz on hit | loud |
| 7 | Sawed-off double | common | 8 | Huge short spread, big knockback | loud |
| 8 | Crossbow | uncommon | 6 | Silent bolts that pierce one and pin it to the wall | silent |
| 9 | Flare gun | uncommon | 4 | Lights a dark room for 6 s (reveals it) and sets zombies burning | loud |
| 10 | Pizza-cutter disc launcher | uncommon | 8 | Spinning blades that slice through two and bounce off one wall | quiet |
| 11 | Tennis-ball cannon | uncommon (zones 3–4: hotel courts) | 15 | Rapid balls that bonk and stun 0.5 s, bounce everywhere; silly | quiet |
| 12 | Bowling ball launcher | uncommon | 3 | A heavy ball that rolls along the floor through a whole row | loud |
| 13 | Big iron revolver | uncommon | 6 | Slow, hits hard, pierces three | loud |
| 14 | Acid squirter | uncommon (zone 3+) | 5 s | Bloater juice stream; leaves acid puddles | quiet |
| 15 | Harpoon gun | rare | 3 | Pierces, pins, and drags the zombie back to you | loud |
| 16 | Holy-water super-soaker | rare | 6 s | A stream that burns zombies fast (and hurts Vesper, who won't use it) | quiet |
| 17 | Freeze ray | rare (labs) | 6 | Freezes for 3 s; frozen zombies shatter on any hit | quiet |
| 18 | Fire hose | rare | 6 s | A hard jet that shoves a crowd back and puts out burning things; huge splash | loud |
| 19 | Gravity grenade | rare | 2 | Pulls a crowd to one point, then pops | loud |
| 20 | Chainsaw | rare | 8 s | Revs, shreds anything in front, splatter; slows you a little | loud |
| 21 | Saxophone blaster | legendary | 5 | A smooth sonic blast that knocks a room back and stuns 2 s (80s wink) | loud |
| 22 | Mini-gun | legendary | 6 s | Spins up 0.5 s, shreds, pushes you back | loud |
| 23 | Boombox | legendary | 3 | Set it down: it blares, stunning and pulling every zombie in the room to it for 4 s | loud |
| 24 | The One-Liner | legendary | 1 | A gold handgun: one shot that kills anything in a line (brutes too), the hero says a quip, freeze-frame | loud |
| — | Flamethrower, Rocket launcher | rare | as before | Kept from before, now part of the pool | loud |

(26 in all with the two kept heavies.)

**Rules settled in review (2026-11-27):**
- **Swap weapon** action toggles between the found weapon and the hero's own gun (fresh press): Q (WASD) and / (Arrows), pad R3 or a tap of L1 (L1 held stays Overload), touch: tap the found-weapon icon in the HUD (≥44 CSS px). Fire uses whichever is in hand, so legendaries can be saved and Whisper can stay silent. Shown in the HUD, hint strip, Controls screen and How to play.
- **Seeded streams of their own:** the tower's pool from hash(seed,'arsenal'), each floor's placements from hash(seed,'arsenal',floor,reroll); existing floor draws are untouched (old saves rebuild the same). Hand-over weapons are decided at generation (fd.survivors[i].weapon). At least 2 rare spots pinned in zone 3+. gen-check asserts: ≥2 rares, tiers per zone, cork cannon zone 1 only, every weapon spot reachable, rebuild = same weapons.
- **Against brutes:** never moved (no pull, drag, launch or knockback); freeze slows a brute to half speed 3 s and never shatters it; pins and stuns capped at 2 s; chainsaw does normal damage; only the One-Liner kills a brute outright.
- **Exact rules:** Fire axe: ordinary doors only, door comes off silently, no stun, 1 charge; never lockdown, trap, vault, locked or siege doors. Flare gun: sticks to a closed ordinary door (or wall) and lights the room behind for 6 s; the black box records it as seen and its sleepers wake (loud). "Quiet" = wakes only its own room. Crossbow pin 2 s. Harpoon pulls without pinning. A hand-over goes to the rescuer with the usual swap prompt.
- **Forced movement** (hose, sax, driver, gravity grenade, boombox, harpoon) uses the normal body physics: stops at closed or sealed doors and at drops, never crosses a balcony or shaft, never moves a siege-wave zombie out of the copy room. Mini-gun recoil is look-only; the chainsaw doesn't slow the hero (0.3 s rev-up instead). Heroes' movement is unchanged, so recorded traversals still hold.
- **Melee look:** a code-drawn 3-angle swing of the held sprite around the hand point with a 1-px smear arc; the hit lands on the middle frame. Two-handed weapons use the second anchor (handFront) at a fixed 20–28 px. The boombox has a world prop.
- **Saves:** slot gets rack: [weaponId] and rackNew (default empty/false for old slots). Placed/thrown weapons and freeze/pin states are transient (cleared on Save and quit). HUD: "×8" for kills, a bar for seconds. Each weapon has a short name (≤12 chars) for the Use label.
- **Vesper** heals only from claw and bat kills. The hero's own acid puddles don't hurt the hero.
- **Crowd-control caps:** boombox pull/stun affects at most 8 zombies within 96 px; the Atrium reward is never a legendary. The One-Liner stays as is.
- **Gun Rack lines:** every weapon has a one-line description with an original 80s-action wink (e.g. Chainsaw: "Groovy. Some assembly required."; One-Liner: "Make it count. Then say something cool.").
- **Proof:** an Arsenal soak via the debug hook (give each of the 26 on a fixed seed, fire at a shambler, a brute, a drum, a closed door and the siege room; no errors, ammo to 0 and drop, noise as the table); save-roundtrip covers melee charges, a risen body carrying a legendary, the Gun Rack and a ride up; the route bot never picks up weapons (or swaps back). Added to the Definition of done.

*As built (2026-11-27):* `src/arsenal.js` (the table, tiers, Gun Rack lines, the tower pool and placement), `src/arsenalfloor.js` (every behaviour, mixed into the Floor), `src/arsenalart.js` (art and code-drawn looks), `src/screens/rack.js` (the Gun Rack). Where reality differs from the rules above:
- **Pool and spots:** 10–14 a tower (3–4 commons, 3–4 uncommons, 2–3 rares, 1–2 legendaries, topped up at random), placed after every floor is built: what a gun locker or armory rack holds (the floor's own roll still decides *whether* it holds a weapon), one in every hidden room, a 7% chance beside a supply crate, the siege reward (drops on the reachable floor nearest the copy room's middle when the lockdown lifts), one in the breach room and one on the Atrium concourse (never legendary), and a 35% chance a rescued survivor hands one over (into empty hands; else it's put down at the rescuer's feet with the swap prompt). A locker or rack no one can reach (behind a one-way ledge) gets no weapon. If fewer than 2 rares landed, spots in zone 3+ are upgraded, else a "cache" item is added on a quiet zone 3+ floor. Tiers: commons zone 1+, uncommons 2+, rares 3+, legendaries 4+ (weighted up at hidden, siege and breach spots); cork cannon zone 1 only, tennis gun zones 3–4, acid sprayer 3+, freeze ray zone 3 (the labs) only. Old saves get the same floors (gen-check compares 3,000 towers' non-weapon content with the build before), and their unopened lockers now hold Arsenal weapons.
- **Carrying:** `crew.heavy = { type, ammo }` as before (flamethrower and rocket keep their ids) plus `crew.hand` ('found' | 'own'; a save without it means found). The weapon drops the moment it runs dry (an empty click and it falls), not on the next press. Fresh-press only for the boombox, gravity grenade and One-Liner (holding Fire never wastes them).
- **Behaviours** (numbers): fire axe one-hit kill (brute 3 damage), a silent door chop costs a charge; golf driver 3 damage and a 320 px/s drive that hits what it flies into; staples 0.4 + 0.15 s stun; nail gun 0.7 a nail, pins 1.2 s against a wall; extinguisher 60 px, foam patches (24 px wide, 9 s, up to 9; each fall wears one out by 2.2 s); a sprayed zombie skids backwards and one that walks onto foam skids on, 135 px/s for 0.45 s and up to 1.1 s on foam, taking with it any it touches (1 damage each), then falls (1 damage, 2 against a wall) and lies flat 2.4 s: any hero can take it down there, and it's hit twice as hard; one sliding at the hero falls at their feet; the big ones stagger (2 s sprayed, 1.5 s once in 5 s on foam) and never move; empty, the canister flies off at 330 px/s, 2 damage, 4 bounces, floors what it hits, passes drums, stops at shut doors, bursts in foam (issue #23); cork 2 damage, 2 bounces, fizz; sawed-off 9 pellets, 72 px, 220 knock; crossbow 3 damage, pierces one, pin 2 s; flare 1 damage + 3 s burning, sticks to the first door or wall; pizza cutter 2 damage, pierces one, 1 bounce; tennis 0.5 + 0.5 s stun, 4 bounces; bowling ball 3 to everything in the row, rolls until a wall or closed door; big iron 4 damage, pierces 3; acid 0.35 a drop, puddles hurt zombies (never the hero); harpoon 3 damage and drags (no pin); holy soaker 0.45 a drop, puts out fires; freeze ray 200 px line, 3 s; fire hose 84 px, hard shove, puts out burning zombies and a lit drum's fuse; gravity grenade 0.9 s fuse, pulls within 84 px for 1.2 s, pops (40 px, 3 damage); chainsaw 0.8 per 0.1 s after 0.3 s rev; saxophone 150 px, 2 s stun and a shove; mini-gun 0.5 s spin-up, 1 damage every 0.06 s; boombox 4 s, 8 nearest within 96 px dance to it (a brute is stunned 2 s once); One-Liner kills everything along its line to the first wall or closed door, 0.45 s freeze-frame and a quip. The rocket now hurts a brute (8) instead of killing it outright (only the One-Liner does that), and no blast knocks a brute about.
- **Swap:** Q / Slash (a player's older saved keys keep theirs: Swap takes what's left), R3, or an L1 tap under 0.25 s (held, it's the Overload). Touch: an HTML button over the HUD's weapon box (52×49 CSS px at 844×390). The HUD box shows the icon in its tier colour with "×N" for kills, a bar for seconds, the count for shots; dimmed with "OWN GUN" when the own gun is up. The hint strip adds "Q swap" only while carrying one.
- **Gun Rack:** a Roof button (between Workshop and Map) with a blinking "NEW!" and a Settings row. `slot.rack` / `slot.rackNew` are id lists; opening the rack clears rackNew. Lines were rewritten as originals (no "Groovy": the chainsaw's is "Some assembly required. Disassembly guaranteed.").
- **Sound Check:** an **Arsenal** tab (33 pads: the 24 new weapons, the flamethrower and rocket launcher moved from Guns, the spin-up, rev loop, boombox groove, rare and legendary pickups, the empty drop and click), each played by a hero with the held art at the target zombie. Looping sounds (chainsaw, streams, mini-gun) loop with the mp3 padding trimmed.

**Art and sound:** each weapon gets a 16–24 px icon and a held sprite (drawn at the hero's hand point, the hero's own gun hidden by its mask), generated in the anchor style and palette; projectiles/effects mostly code-drawn (staples, corks, bolts, beams, lightning, notes from the saxophone, frost) with a few generated frames where they help (chainsaw, boombox, freeze shatter). One sound per weapon (fire), plus a few extras (mini-gun spin-up, chainsaw rev loop, boombox music sting). Budget about $8.

**HUD and screens:** found weapon icon + ammo next to the hero's; pickup prompt "Use: take Crossbow" (with tier colour), swap prompt; the Gun Rack screen; the Sound Check gains an Arsenal tab (each weapon fired by the hero at the target zombie).

### Voice lines (original, short)

| Hero | Setting out | Rescued | Overload |
|---|---|---|---|
| Deuce | "Showtime, baby." | "About time. I was getting bored." | "Encore's on me!" |
| Mags | "My building. My rules." | "Hand me something loud." | "This floor's condemned." |
| Whisper | "Quietly, now." | "Saw you on camera. Thanks." | "Sorry. This one's loud." |
| Kaboom | "Fire in the hole!" | "Any more of those drums?" | "Now THAT'S a blast!" |
| Patch | "Try not to bleed." | "Who's hurt? Everyone? Great." | "Do not resuscitate." |
| Nick | "Giddy-up, deadheads!" | "Giddy-up, deadheads!" | "Happy trails, deadheads!" |
| UNIT-9 | "Commencing patrol. Have a nice day." | "Power restored. Hello, friend." | "Warranty void. Goodbye, friend." |
| Vesper | "How tedious. Lead on." | "Three centuries, and *this* wakes me?" | "Remember me... dramatically." |

Plus Nick's glass yelp ("Ow! Glass!"): **25 recorded lines** (Nick's two "Giddy-up" lines are one recording). One premade ElevenLabs voice per hero, chosen by role (Nick: "gravelly Midwestern cop"; UNIT-9: a calm voice, robot-filtered in code). Death sounds are three effects: a male grunt, a female grunt, a robot shutdown.

## Black box: how knowledge passes

- **What the map remembers:** every room a survivor has *seen* (opened, peeked into from a doorway, or lit while in view): its layout, enemies and their kind, traps, turrets, loot, vents and switches; and every listen count. Unseen rooms stay as an outline (if a blueprint or camera revealed them) or nothing.
- **How enemies show:** in a seen room, the tower's own zombies are drawn where they are now; drift-ins and risen crew only once a survivor has seen them.
- **Always recorded, at every sensor level:** where each survivor died, what killed them, and that it's still there: a cross on the map with a label ("Bloater, still here").
- **Sensor upgrades** (Workshop) make it record more:
  - Mk I (start): rooms seen and listens, plus the death mark.
  - Mk II: also the rooms next to them, through the walls (layout and enemies).
  - Mk III: the whole floor's layout, once you step on it.
  - Mk IV: hidden rooms and vents on any floor you visit.
  - Mk V: what's behind locked doors, and which rooms hold a trapped survivor.
- **When it's recorded:** live, as they play. When they die, the screen freezes on their last frame under static ("SIGNAL LOST", the killer named), then the Roof opens with what the box sent (see Win, lose and progress).
- **What stays changed:** dead zombies stay dead, opened doors stay open, turrets turned off stay off, loot taken stays taken, breach holes stay, set pieces follow their table rule. Sleepers that weren't woken stay asleep.
- **What doesn't wait for you:** awake zombies don't camp where a survivor died or at the doors and stairs. When a new survivor reaches a floor (and when anyone comes back to a floor after 20 s of play away from it), its awake zombies that were chasing lose the trail and go back to wandering: each moves to a seeded spot (its own `wander` stream, so replays match) in a room it can reach without a closed door, away from the doorways, stairs, lifts and props, away from where the hero comes in and from where it was. They're unaware again (a woken sleeper stays awake, not asleep). Drift-ins aren't moved. A fallen survivor's body rises at least 48 px into the room from the stairs, lifts, shafts, escalators, grates and the floor's ways in (the nearest such spot to where they fell, in the same part of the room; a room too small hands it to a neighbour); a risen standing within 48 px of where the next hero comes in is moved the same way, and a hero who arrives with something awake within 64 px gets 1.2 s of arrival grace instead of 0.6 s. Risen crew aren't otherwise moved. The map shows the zombies where the box last saw them until a survivor reaches the floor, then where they wandered to.
- **Within one tower only.** A new tower starts with a blank map; Workshop upgrades stay.

### The way back: respawns and kill pay (requests 50–53)

The elevator still jumps you to the deepest powered landing (never more than 4 floors to re-walk); the re-walk becomes an informed fight instead of an empty trudge.

- **Respawns:** cleared floors between where a survivor starts (the Roof or the landing they rode to) and the deepest floor reached **repopulate when a new survivor first reaches them**: doors close again, a fresh crowd of that zone's ordinary kinds is placed (some asleep, some awake, facing seeded), on its own seeded stream hash(seed,'respawn',floor,lifeNo). Short towers get the same rule. A floor refills at most once a life: a survivor who rides back up alive (not a new life) and goes down again finds the floors they already walked as they left them, with no restock and no second drift-ins (the tower keeps `rodeUp` {life, crew, reached} while they're on the Roof). This replaces the old drift-in trickle and the cleared-floor sprint (floors no longer stay clear).
- **What the map knows:** each re-walked room shows its occupants by kind and count ("radio intel"), but not who's asleep or which way they face; listening and peeking still matter, and Mk sensors show a little more as before.
- **What never resets:** the **deepest floor** (whatever the last survivor did there sticks, so an Overload that cleared a room still pays off for the next one), bosses, set pieces (by their own rules), rescued survivors, keys, secrets, hidden rooms opened, and found Arsenal weapons. Elites and new kinds don't respawn; only the zone's ordinary crowd does.
- **Supplies** in crates restock at about half rate on re-walked floors.
- **Kills pay supplies:** ordinary zombie +1, elite +3, boss +25 (plus its weapon); respawned crowds pay half (rounded down, min 0 after a few); kill chains multiply the payout (×1.25 at x3, ×1.5 at x4+); Overload kills pay full plus a "black box bonus" (+5). A small "+1" pops at each kill, and the HUD's supplies count ticks up.
- **Prices rebalanced** with tools/balance.mjs so kill pay doesn't flood the Workshop: targets are that beating a Short tower (including normal kills) still buys about 5–6 things; buying everything still takes about a beaten Tall tower plus a few Skyscraper tries; cheap useful things first (kit, first sensor, first alternates around 60–120), better things cost more (Mk IV/V sensors, Dead Man's Switch, the 4th survivor around 300–450). The Workshop shows each price clearly and never feels out of reach for the next purchase.
- **Settings toggles (request 54):** Settings has **Respawns: On / Off** (default On) and **Restock: None / Half / Full** (default Half), shared by all slots like the other settings, and also shown on Tower Select. They're read whenever a re-walked floor repopulates, so changing them mid-tower affects the next floors reached. **Keep deepest floor: On / Off** (default On; greyed out when Respawns is Off): Off makes the deepest floor repopulate like the rest (harder; an Overload there then pays only in supplies and the scan). With Respawns Off, re-walked floors stay as they were left (no drift-ins either) and the old cleared-floor sprint and route arrow return. Restock None keeps taken crates empty; Full refills them as new.
- **Proof:** gen-check unaffected (respawns are runtime); save-roundtrip covers respawn state per floor and lifeNo; play-route seed 555 re-walks two floors after a death; balance.mjs reports supplies per Short/Tall/Skyscraper run (median and spread) against the price targets.

**Rules settled in review (2026-11-27):**
- **Refill per room:** a seen room with no known living occupant refills to ceil(original count × D) ordinary zombies, never more than the original (D = 0.5 on Short, 0.75 on Tall/Skyscraper); rooms with living occupants keep them. Exempt: teaching floors, whole set-piece floors, landing safe rooms, boss arenas, trap rooms, hidden rooms and the Street. Only ordinary doors re-close (kicked doors stay off; locked, lockdown and vault doors keep their state). With Respawns On, the cleared-floor sprint, route arrows and "Clear" label are off.
- **Gentle on Short:** on a slot's first tower, no respawns until landing 5 is powered. Short respawns are shamblers and runners (plus bloaters/crawlers in their zones), never brutes or screamers. Tall and up may include an elite modifier (floor's chance, ≤1 per room, pays as respawned). The usual 1.2 s arrival grace applies.
- **Placement:** respawned zombies spawn ≥64 px from every way in (waysIn()), never in safe rooms or arenas; awake ones face away from the nearest way in; they follow the wander and trail rules; risen bodies and floor items are untouched. A pure respawn() check runs over 5,000 seeds × floors × lifeNo 1–5 asserting the distances.
- **The last death's floor is spared:** for the next life only, the floor of the most recent death or Overload is never refilled, whatever its depth (so an Overload always clears the way for the next survivor). The Overload confirm says "This floor stays cleared for the next one".
- **Kill pay, exact:** supplies are tracked as fractions in out.supplies and rounded only when banked. Ordinary 1, respawned 0.5, elite 3, boss 25 (once). Pay 0: risen crew, boss adds, siege waves and the Street horde after the first attempt, swarm/mascot extras beyond their first, turret kills unless the player aimed the turret; drum and Overload kills by the player pay. Chain = kills within 2 s (the existing kill-chain callouts): kill 3 ×1.25, kill 4+ ×1.5, a small "x3" by the supplies count. Overload +5 once per blast, only if it killed at least one. Credited before death banks. **"Room swept" +3** when every respawned zombie in a room is dead. A small pop per kill: "+1" as the whole count goes up, a small "+" for a part of one (whole numbers on screen; fractions stay inside).
- **Prices** (to be confirmed by balance.mjs, written for this): alternates Deuce/Mags/Whisper 70, Kaboom/Patch 110, Nick 130, UNIT-9/Vesper 180; crew Kaboom 90, Patch 130; sensors Mk II 60, III 150, IV 300, V 420; Overload Bigger Bang 90, Deep Pulse 180, Dead Man's Switch 350; kit Medkit 80, Extra heart 200, Fourth survivor 400 (about 3,370 in all). Win bonus scales 50 / 120 / 250. balance.mjs simulates kill fractions 0.4/0.55/0.7 × each height × the prices and fails outside the targets (a beaten Short buys 5–6; everything ≈ a beaten Tall + 2–3 Skyscraper tries; the next cheapest unowned item ≤ the median Short run).
- **Saves:** per floor respawn: {life, on, restock, keepDeep, dead, woken, moved, taken}, regenerated from hash(seed,'respawn',floor,life) and replaced each life (ids <f>-rs<k>); the toggle values used are stored in it. An old save with a survivor out marks floors from the start to out.floor as done for the current life. d.drift keeps loading (mascot shamblers and swarms use it). save-roundtrip covers Save and quit mid-re-walk (same crowd, no second restock), an old save mid-life, and a toggle change mid-tower.
- **Radio intel:** re-walked occupants are drawn on the map as grey "?" icons in a row inside the room (not at positions), and as a small tag over a closed door as you approach ("2 shambler, 1 runner ?"); Mk II adds asleep/awake through walls; listening replaces the "?" with the awake count.
- **Proof:** play-route names the floor it re-walks and asserts it refilled (state().respawnLife per floor); proof 4 runs with the default toggles stated.

*As built (2026-11-27):* `src/respawn.js` (DOM-free and pure: the toggles `rules`, refillPlan, respawn(), the restock list, kill-pay constants, the win bonus), wired through tower.js (`reachFloor` → `respawnFloor`, `crowdOf`, `spare`), floor.js (the crowd built from its record, kill pay, Room swept, restocked crates, refilled rooms dark again), map.js (radio intel), play.js (the door tag, the HUD's fraction and chain), fx.js (the pops), front.js (the toggles), settings.js (`respawns`, `restock`, `keepDeep` in `dwtd-settings`). Where reality differs from, or fills in, the rules above:
- **When a floor refills:** the first time a survivor reaches it in a life (out.reached), if it's at or above where they started (the Roof or the landing ridden to) and below the deepest floor (the deepest too with Keep deepest off), not the spared floor, not an exempt floor. A floor reached again in the same life, or after Save and quit, is never refilled twice. Respawns are "in play" with Respawns on, except on a slot's first tower until landing 5 is powered; until then the old drift-in trickle runs. **With Respawns off there are no drift-ins at all** (as request 54 says; the cleared-floor sprint, route arrow, HUD "Clear: sprint" and the map's CLEAR come back).
- **Which rooms:** seen, with no living tower zombie, risen crew or drift-in in it (the last life's leftover refill doesn't count: each life's record replaces the last), and not exempt: safe rooms, landings, the arrival room, boss arenas, any room with its own door kind (trap, vault, hidden), set-piece rooms; exempt floors are teaching floors, set-piece floors (party, siege, breach, the Atrium pair) and the Street. A room with no spot at least 64 px from every way in (waysIn: stairs, lifts, escalators, shafts, the fuse box, grates, balconies, laser lines) stays empty. Refilled rooms go dark on the live floor until someone opens, peeks or looks in again (the map keeps their layout). Every ordinary door on a refilled floor closes again.
- **The crowd:** kinds by weight from the zone's KIND_TABLE (Short: without brutes and screamers); asleep by the zone's sleep chance; awake ones face away from the nearest way in; spots a few seeded tries apart; on Tall and up an elite modifier at the floor's ELITE_P chance, one a room, never a brute. Nothing about it is saved but the record: {life, on, restock, keepDeep, rooms: [[room, count]], dead, woken, moved, calm, taken, restocked, swept, heard, lit}.
- **Restock:** crates taken (d.loot) in non-exempt rooms come back on a refilled floor: Half = half the amount rounded up (min 1), Full = as new, None = nothing. Taken again they go into the record (never d.loot), so Save and quit can't restock twice.
- **Radio intel:** on the map, a refilled room no one has looked into again this life shows its crowd as a row of grey kind icons and a "?" (Mk II and up: coloured asleep/awake); a listen at its door puts the awake count in place of the "?". Walking up to a closed door shows a small tag ("2 shambler, 1 runner ?", or "…: 1 awake" once heard), lifted above the hero's own prompt when they'd meet. Listen counts heard through a refilled room's doors in an earlier life are cleared.
- **Kill pay:** in killZombie (so every way to kill counts: shots, kicks, takedowns, found weapons, drums, the Overload), straight into out.supplies as fractions, kept inside: the HUD shows whole supplies as they will bank ("9 supplies", rounded to the nearest like the bank), never a fraction. Turret bullets pay nothing (no turret can be aimed). The swarm pays for its first crawler only, the mascot's shambler nothing, waves only in the siege's first attempt, the Street horde only on its first run in a tower (not after a death on the Street, nor when a survivor walks back in and sets it off again; `hordeAttempt` in the Street's floor record). The chain counts every kill within 2 s of the last. Banked amounts round to the nearest whole. Pops: a small green "+1" (or "+2" ...) whenever the whole count goes up, else a small "+" for a part of one (orange in a chain), stacked a line apart, drawn over the comic words; "ROOM SWEPT +3" and "BLACK BOX +5" in yellow; an "x3" / "x4" by the HUD's supplies while a chain lasts. The Overload hold says "This floor stays cleared for the next one" over the hero (and the pause menu says it under the Overload tip) whenever respawns are in play.
- **Toggles on screen:** Settings: Respawns (full width on desktop), Restock and Keep deepest (halves; Keep deepest greyed out with Respawns off); the desktop list now pairs its short buttons, and on phones the grid goes three to a row so everything fits at 667×375. Tower Select: a "The way back" box beside the crew (Respawns and Restock shown) opens a small panel with the same three toggles.
- **Prices (balance.mjs, final):** the table above failed the sim: with kill pay a beaten Short brings about 650 (crates ~160, new floors 120, landings 80, kills ~190, the rest from set pieces, sweeps and the win), which bought 8 things, and everything fell after a Short, a Tall and one Skyscraper try. Raised in the table's spirit (cheap useful things first, the big ones at about 450): **alternates Deuce/Mags/Whisper 90, Kaboom/Patch 160, Nick 220, UNIT-9/Vesper 300; crew Kaboom 120, Patch 200; sensors Mk II 80, III 240, IV 380, V 450; Overload Bigger Bang 120, Deep Pulse 280, Dead Man's Switch 450; kit Medkit 100, Extra heart 340, Fourth survivor 450 (4,620 in all).** Win bonus 50 / 120 / 250. The Workshop names the cheapest next thing ("Next: Sensor Mk II, 80 (12 more)").
- **balance.mjs model** (120 seeds a height and kill fraction, real towers with mobs): crates on the way taken 85% of the time; kills at the kill fraction, 45% of a room's kills chained when 3+; elites 3, bosses 25 plus their crate; shoppers' +2 drops on Tall+; siege waves and the Street horde at the kill fraction; Short = a slot's first tower, beaten, 2-4 deaths (gentle respawns); Tall beaten, 4-8 deaths; a Skyscraper try ends between floors 25 and 70 with 3 crew plus a rescue every 20 floors; each death re-walks from the deepest powered landing with refillPlan + respawn() (the respawned killed at the kill fraction, half pay, Room swept when all), half restock, an Overload +5 on 20% of deaths.

### The getaway: Kilowatt and the convoy (issue #2, requests 106–109)

*Revised after design review round 1 (REVIEW_LOG.md, "Getaway change (issue #2), round 1"). Budget for this change: $20; forecast about $6–8 (table at the end).*

**Why.** The premise had a goal (the street) but no reason. Now someone is down there: **Kilowatt**, a pirate-radio DJ broadcasting "Radio Free Downtown" from a battered broadcast van at the tower's front doors, the voice of whoever is left in the city. She is putting together a **convoy** out of town. Vehicles in the tower's car park almost run; the parts they need are scattered through the building. **Every vehicle the crew gets running joins the convoy and carries more people out.** Walking out on foot is still a win, exactly as hard as today; the vehicles are how you make a bigger difference. She is an original character (look and voice under Art and Voice below). Never a cop, never "outside the building talking a cop through it" (that is the film Nick nods to): **she talks to the whole city, and the tower is one caller.** Her lines are addressed to her listeners ("Downtown, the tower just sent us a part. Hold on."), and her idents greet other holdouts.

#### Vehicles, parts, towers

| Vehicle | Seats | Parts, in order (tag name) |
|---|---|---|
| Ambulance | 6 | A1 ignition keys (Keys); A2 siren fuse (Fuse) |
| Ice-cream van | 10 | V1 fan belt (Belt); V2 fuel can (Fuel); V3 jingle tape (Tape) |
| City bus | 40 | B1 battery (Battery); B2 spark plugs (Plugs); B3 spare wheel (Wheel); B4 diesel can (Diesel) |

| Tower | Vehicles | Parts, top stretch to bottom stretch | Seats | Reception spots |
|---|---|---|---|---|
| Low-rise (25) | **always** ambulance + ice-cream van (no seed luck) | A1, V1 | 16 | 2 |
| High-rise (50) | all three | A1, V1, B1, V2, B2 | 56 | 3 |
| Skyscraper (100) | all three | A1, V1, B1, A2, V2, B2, V3, B3, B4 | 56 | 5 |

- **People out of the city** (one tower) = seats of every finished vehicle + crew alive at the end. On foot it is the crew alone. Taller towers rescue more: more seats, and more rescued crew alive at the end. The slot keeps the running total and a best per height, shown as "22 people · 2 of 2 vehicles".
- **A finished vehicle** (its last part banked) pays **+15 supplies** into `out.supplies` (banked the normal way: death or landing), with its engine-start sting and a plate: "AMBULANCE READY: +6 SEATS".

#### Placement (never stranded, never changes an existing tower)

- **When:** a last pass on its own stream `hash(seed,'parts',…)`, after rooms, the Arsenal and the zombies. Its output lives at tower level (`tw.parts`, `tw.radios`), not in any floor's data, so both fingerprint baselines are untouched.
- **Flag:** a new tower carries `parts: 1`, passed through serialise/restore exactly like `mobs` and `drops` (tower.js:14–19, 270, 278). **A tower saved before this change has no flag:** no parts, no reception spots, no Convoy button (the Roof keeps "Tower stats"), no fragments or reveal; once a landing is powered Kilowatt says only idents and dedications; the ending still plays the convoy scene with her van and the crew, the closing line is the one without the tease (`end-foot-first`), and the crew alive still count toward People out of the city.
- **Plain floors:** floors 4 to H−1 that are not a relay landing, a set-piece floor, a boss floor or the Street.
- **Parts:** the plain floors, top to bottom, are cut into as many contiguous stretches as the tower has parts (sizes differ by at most one, the upper stretches taking the extra). Stretch *j* holds the *j*-th part of the table's order. Inside its stretch a part tries floors in seeded order and prefers a sensible room template, else any ordinary room:

  | Part | Preferred templates |
  |---|---|
  | Keys, Fuse | security-desk, security-office, office, corner-office, lab-office |
  | Belt, Plugs, Wheel, Battery | storage, server-row, mailroom, mall-shop, loading-dock, luggage-room |
  | Fuel, Diesel | storage, breakroom, wine-cellar, chem-store, loading-dock |
  | Tape | lounge, mall-shop, hotel-suite, exec-suite |

- **"Ordinary room"** is the Arsenal cache filter, word for word: `!r.door && !r.safe && !r.start && !r.hidden` (arsenal.js:213).
- **Spot:** the Arsenal's `spotIn` (arsenal.js:122). It must be reachable on foot **for both movement kinds (std and UNIT-9) with no cracked wall, vault or locked door in the way**. Skyscraper only: **B4** (the bus's last part) may instead sit in a hidden room (std reach with the cracked wall open, like hidden-room weapons); no other part ever does, so a hidden room never decides the ambulance or the van.
- **Reception spots** get **their own** even split of the same plain floors (2 / 3 / 5 stretches, independent of the parts' stretches): one spot per stretch, in an ordinary room that holds no part, placed with `spotIn`. Never needed for anything.
- `gen-check` proves, for every seed and height: the counts and order above, one part per stretch, every part reachable as stated, no spot in a part's room, determinism, and that both fingerprints are unchanged.

#### Data (write it this way)

| Where | Field |
|---|---|
| Generated, tower level | `tw.parts = [{ id:'part-<k>', type, vehicle, n, room, x, hidden }]`, `tw.radios = [{ id, n, room, x }]` |
| Crew entry | `c.parts: [id]` (carried; any number) |
| Risen body | `risen.parts: [id]` |
| Dropped on a floor | a `d.items` entry `{ kind:'part', id, roomId, x }` |
| Tower (serialised) | `T.convoy = { banked:[id], known:{id:level}, radiosUsed:[id], tips:[{ what, id, n, room }], boardShown, revealed, lastCall, lastLine }` |
| Tower flag | `parts: 1` |
| Slot | `convoy: { saved, best:{ short, tall, sky }, vehicles:[ids ever finished], met, mourned:[hero] }`; each best is `{ people, vehicles, of }` |

A part is always in exactly one place: its generated spot, a `c.parts`, a `risen.parts`, a `d.items` entry, or `banked`. The game **saves on stowing**. `met` (she has introduced herself on this slot) and `mourned` (heroes already given a dedication) are the two fields added to the reviewed schema; `lastCall` likewise on the tower.

#### Parts in play

- **Seeing one.** Drawn last in the room on a cool blue-white pillar of light (weapons are warm) with a small spanner mark over it; art up to 16×16, colour-coded by vehicle (Art below).
- **Picking up: walk over it.** No press. Within 10 px at floor level in the normal state, the hero takes it: the pickup jingle and a toast, "Fan belt: for the ice-cream van (1 of 2)". One pass takes every part lying there.
- **Carrying.** On the HUD's supplies line (under "Floor n / H", play.js:714) a spanner and "×2" sit to the left of the supplies count (left of the chain "x3" when that shows), only while carrying; the backing box widens. There is no chip row. The Roof loadout card's carried row shows the same spanner and count.
- **Dying with parts.** They stay on the risen body (`risen.parts`); kill it and they drop with its other gear. UNIT-9's wreck and an Overload drop them at once.
- **One rule for every death drop (keys, weapons, parts; replaces the bare `z.x` / `z.x + 8` of floor.js:1475–1476):** the drop goes to the nearest floor-level x in the death room's own region (the part of the room the body was in), at least 12 px inside its walls and clear of solid props. Stacking is allowed. A death in a vent drops at the nearest grate first, then the same snap. Parts never respawn and never vanish.
- **Banking.** Entering a relay landing's **room** (`inLanding`, floor.js:556), powered or not, stows every carried part in the elevator's parcel hatch: a clunk and bell, the hatch flap and light (Art), a toast "Fan belt sent down to Kilowatt" (before she has introduced herself on this tower: "Fan belt sent down the hatch"), and a save. Arriving on a landing *floor* while carrying shows the nudge toast "Parts on you: stow them at the elevator hatch". Riding up to the Roof and walking out of the Street doors bank carried parts too. A banked part is safe for the rest of the tower.
- **The Street doors never ask, but they take a hold while the convoy is short.** With any vehicle a part short, the doors are a **hold** (the same 0.3 s hold as "Ride up"), and the prompt names what's short: "hold [Use] Revolving doors — bus 1 part short", or "… — 2 vehicles short"; the touch Use button says "Hold: Exit". With nothing short (parts in hand count: walking out stows them), and on a tower from before the getaway, it is a tap and reads as today ("Revolving doors", touch "Exit"). No confirm dialog either way.
- **Last call.** The first time a survivor enters the last relay landing's room (floor 20 / 45 / 95) with any vehicle unfinished, after stowing resolves, Kilowatt gives a last-call line (tag "Bus: 1 part short"). Once a tower (`lastCall`).

#### What the box knows about each part

One saved level per part, `T.convoy.known[id]`: **0** unknown, **1** floor known, **2** room known, **3** seen (exact spot). A level only goes up. The map, the Convoy board and the reception pointer all read this level and nothing else.

| Source | Sets |
|---|---|
| Its room is seen (opened, peeked, lit in view), at any sensor mark | 3 |
| Mk II: entering the room next door (the through-wall peek, blackbox.js:51) | 3 |
| Mk III: stepping onto its floor | 3, parts not in hidden rooms |
| Mk IV: the same | 3, hidden rooms too |
| Mk V: the first step into a zone | 1 for every part in that zone |
| Overload scan | 3 for every part on the floor, hidden too; Deep Pulse also the floors above and below |
| Security cameras | 3 for parts in the rooms they mark seen |
| Tune in at a reception spot | 2, when its tip is a part |
| A part moved by a death (on a body, dropped) | always 3 at its new place: the black box saw it |
| Blueprints; buying a sensor later | nothing (blueprints show no parts; a new sensor doesn't back-fill) |

**On the map:** level 1, a spanner by the floor number; level 2, a spanner in the room's outline with "?"; level 3, the spanner at its spot. A risen body carrying parts shows the spanner beside its icon (and in the room itself a small spanner floats over that body). The map key gains one row, "Vehicle part". **The Map screen in play and on the Roof** gets a compact convoy strip along its top edge (towers with the flag, once revealed): each vehicle's short name and one pip per part (empty, known, carried, on a body or the floor, banked), e.g. "AMB ■  VAN ■□  BUS □□".

#### Reception spots

A **transistor radio on a milk crate with a long bent aerial** (about 14×22), with a code-drawn blinking cyan light and radio-wave arcs, and a quiet positional hum (loudest beside it, silent past 96 px or outside the room).

- **Tune in uses Use.** A tap starts a 1 s ring in the existing Use-hold ring style (play.js:526), cyan; moving away or being hit cancels it; the spot is spent only when the ring completes. "Tune in" is added to the touch Use button's verbs (play.js:785) and to the key prompts.
- **What she gives (issue #22): the most useful thing the crew doesn't know yet.** Worth a tip: a survivor to rescue, a key (keycard, vault key), a vehicle part, a rare or legendary weapon lying somewhere, a hidden room. Never the radio's own room, and never anything already known: its room seen (cameras count), marked by a sensor or an earlier tip, taken, opened, rescued, carried or banked. The nearest by floors wins, with a head start by worth: a part or a key 9 floors, a survivor 6 (one waiting at a relay landing 3), a weapon or a hidden room none; a floor above counts double (the way is down); ties go to the lower floor. Weapons and hidden rooms only on this floor or up to 10 below: nobody climbs back for one.
- **How it reads:** the prize first, then the way there, in one toast: "Survivor trapped on floor 14, two rooms left of the stairs", "Fan belt for the ice-cream van on floor 9, by the stairs", "Vault key on this floor, three rooms to the right" (from the radio), "Rare weapon (Freeze ray) on floor 12, in a hidden room at the far left end", with "Marked on your map" under it. Rooms are counted from the stairs you arrive by (on a floor above, its stairs down). Never a room's name: "the turret hall" read as a tip about a turret. The caption's tag: "Survivor: floor 14". The recorded line is generic (`tip-1`, `tip-2`), so it fits them all.
- **On the map:** a part's level becomes at least 2, as before; anything else is kept in `T.convoy.tips` (`{ what, id, n, room }`) and drawn the same way (its room outlined, its icon with a "?"; a hidden room in gold dashes) until the room is seen. The map opens on that floor with the outline flashing, once.
- **Nothing worth a tip:** **+3 supplies** into `out.supplies`. With every part banked or in hand, an "all found" line (`found-1`, `found-2`; not a dedication) and "nothing left to find"; otherwise no line, and "Radio: nothing new to tell".
- `tools/tips-check.mjs` tunes every radio of many towers at four points in a run and checks all of this.
- Each spot works once (`radiosUsed`). There are no radio parts to collect.

#### Kilowatt on the air

**The ON AIR strip.** Her line is never a third CRT line. While she speaks, and for about 2 s after, a caption strip is drawn **outside the CRT**: on the Roof at x 12, y 121, 284×50 (the gap under the monitor, free at 480 wide and on desktop); in play, centred where banners go, and it counts as a banner (toasts wait; play never pauses). The same component on every device:

- Left: her 32×32 portrait, a blinking red dot and "ON AIR".
- Right: a text column **236 px wide**. Caption text is 2× on phones and 1× on desktop. A caption shows in **pages**: on a phone three lines a page when the strip has no tag row and two when it has; on a desktop two. **Pages break at punctuation first** (a sentence end, else a comma, colon or semicolon) and a page may run short to do it; a page ends mid-phrase only when one phrase is longer than a page. Each page is timed by its share of the recording (at least 1.2 s). On a phone 800+ CSS px wide the strip is 340 px (a 292 px column). The strip fades in and out (0.15 s); toasts take their place under it from the first frame.
- Under the caption, one **tag** row in cyan for the specifics (hero, part, floor, room). The recording never says them.
- **Cap, from the font (fontdata.js advances: 3–8 px, about 5.4 px a character on these lines):** at phone size a line holds 118 px of 1× text, about 21 characters. Every line except the two reveals is **at most 80 characters and at most three pages** on a phone (two on a desktop); a reveal at most seven pages on a phone (three on a desktop). Measured with the real advances: at 118 px no line takes more than 3 pages (`reveal-1` 5), and 3 page breaks fall mid-phrase (a phrase longer than a two-line tagged page: `reveal-1`, `stow-3`, `tip-1`); at 146 px (the wide strip) and on a desktop none do. A tag is **at most 118 px at 1× (about 20 characters)** and is built from the short names in the vehicle table ("Keys: floor 100", "Van ready: +10", "For Vesper"); the ambulance's last-call tag drops a word to fit ("Ambulance: 2 short"), and a room is named by a short tag ("Kitchen", "Corridor", "Hidden room": `roomTag` in convoy.js). In a sentence (the board's status line, the radio tip's toast) a room is a phrase: "the server room", "an office", "the elevator bank" (`roomPhrase`). `parts-check` measures every line and every tag combination with `textWidth`.
- **The subtitle is the recording, word for word.**

**Her voice** is on the voice bus (`voiceBus`, audio.js:137). It never delays Send, and it fades out in 0.2–0.3 s when anyone is sent, when a hero speaks or when the screen changes. In play her lines queue and never overlap. `lastLine` is saved with the tower, so Continue shows nothing and replays nothing.

**Signal.** Each tower's signal is static until its first relay landing is powered.

| When | What plays |
|---|---|
| The very first Roof of a flagged tower, before the first Send | `frag-1`, with its key words legible: "…Radio Free Downtown… wheels at street level… if anyone's up there, come DOWN…" |
| Each later Roof visit before the first landing | `frag-2` and `frag-1` in turn. Static level L = min(4, deepest floor reached): each new deepest floor clears a step. The same recordings play with less band-pass and static (heaviest at 0, light at 4), and the caption shows the key words plus L/4 of the other words, the rest as "…". |
| Convoy board before the first landing | On a slot that has never met her: static (her portrait frame too), and "Someone's down there. Power a relay landing to hear her." On a slot that has (`met`): the vehicle rows, greyed, with each part's floor range, and the line "Kilowatt's out of range: power a relay landing to hear her". (Tower stats is still its second page.) |
| **The first fuse flips** (in the landing, in play) | **The reveal**: `reveal-1` with its caption, on the slot's first time (`met` unset); `opener` on later towers. `revealed` and `met` are set **only when the line has played through**. Cut short (a death, a pause, the map, a ride up), she says it again on the next Roof, before the board opens; once it has played through, never again. Parts stowed **before** the reveal get only the clunk and the toast. |
| The next Roof visit after the reveal | `reveal-2` on the slot's first time (`boardShown` is still set, so it happens once). The Convoy board **no longer opens by itself** (issue #16: between lives it read as a puzzle); it's on the Roof's Convoy button. Instead, in play, each time a part goes down the hatch a small **stow card** shows for 3.4 s (one under the other for each vehicle that changed; the "Parts on you" nudge goes; the READY plate never sits on the hero's row, and the Use prompt is drawn over toasts and plates so it stays readable): the vehicle it belongs to (small, greyed until whole), "2/3", and a slot per part with the new one filling in (desktop: top right under the mini map, clear of her strip; phones: top left under the HUD). It sits beside the READY plate, never on it. No other Kilowatt line that visit. |

**In play, after the reveal** (each event is voiced once, where it happens): a vehicle finished → its `ready-*` line; otherwise parts stowed → a `stow-*` line (one per landing visit, tag "Belt stowed" or "3 parts stowed"); a reception spot → `tip-*` or `found-*`; the last call.

**On the Roof, after the reveal: at most one line per visit, the first that applies, otherwise silence.**

1. A vehicle finished by this arrival (the ride up banked its last part): `ready-*`.
2. Parts stowed by this arrival: `stow-*`.
3. Parts on a risen body: `risen-*` (tag "Belt: floor 9").
4. A dedication, only for (a) the first loss on this slot of each of the eight named heroes (`mourned`; `ded-1..3`, tag "For Deuce") and (b) the death that leaves one crew member standing (`ded-last`, tag "Last one: Mags").
5. An ident, only when the last two Roof visits had no Kilowatt line (about one visit in three).

Variants rotate and never repeat back to back. On **Tower Fallen**, if a landing was ever powered, one sign-off (`fallen-*`) over the static.

#### The Convoy board

On towers with the flag the Roof button **Convoy replaces "Tower stats"** (the button count doesn't change; the button list is in Screens). The board has two pages, switched with left/right or a "Stats ›" / "‹ Convoy" button, closed with Back.

- **Page 1, Convoy.** Header: her portrait, "CONVOY", "People out of the city: N" (all towers on this slot). Then **one row per vehicle** (2 or 3 rows, each about 58 px tall on phones): the vehicle sprite at 1× on the left (greyed and unlit until finished), then its name and seats, its part slots as 16×16 icons, and one status line for the focused slot (focus starts on the first unfinished slot; tap or move to change). A slot shows the part's art once known or held, and a code silhouette while empty.

  | Slot state | Status line |
  |---|---|
  | Empty, level 0 (signal clear) | its stretch: "Spare wheel: floors 34–44" |
  | Level 1 / 2 / 3 | "floor 38" / "the storage room, floor 38" / the same, "on the map" |
  | Carried | "carried by Mags" |
  | On a body / dropped | "on Deuce's body, floor 9" / "dropped on floor 9" |
  | Banked | a tick, "with Kilowatt" |

- **Page 2, Tower stats** (what the old button showed) plus this tower's People out so far, "Vehicles in the convoy N of M" (the same words as the win stats) and the best per height: "Low-rise: 22 people · 2 of 2 vehicles". The same totals are on the win stats.
- Desktop uses the same rows in a centred panel. Playwright shots of both pages at 667×375 are part of the proof.

#### The ending

Order: **Street Doors outro (as today) → the convoy scene → the existing stats screen**, which gains "People out of the city". After a convoy with vehicles the stats screen does not show the crew walking out of the doors again (they drove off); on foot it does, as before. Tower Select shows each height's best convoy under "Beaten N×" ("8 people · 1 of 2 vehicles"). The slot's `convoy` is written when the tower is won, before the scene and before the won tower is cleared, so skipping or closing loses nothing.

**The convoy scene** is staged on a new side-on backdrop, **street-convoy** (not street-dawn, which is a head-on view with no kerb): the tower's doors at the left, a dawn sky, the street painted empty. No stats panel; the tally sits in a top band (y 0–40). People are drawn at 1×. Starting numbers, settled in the grey-box mock and then frozen in the manifest:

| Thing | Where |
|---|---|
| Kerb line / wheel baseline of parked vehicles | y 238 |
| Pull-out lane (a vehicle that leaves drops 8 px, then drives off right) | wheel baseline y 246 |
| Civilians and crew, drawn in front of the vehicles | feet y 252–262 |
| Parked, left to right, 6 px apart | ambulance, ice-cream van, bus, then Kilowatt's van at the right edge of the centre 480 |
| Kilowatt | standing by her van's rear door, raised-mic wave |

1. Fade in. Kilowatt waves; the outro tune starts; the tally reads "PEOPLE OUT OF THE CITY: 0". Small civilians (the newcomer recolour code on the hero sprites, no new art; never a look with green on it, and unarmed: the weapon-mask pixels are left out) wait by her van.
2. **Each finished vehicle in turn:** engine start and headlights on; one civilian per seat walks to it and climbs in (0.25 s apart for the ambulance, 0.2 s for the van, 0.08 s for the bus); heads fill its windows (window rects in its manifest entry; the windows are painted empty); the tally ticks once per person. Then its own sound (siren whoop and light flash, the jingle, the air horn), exhaust puffs, it pulls out and rolls off right. The crew board the last finished vehicle and tick the tally too.
3. **Unfinished vehicles** stay at the kerb, greyed, each with its missing part named over it ("needs: spare wheel").
4. **On foot** (nothing finished, or a tower without the flag, where no vehicles are drawn at all): the crew walk to Kilowatt's van and climb in.
5. Her van toots and leaves last. The tally lands with a hit and a small cheer: "**PEOPLE OUT OF THE CITY: 22**", then "All towers: 131", and her closing line: `end-full` (every vehicle of that height), `end-some`, `end-foot`, or `end-foot-first` (the slot's first win on foot, and every tower without the flag).

**Skip:** a fresh press goes to the stats only after the first vehicle has rolled off (after 2 s when on foot). The scene never pauses (like the outro).

#### Voice: Kilowatt (38 lines)

One ElevenLabs **library voice not already in the game** (the 24 voices in audio/manifest.json and ASSETS.md are taken): a woman in her fifties, low, warm, brassy, playful: a DJ mid-show, and the tower is the caller who just got through on line one (callers, records, dedications, "sugar", "Downtown"). She never briefs the player like a mission log; the plain instructions live on the Convoy board. Original lines, each about 4 s or less except the reveals. Fragments are recorded clean; the static and band-pass are code.

| Id | Line (the subtitle, word for word) |
|---|---|
| frag-1 | Radio Free Downtown. Anybody up in that tower? Party's on the street. Come DOWN. |
| frag-2 | To the tall one on Ninth: I see your lights, sugar. Pick up. Pick up the phone. |
| reveal-1 | Well, well. Line one's lit up. Tower, you're on the air with Kilowatt, Radio Free Downtown. I've got a kerb full of people and a car park full of junk that almost runs. You bring me the parts, I'll bring the party. Don't keep a lady waiting. |
| reveal-2 | Downtown, we've got a live one! Tower, sugar: anything you find, drop it down the elevator hatch. Any landing. Kilowatt's got hands waiting. |
| opener | New tower, same show. You know the request line, sugar: parts down, people out. |
| stow-1 | Ooh, the hatch just rang. Downtown, the tower's playing our song. |
| stow-2 | Special delivery! Somebody upstairs loves you, city. |
| stow-3 | That's a part in my hand and a grin on my face. Keep 'em coming, tower. |
| stow-4 | Grease monkeys on Grand Street, wake up. The tower sent you a present. |
| stow-5 | Another one down the chute. Tower, you're my favourite caller tonight. |
| ready-amb | Hear that siren, Downtown? That one's OURS. Six seats. Wounded ride first. |
| ready-van | Is that a jingle? It is! Ten seats and sprinkles. Kids up front, Downtown. |
| ready-bus | Oh, she's a big girl and she is RUNNING. Forty seats! Line up, Downtown! |
| ded-1 | This one goes out to a friend of the show. Dead air. Then we play on. |
| ded-2 | Lighters up, Downtown. The tower lost a good one tonight. |
| ded-3 | Went down swinging, that one. Next record's yours, sugar. We heard you. |
| ded-last | One left up there. Whole city's got its ear to the radio, sugar. No pressure. |
| risen-1 | Tower, your parts just got up and walked off. Go ask for 'em back. Firmly. |
| risen-2 | Don't panic, listeners. The delivery's just running late. And hungry. |
| ident-1 | Radio Free Downtown. Still on the air. Fifth Street roof: so are you. Wave! |
| ident-2 | You're listening to Kilowatt. Laundromat on Grand: keep that door shut, babies. |
| ident-3 | Radio Free Downtown. All night, no ads. The sponsors got eaten. |
| ident-4 | Shout-out to the bowling alley crew: hold your lane. Wheels are coming. |
| ident-5 | This is Kilowatt. If you can hear me, you're not alone. And that's the news. |
| ident-6 | Request line's open, Downtown. So far everybody wants the same song: a ride. |
| ident-7 | Kilowatt here. Lights are out, Downtown. I'm not. |
| tip-1 | Caller on line two's got a hot tip for the tower. Check your map, sugar. |
| tip-2 | A little bird with binoculars says: look right about... there. |
| found-1 | That's every last piece, tower. Nothing left to bring me but yourselves. |
| found-2 | You cleaned the place out! Now it's just stairs. I'll keep the engines warm. |
| last-1 | Last call, tower! After this it's the street, and my convoy's still short. |
| last-2 | Last landing before the lobby. Anything you leave up there stays for good. |
| fallen-1 | The tower's gone quiet, Downtown. Leave the light on. Somebody always climbs. |
| fallen-2 | Dead air for the ones upstairs. Okay. Next building. Who's on line one? |
| end-foot | You walked out! That's a win, sugar. Next time, bring me some wheels. |
| end-foot-first | Downtown, look who just walked out the front door. That'll do for one night. |
| end-some | Engines on! It ain't everybody, not yet. But look who's rolling, Downtown. |
| end-full | Every seat full! Radio Free Downtown is leaving the building. Kilowatt, out. |

#### Sounds and music

| New (audiogen) | What |
|---|---|
| sfx ×14 | radio tuning sweep; part pickup jingle; parcel hatch clunk + bell; radio hum (`--loop`); ambulance engine start; van engine start; bus engine start; siren whoop; bus air horn; van horn toot (Kilowatt's van); convoy pull-away; small crowd cheer; tally tick; tally hit |
| music ×2 | **Ice-cream jingle**: a 6–8 s original music-box tune (no named tune). **"Radio Free Downtown" outro**: one 20–30 s original instrumental, played in the convoy scene |

Engine starts are separate files from the siren whoop, air horn and jingle. **Reused** from audio/manifest.json: `radio-static` (fragments' bed, the static board, Tower Fallen), `map-open` (the map flash after a tip, the board opening), `pickup-supplies` (the +15 and +3), `arsenal-empty-drop` (a part dropping from a body or a wreck), `fuse-flip` (unchanged).

**Sound Check** gains a tenth tab, **Radio**: every Kilowatt line (her portrait on stage, the ON AIR strip showing the caption) and every new sound and tune. The show extras (a vehicle rolling across the stage for its sounds, the hatch flap, the radio prop) are the first thing cut.

#### Art

All with the style line, quantised to palette.png, hard alpha. **No lettering, numbers, logos or emblems in any generated image** (a station name, cross or cone decal is drawn in code if at all).

- **Order.** (1) A **$0 Pillow grey-box mock** of the convoy scene at 480 and 600 wide (boxes for the vehicles, real hero sprites for scale); sizes, the single wheel diameter and the y lines are settled there, **before any vehicle is generated**. (2) Kilowatt's 1024 mock. (3) The street-convoy backdrop. (4) The broadcast van. (5) The other vehicles. (6) Parts sheet, radio prop, portrait, gesture.
- **Kilowatt.** A woman in her fifties: big headphones round her neck, aviator shades pushed up into a **silver-streaked afro**, an army-surplus jacket **clearly darker than the zombie-skin ramp**, covered in "plain abstract colour patches, no text, no logos". Signature colour **hot magenta** (headphones and patches). 1024 mock first (anchor-deuce as reference) → lineup check at 1× beside the heroes and a shambler → the 32 px sprite through the character pipeline → the 64×64 portrait from the mock plus the upscaled sprite (and a 32×32 cut of it for the strip). Regenerate if she reads as a real person. A **3-frame wave / raised-mic gesture** (anim8gen from her mock); her idle is a code bob.
- **Vehicles.** The **broadcast van is made first and is the vehicle anchor**; the other three take it as first reference. One downscale factor and **one wheel diameter** for all four. Side view, facing right. Starting sizes: van about 96×52, ambulance 96×48, ice-cream van 88×52, bus 150×52 (the four and their gaps must fit the centre 480). Colour blocks: **ambulance** white with an orange stripe and a light bar; **ice-cream van** pink and cream with a giant cone on the roof; **bus** teal with a dented roof; **her van** olive and rust with a mast aerial and a dish. Bodies have their wheels cut out in Pillow; one shared **2-frame wheel sprite** turns in code. Wheel centres and window rects go in the manifest. Greyed vehicles are the same sprites desaturated in code. Code effects: headlights, exhaust puffs, the siren light flash, a 1 px body bounce.
- **Parts.** One imagegen2 sheet of all nine through the Arsenal item pipeline (ASSETS.md, "Arsenal"), each up to 16×16, **colour-coded by vehicle** (ambulance white/red, van pink/cream, bus teal). No red cans: a **green fuel can**, a **yellow diesel can**. Keys on a big coloured fob; the belt with a light highlight; plugs as a boxed set. The same files serve the pickup, the board slots, the toast and Sound Check. Checked at 1× beside the vault key and the fuel drum.
- **Reception spot.** The transistor radio on its milk crate, about 14×22; the light and arcs are code.
- **Parcel hatch.** Code-drawn: a small steel hatch beside the elevator door in the landing room, with a flap that opens and a light that blinks when parts are stowed.
- **Code-drawn:** the map spanner, the HUD spanner, the board frame and silhouettes, the convoy strip, the ON AIR strip, the tally, all text.

#### Tests

- **`game/src/convoy.js`**, DOM-free: the tally, stowing, knowledge levels, the line picker and the caption pager. `tools/parts-check.mjs` drives it: pick up, die, kill the risen, pick up again, stow, finish a vehicle, win with the right tally; every Roof-line priority; every line and tag within the caption caps.
- **gen-check:** as under Placement.
- **Drop soak** (in parts-check or its own script): kill a part carrier normally, by Overload, as UNIT-9, in a vent, in a boss arena and at both outer walls, over many seeds; afterwards every unbanked part must be collectable by a std hero, and keys and weapons must obey the same snap.
- **save-roundtrip:** carried, risen-held, dropped and banked parts, knowledge levels, used spots, `revealed`, `boardShown`, `lastCall` and `lastLine` round-trip; a save without the `parts` flag loads, has no parts or Convoy button, and wins on foot with the crew counted.
- **Route bot:** a waypoint mode (to the part's region, then the landing room, then the exit), used on one Short seed that must finish at least one vehicle.
- **balance.mjs:** the convoy pay (+15 a vehicle, +3 a spent spot) is added and the price targets must still hold, both at the default 60% of parts found and with every part found (`--take=1.0`). +15 is the largest of 25 / 20 / 15 / 10 that does.
- **Playwright:** the convoy scene (full, partial, on foot) and both board pages at 667×375 and at desktop size; the Roof with the ON AIR strip at 667×375; the Radio tab.
- **Offline:** nothing to add by hand. sw.js's FILES list is filled by the Pages workflow from the game folder (sw.js:2, 13); the offline check covers the new files.

**How to play** teaches it in two of its vignettes: Relay landings ("Flip the fuse box / Stow parts here", a part going into the hatch) and Black box ("Deaths map rooms / Radios give tips", a reception radio beside the monitor); two set lines each, so they fit the narrowest vignette.

#### One tower, start to finish

Life 1: broken words on the Roof, clearer with each new floor. Parts seen go on the map (more with better sensors). First fuse: she introduces herself in the landing; back on the Roof the Convoy board opens. A radio on a crate: a pointer. Parts walked over, carried down, lost on a risen body, won back, stowed at an elevator hatch. The last landing: last call. The street: the people you got out, climbing aboard.

#### Cost of this change ($20 budget; forecast about $6–8)

| Item | Forecast |
|---|---|
| Grey-box mock (Pillow) | $0 |
| Kilowatt: mock (2 tries), sprite cleanup, portrait (2 tries), 3-frame gesture | $0.70 |
| street-convoy backdrop (nanogen pro, 2 tries) | $0.27 |
| Vehicles: van anchor (2 tries), three more with one retry, wheel sprite | $0.56 |
| Parts sheet (2 tries), radio prop | $0.24 |
| Sound Check Radio extras | $0.16 |
| Music: outro tune and jingle, with a retry each | $0.50 |
| Sound effects: 14 at $0.12, 1 in 4 retried | $2.16 |
| Voice: 38 lines with takes (about 60 generations) | $0.60 |
| **Subtotal** | **about $5.20**; with overruns, **$6–8** |

**Cut order for this change:** first the Sound Check show extras (the Radio tab keeps plain pads), then Kilowatt's gesture animation (the code bob stays). **Never cut:** the vehicles, her portrait, her voice.

## Win, lose and progress

- **A life ends** when a survivor runs out of hearts. Their black box sends the map, their carried supplies are banked, and their body rises as a zombie there, carrying their keys and found weapon. A body that falls in a vent rises in the room under the nearest grate; a key or weapon dropped in a vent pops out at the nearest grate. UNIT-9 doesn't rise: its wreck sparks and drops its keys and heavy weapon as pickups. Every death drop (keys, weapons, vehicle parts) lands by one rule: the nearest floor-level spot in the death room's own region, at least 12 px inside its walls and clear of solid props (see "The getaway: Parts in play"). Vehicle parts stay on the risen body like keys.
- **From death to the next door** (about 7 s, 3 presses if you're quick): Signal Lost, which never moves on by itself: once the static settles (about 1.2 s) a pulsing "Press any key" / "Press any button" / "Tap to continue" (by device) shows and a fresh press made after it appears goes on (buttons held or mashed from the death don't count) → the Roof, with the deepest powered landing already picked and one line on the monitor: "Deuce's black box: 7 rooms, 2 traps, Bloater marked on floor 4" (after an Overload: "Deuce blew the box on floor 4."), the new rooms flashing on the small map → **the player picks who goes** (the focus starts on the crew strip with the next in line highlighted; a press on a survivor, or **Send <Name>**, sends them; presses count only once the Roof has been up 0.6 s and nothing has been pressed for 0.3 s, so a held or mashed button, or the press that skipped Signal Lost, never sends anyone) → the run to the stairwell door (about 3 s: a turn from the radio crate, a run back across the roof at 2×, the door swings open, in through the doorway, the door shuts) or the elevator ride (a 0.3 s beat, then 1.5 s of floors ticking); either skips on a fresh press after 0.5 s → the hero card → the floor. Their weapon (crew card) and the Workshop are a button away. The same pick happens every time the Roof appears: on a new game, after a death, and after riding or climbing back up.
- **The first death on a slot** opens the full map instead, with "Everything Deuce saw is on the map now. The next one goes in knowing."; it waits for a press too (the same prompt shows after 1 s, and only a fresh press counts). Then the Roof.
- **A relay landing** (every 5 floors): a safe room with a dead elevator and a fuse box. Flip the fuse box: the elevator connects to the roof and carried supplies are banked. The survivor carries on or **rides back up** (not a death, not a new life: they keep hearts, keys, heavy weapon and charges). Every new life can ride down to any powered landing.
- **Overload** (a choice, never an accident): hold B / L1 for 1.5 s (or pick it in the pause menu and hold), with the box whining louder and a countdown ring; letting go cancels. **The first time on a save (issue #15)** the full hold stops at a warning panel instead ("Overload: your black box scans this floor and the next survivor sees all of it... then it blows, and this survivor dies." plus why you'd want it); a second full hold (the key, or the panel's own hold button on touch) blows it, Esc / B / "Not now" backs out; the slot remembers (`overloadWarned`), so it asks once per save. How to play says what it's for under its scenes. The survivor hits the black box's **Overload** switch and shouts their Overload line: it fires one last full-power scan pulse (a ring sweeping out across the whole floor), then the box blows: a blast that kills or wrecks everything within 64 px (doors in it fly off, drums in it chain-explode), and those dead zombies stay dead for the next survivor. That final pulse records the whole current floor's layout and every enemy on it, whatever the sensor level. It costs the survivor as any death does (supplies bank, keys and found weapon drop as pickups at the spot, or at the nearest grate if in a vent; nothing rises, there's nothing left to). Uses: go out swinging when a horde corners you, clear a room the next survivor needs, scout a floor at the price of a life, or end a hopeless life fast. Not allowed in relay landings or on the roof. It also guarantees that a survivor can always end a life on purpose; it's a backstop, not a substitute for the generator's no-sealed-pockets proof.
- **Save and quit** (pause menu) saves everything and goes to the title. On resume, the survivor who was out continues from the arrival stairs of the floor they were on, with that floor as it was saved (woken and moved zombies included).
- **The run is lost** when the last crew member dies: "Tower Fallen" with deepest floor reached, zombies killed, rescues, supplies banked and time. Then Tower Select for a new tower.
- **The run is won** when a survivor bursts through the street doors: "The Street" with the tower's stats, the surviving crew walking out into the dawn, and a big supplies bonus (50 Short, 120 Tall, 250 Skyscraper). Between the Street Doors outro and the stats comes the **convoy scene** (see "The getaway: The ending"), and the stats gain "People out of the city".
- **Supplies** come from crates, a reward for each new floor reached (5), each landing powered (20), and kills (see "The way back": kill pay). They buy, at the **Roof Workshop** (20 purchases in all, priced so a player who beats a Short tower can buy 5 or 6, and buying everything takes about a beaten Tall tower plus 2-3 Skyscraper tries; prices in "The way back", as built):
  - **Weapons (8):** each hero's alternate weapon. UNIT-9's and Vesper's appear once those heroes are found.
  - **Crew types (2):** Kaboom, Patch.
  - **Black-box sensors (4):** Mk II to Mk V.
  - **Overload upgrades (3), bought in order:**
    1. **Bigger Bang:** blast radius 64 → 96 px.
    2. **Deep Pulse:** the final scan also records the floors directly above and below.
    3. **Dead Man's Switch:** a survivor who dies in a fight (not in a landing or on the roof) Overloads automatically, with the scan and blast, so no death is wasted. Can be turned off on the crew card.
  - **Kit (3):** +1 heart for every hero; a medkit at the start of each life; a 4th starting survivor.
- **Saving (3 slots):** each slot holds Workshop unlocks, banked supplies, found secret heroes, towers beaten, and the tower in progress. It saves at every new floor, every death, every landing, every purchase, and on Save and quit, so closing the tab loses at most one floor. Each slot shows: tower height and deepest floor ("Skyscraper, floor 63"), crew left, towers beaten, supplies, last played; between towers, "Between towers" with best floor, supplies and secret heroes found ("New crew, no tower yet" only for a slot with nothing in it). Settings (volumes, vibration, screen shake) and records (deepest floor per height, fastest Short tower) are shared by all slots.

## Screens

Every screen has a background from existing art; none is a blank fill.

- **First load:** index.html shows a plain HTML/CSS loader (the name, a sliding bar, "Loading...") from the first byte, so a slow network never shows a blank page; the game's own canvas loading bar replaces it on its first frame.
- **Title:** title-art (the tower at night with the horde at its foot) with the horde loop, the logo drawn in code, Continue (last slot), Load, New Game, Settings. On phones: Continue and New Game full width, Load and Settings side by side under them, all above the horde (no save yet: New Game and Settings side by side). No credit line on the title (credits live on the Credits screen). "Press any key or button". Fullscreen button on phones.
- **Load:** over title-art dimmed: the 3 slots with summaries, Delete (asks first). New Game with all three full asks which to replace ("Replace Skyscraper, floor 63?"). An unreadable slot says "This save can't be read", with Delete.
- **How to play:** one card drawn in code from the game's sprites (doors and listening, kick, takedown, black box, relay landings, the controls for the device in use). In the pause menu; not forced before play.
- **Tower Select:** Short, Tall, Skyscraper as three silhouettes of different heights drawn in code over bg-skyline; "Recommended" on the shortest one not yet beaten. Skipped on a slot's first game.
- **The Roof** (every new game, between lives, after riding back up): roof-hub, with the living crew drawn from their sprites round the radio monitor, whose screen shows the death summary line (on phones drawn at 2x, with fewer floor strips under it; saved with the tower, so Continue shows the same report; a save from before that says "Radio check. The crew is standing by."). The living crew stand at 2× on the roof floor round the radio crate (the picked survivor in front with an arrow over them, up to four more a step back; a crew too big for the strip to stop short of the crate shows only the picked one beside it, and 7+ ready on a 480-wide screen shows none). **Loadout card** for whoever is picked (it follows the highlight): name and role, hearts, the current weapon (signature or alternate, with its icon: the alternate's own icon, or the hero's hands holding the signature at 2×), its Power / Rate / Range bars and trait (the crew card's), special and its cooldown, signature takedown, anything carried (keys, a heavy weapon), and the set-out line in quotes; on a desktop it sits right of the monitor above the buttons, on phones a slim one (name, hearts, weapon, special, takedown) sits under the buttons. **"Who goes down?"**: the crew strip of portrait cards (name, hearts; the lost greyed out) sits front and centre left of the buttons and has the focus, the next in line highlighted with an arrow. Arrows / stick move along it (moving picks); a press on the picked card sends them. Mouse and touch: a tap picks a card (the next in line is preselected, but a first tap on it only picks it too), the picked card pulses "again" in green, and a second tap on it sends (cards and buttons are at least 44 CSS px on phones). The buttons, in order (menus.js:237–244): **Send <Name>**, Start (the landing picker, deepest preselected), Crew card, Workshop (a badge when something's affordable), Gun Rack (a badge when a new weapon was racked), Map, **Convoy** (on towers with the `parts` flag; it replaces Tower stats there, and Tower stats is the Convoy board's second page; towers saved before the getaway change keep **Tower stats**), Save and quit: eight either way. Kilowatt's line shows in the **ON AIR strip** under the monitor (x 12, y 121, 284×50), never inside the CRT; up (or right off the strip's end) reaches them, left or down goes back to the crew. Nobody is sent until the Roof has been up 0.6 s with 0.3 s of quiet.
- **The Roof's vending machine (issue #9):** a snack machine stands at the right end of the crew's spot on the roof (its art at the painting's scale; the crew huddle left of it). It's a tappable prop and a stop on the Roof's focus grid (arrows / stick reach it; a press buys), not another button row (the button column is full on phones). Each press heals the survivor picked to go next by up to a heart, **5 supplies for each half heart healed** (at 3½ of 4 a press costs 5 and gives ½), up to their full hearts: useful when someone rode back up hurt. A "5/½" price tag on its front (red when it can't sell: full, not enough supplies, or Vesper: "not for me", issue #19); a line under it says what happened; the lit 'vending' frame and a coin-and-clunk sound on a sale. balance.mjs: a 4-heart refill is 40, 5.9% of a median beaten Short. The line saying what happened sits under the machine, clear of Kilowatt's strip.
- **Crew card:** opens from the crew strip: portrait, name, hearts, weapon (signature or alternate), special, bio, Dead Man's Switch on/off once bought.
- **Workshop:** roof-hub dimmed, with the workbench prop in front; a grid of unlocks by tab (Weapons, Crew, Sensors, Overload, Kit), each with icon, cost and what it does. A weapon is one hero's alternate, and says so (issue #13): their name in orange over the weapon's ("Whisper's"), their small face bottom right of the card, and on the info bar's buy line "For Whisper only (and Whisper-type newcomers)" with the face again.
- **Elevator ride:** the car interior built from the zone-1 elevator door tiles, over the shaft tiles scrolling past, floor numbers ticking (1.5 s, skippable).
- **Pickups pop:** in a lit room an unopened supply crate has a 1-px warm-yellow rim that gently pulses and an occasional four-point sparkle; medkits and snacks get the same, fainter (white / green rims) and bob a pixel; keys and weapons keep their own looks (weapons their tier outlines). Taking supplies pops a big yellow "+N supplies" with a burst of sparks and a bright chime over the pickup sound.
- **Gameplay HUD:** top-left hearts, hero portrait, special cooldown, heavy-weapon ammo when held; top-right "Floor 63 / 100", supplies carried (with a spanner and "×2" to its left while vehicle parts are carried), pause and map buttons. The Use prompt with its label and hold ring; the listen ring at a door; the route arrow on cleared floors; the siege timer during the Alarm Siege. Toasts ("Black box signal: strong", "Alarm!", "Too big to fit", "Groans: 3, 1 awake").
- **Tower map:** the whole tower as a stack of floors, scrollable (keys, stick, wheel, drag), 10 floors at once (6 on touch, where every icon and label is drawn at 2x); known rooms with pixel icons drawn in code: each enemy kind its own shape (shambler, runner, screamer, bloater, brute, crawler, risen crew), red awake / blue asleep / faded when only sensed through a wall, spread apart so a crowded room still counts; drums, supplies, food and medkits, keys, heavy weapons, survivors, turrets (dim when off), lasers, vents, stairs up/down, elevators, shafts, relay landings, vehicle parts (a spanner, by what the box knows: by the floor number, in the room, or at its spot) and a compact convoy strip along the top; listen counts on doors, unknown floors dark, death crosses with labels (the newest death on a floor always has its label; an older one whose label would overlap it goes without, its cross stays), cleared floors marked "Clear"; you are clearly marked (issue #7): your floor's row glows faintly with its number in yellow, the room you're in has a pulsing yellow outline, a bobbing yellow pointer hangs over your spot and a yellow bar marks it (drawn under the crosses, with small ends above and below the strip when you stand on one). Elevators are drawn as a lift-car icon (cyan, an up arrow: a relay landing's elevator) and a broken one you drop down as a grey car with a down arrow (a shaft), on every floor that has one, seen or not (they're part of the building). A short legend (you, awake, asleep, supplies, death) sits at the bottom; Use (or the Map key button on touch) opens the full map key with every icon.
- **Signal Lost:** the frozen last frame under static inside the radio-monitor frame, the killer named; after about 1.2 s the press-to-continue prompt, then the Roof on a fresh press.
- **Pause:** over the frozen game, dimmed: Resume, Map, How to play, Settings, Report a bug, Overload (hold to confirm), Save and quit. A death's last beat, the Overload's scan and blast, and the Street Doors outro never pause (nor do focus loss, turning the phone or unplugging a pad then): they play out to Signal Lost or The Street, so a save can't keep a survivor with 0 hearts.
- **Settings:** over title-art dimmed (or the frozen game when opened from pause): music volume, effects volume, mute, vibration, screen shake on/off, Report a bug, Credits.
- **Settings > App** (install and updates; `src/pwa.js`, `screens/app.js`): **Install app** (only while the browser has offered an install and the game isn't already running as an app: `display-mode` standalone / fullscreen / minimal-ui, or `navigator.standalone`) opens the browser's real install dialog; on iPhone/iPad Safari, where there's no such dialog, two lines with a share icon drawn in code: "Install: tap Share / then Add to Home Screen"; elsewhere nothing. **Check for updates**: "Checking...", then "You're up to date", "Can't check: you're offline", or the button becomes **Update ready: Restart**. A version line: "Version: 28 Nov 2026 (abc1234)" from the service worker's stamp, "Dev build" when unstamped. The Settings row reads "App: update ready" with a badge while an update waits. A sub-screen because Settings has no room left on phones.
- **Install on the title (removed on request, 2026-11-28: Install lives in Settings > App, which also shows the iPhone/iPad Share hint; the title keeps only the Update toast):** it was a small Install button at the top left (clear of the logo; 44 px tall on phones), only when the browser offers one; keys and pads reach it with up from the menu's top row (down returns). On iPhone/iPad Safari not running as an app, the same Share hint as a plate there instead, once, until tapped away (`dwtd-ios-hint`). `beforeinstallprompt` is caught by index.html's first script (its default banner held back) so it's never missed; `prompt()` runs only from a tap, click or key (a controller press isn't a user gesture to the browser, so then it asks for a tap or a key); after the choice the offer is used up; `appinstalled` hides the buttons and shows "Installed!".
- **Updates:** sw.js no longer skips waiting on install: a new version caches itself in the background and waits. The page (pwa.js) watches `updatefound` / `waiting` and shows **Update ready: Restart** as a toast only on calm screens (title top left, Roof left of the crew under the radio, pause top centre, Settings below or beside the panel when there's room), never in play, the map, rides or cards. A tap on it, or Special ({special} shows on its key cap), saves, posts `SKIP_WAITING`, and reloads once on `controllerchange` (one reload per 10 s at most, and a 4 s fallback). The first visit's worker still takes the page over without a reload. Checks: at launch, when the game becomes visible again (at most every 30 min, `dwtd-update-checked`), and from Settings > App. The Pages workflow stamps `VERSION` (the commit) and `BUILT` (build time) into sw.js; the page asks the controlling worker for them by message.
- **Tower Fallen:** roof-hub darkened, the radio monitor showing static, with the stats; if a landing was ever powered, one Kilowatt sign-off in the ON AIR strip.
- **Convoy scene** (win, after the Street Doors outro): the side-on street-convoy backdrop, Kilowatt and her van, the finished vehicles loading and rolling out, the tally in a top band; no stats panel (see "The getaway: The ending").
- **Convoy board** (the Roof's Convoy button): two pages, the convoy and Tower stats (see "The getaway: The Convoy board").
- **The Street** (win, after the convoy scene): street-dawn, with the surviving crew drawn from sprites walking out, and the stats, with "People out of the city" added.
- **Sound Check** (request 12): the "Radio Shack", a fun soundboard of every sound in the game, reached from Settings (and so from the pause menu). See "Sound Check" below.
- **Credits:** over title-art dimmed: made by gamegen with Claude, game idea by Derek Z, with contributions from Dennis C, Sera G and Rich C, the font and its license.

*As built, bug check 2 (2026-11-28):*
- **Siege messages:** one wording, "WAVE 1 / 3", on the plate and the banners; the LOCKDOWN!, wave and LIFTED toasts and the "LIFTED!" comic word are gone (the banners say it), the wave and hold-out plates wait while a banner is up, and the cabinet's weapon gets no name pop over the hero (its Take prompt names it). Toasts that aren't alarms or zone names (good, bad, info) wait, hidden and not ageing, while a banner or a speech bubble is up. On touch, banners sit up under the HUD, clear of the button row.
- **Touch Use button:** now always shown (see Touch layout): a short verb per kind of target ("Take", "Swap", "Stairs down", "Hold: Roof"), at most three short lines, 8 px type for a word over six letters.
- **Prompts and callouts:** a big comic word (2x or more) under 0.6 s old within 100 px of the hero hides the Use prompt; a one-shot weapon (the One-Liner) going empty makes no "empty" toast (its quip is the moment).
- **Listen count tag:** beside the door frame on the side away from the hero, at the door's top (the Open prompt sits over the door).
- **Hint strip:** while carrying a found weapon, Special and then Crouch drop before Overload does.
- **Found weapon box:** with the own gun up it widens to say "OWN GUN" and dims the found weapon's ammo.
- **Supplies on screen:** whole numbers (see Kill pay).
- **Signs:** in-world signs draw their keys as keycaps, like the prompts; toasts step down past a sign they would cover.
- **Map (phones):** the death label is 1x in the gap above its own floor's strip; the key's rows close up so it ends above the Hide key button; Boss and Elite rows in the key.
- **Roof loadout card:** the signature gun alone (cut out by the sheet's weapon mask), centred at 2x when it fits on a lit well, like the Workshop's icons.
- **First load:** the HTML loader is placed by the same sums as the canvas (render.js resize) and uses the bundled pixel font (preloaded), so the title, empty bar and "Loading 0%" don't move when the canvas loader takes over.
- **How to play (touch):** the controls rows close up on short phones so "Dying is how you scout" sits inside the panel.
- **Tower Select:** the way back box lists all three settings ("Respawns: On", "Restock: Half", "Keep deepest: On"); its panel's note wraps inside the frame. Settings and Tower Select write On / Off and Half with a capital.
- **Wording:** "Floor 6 / 25" everywhere (pause too); the boss card's health reads "BOSS HP 110 / 110"; touch Map and Pause hide during the boss and hero cards.
- **Workshop:** names wrap at spaces only ("Double-barrel" stays whole); the owned check sits bottom right. **Sound Check:** on narrow screens the tabs drop their counts, then shorten, and never run past the edge.
- **Siege drums:** a fuel drum in a siege room stands 96+ px from its doors, the shutters by them and any way in, and one next door 96+ px from the siege room's doors (moved where the floor is built and drawn, so generation and Short fingerprints don't change).
- **Boss taunts:** a short white line over the boss as the Maitre d' or Middle Manager calls help ("TABLE FOR TWO!", "LET'S CIRCLE BACK!") or the Doorman charges ("NO TICKET!").

### Sound Check: the Radio Shack

The person asked for easy access to a sound check that plays every sound in the game in a fun way, with matching graphics where sensible. It's a screen of its own, styled as the crew's radio shack on the roof (sound-booth background, the radio monitor as the centrepiece, a boombox, VU meters and a mixing desk drawn in code):

- **Tabs** (like radio channels): Music, Guns, Arsenal, Booms, Zombies, Crew (voice lines), Newcomers, Doors & Gear, UI (the nine in soundcheck.js:32), plus **Radio** (Kilowatt's lines and the getaway's sounds and tunes). Every file in the audio manifest appears exactly once; the count shows on each tab ("Guns 22").
- **Pads:** each sound is a chunky pad with an icon or the sprite it belongs to. Press it (tap, click, Enter or ✕) and it plays with its own little show on the stage above the desk:
  - **Guns:** the hero who owns the gun steps onto the stage and fires it (their shoot frames, muzzle flash, casings), at a paper target zombie that reacts.
  - **Booms:** a fuel drum (or grenade, rocket, Overload box) on the stage goes off with the real explosion effect, cosmetic stream and all, so every press looks a little different; the Overload pad plays the scan ring too.
  - **Zombies:** that zombie walks on and does its thing (groan, shriek, bloater pop with acid, brute roar with a stomp shake).
  - **Crew:** the hero's portrait slides in with a comic-book speech bubble showing the line's text, and their sprite does the setting-out pose; Nick's yelp has him hopping on broken glass.
  - **Doors & Gear:** the prop itself (door creaks open or flies off, lockdown slams, fuse box flips, vault swings, elevator dings, keycard beeps).
  - **Music:** the radio monitor turns into a spectrum display (bars from the Web Audio analyser), the track's name and zone show with that zone's cutaway mock as a backdrop; play/stop and a scrub bar.
  - **UI:** the sound plays with the matching UI element pulsing.
- **Fun extras:** "Shuffle" plays a random pad every 1.5 s like a radio DJ; "Chain reaction" fires every Booms pad in sequence with the stagger rule; holding a pad repeats it. Variants of one sound (three pistol takes) cycle on each press, with "take 2 of 3" shown.
- **Always readable:** VU meters and the analyser show something is playing even when muted (with a "Sound is off" banner and a one-press unmute), and volume sliders for music and effects sit on the desk.
- **Controls:** every pad works by mouse, touch, keyboard and controller (stick or d-pad between pads, ✕ to play, L1/R1 to change tab, ○ to go back). It fits phone landscape: pads scroll within a tab.
- **Art:** a sound-booth background painting (nanogen, the roof radio shack interior, empty), a boombox prop, a paper target zombie and a small set of pad icons for sounds with no sprite (imagegen2); everything else reuses the game's own sprites and effects. Budget: up to $10.
- **Proof:** the play-test presses every pad once (via the debug hook `soundCheck.list()` and real clicks on a sample), checking each plays the right file with no console errors, and screenshots each tab at desktop and phone sizes.

## Juice

**The feel (from the person, request 11): quality pixel effects and fun animations, sometimes flashy fun, like an 80s action movie.** Explosions especially should be fun and feel *a little non-deterministic but predictable*. How that works:

- **Predictable where it matters:** every explosion's damage radius, damage and timing are fixed and readable (a drum always blasts 64 px; the Overload 64/96 px; a grenade's fuse is always 1.2 s with a blinking light), and the danger area flashes a ring for a frame or two before it goes (drums and grenades; the Overload marks its radius with floor brackets instead, and no ring is drawn over its blast). Gameplay stays on the seeded streams, so replays and recorded solutions still match.
- **Never the same twice in the look:** everything cosmetic comes from a separate *cosmetic* random stream that gameplay never reads: a fireball built from 3 to 6 overlapping pixel puffs of varied size and timing, 8 to 20 debris chunks (glass, paper, ceiling tile, zombie bits) on varied arcs that bounce and settle, sparks, a smoke column that drifts and thins, a light flash that tints the room orange and fades, a varied camera kick (direction and strength within a fixed band), and 0 to 2 delayed "secondary pops" (small cosmetic bursts after the main blast).
- **Chain reactions read like a movie:** drums caught in a blast go off one after another with a short stagger (0.12 to 0.3 s each, from the seeded gameplay stream, so the same chain plays the same way in a replay), each a little bigger on screen, with the camera kick building.
- **Big moments get the 80s treatment:** a brief slow-motion beat (0.4 s at 30%) and a white-hot flash frame on the biggest blasts (Overload, a chain of 3 or more drums, the brute's death), a low "boom" layered under the sound, and lingering scorch marks, embers and smoke.
- **Pixel-effect rules:** all effects are drawn on the 1× pixel grid (no smooth blurs or sub-pixel scaling), in the game palette's ramps (fire on yellow → orange → red → smoke grey; acid on green; sparks on yellow/white), with additive-looking light done by palette steps. A "Screen shake" off setting also tones down flashes for players who need it.
- **Fun animations:** squash and stretch on jumps and landings, recoil on every shot (the hero's arm kicks back a pixel, the screen nudges for heavy guns), zombies that stagger, spin and crumple differently each time (cosmetic stream) and then lie on the floor as that creature lying dead (issue #20: each type's own lying frame, 'dead' in the sprite manifest, drawn with its floorRow on the floor line, a quick flatten as it lands, instead of the standing sprite turned 90°; the mascot keeps its costume heap; risen crew, drawn from their hero's frames, are laid down and flattened in code; the stop at doors and walls and the fade are as before; contact sheet .gamegen/fixall/20-dead-bodies-contact-1x.png), heroes' one-liners with a comic-book pop-in, kicked doors that tumble and skid, and a little victory pose on rescues and landings.

Must-haves:
- Door kick: a hit pause (60 ms), the door flies off its hinges, dust, a thud, and the room's darkness peels away left to right. Quiet open: a slow creak and a soft reveal. Listening: groans muffled in code, a ring filling.
- "Zzz" over sleepers, "!" on waking (with its sting), stars on stunned zombies; a takedown with a soft crunch, a puff of dust and no "!" anywhere.
- Muzzle flashes, shell casings that bounce and stay a few seconds, enemy hit flashes, hit sounds and knockback.
- Fuel drum explosions: screen shake, a flash, flying debris, zombie bits, a scorch mark that stays. *As built:* every scorch (drums, grenades, the Overload) is an irregular soot splash: a ragged band on the floor, thin streaks of uneven height licking up the wall, a few specks; never a round edge or dome. Its shape comes from a hash of the spot (look only), so it stays the same every frame and after a reload.
- The black box: static, "SIGNAL LOST", then the Roof summary with new rooms flashing.
- Overload: the charge whine rising, the hero's Overload line, the scan sweeping the floor and lighting every room it crosses, a white flash, the Overload blast (the biggest in the game), a long screen shake, and "FULL SCAN SENT" over the static (as rebuilt below: no rings).
- **Overload, made much cooler (request 30):** a three-beat movie moment instead of a big drum blast. (1) **Charge:** during the 1.5 s hold the black box glows hotter (blue-white core, crackling arcs to nearby metal, the hero braced, the room lights flickering and the music ducking to a rising whine). (2) **Scan:** time freezes for a beat as the scan ring sweeps the whole floor in a bright cyan wave, every room it crosses flashing its outline and enemies lighting up as silhouettes. (3) **Blast:** a generated multi-frame pixel explosion sprite (core flash, a fireball that blooms and rolls, a shock ring that tears through walls' paint and blows the doors in its radius off), white frame, 0.6 s slow-mo, chunks of ceiling and glass, a column of smoke and embers that lingers, scorched floor, and the floors above and below shaking (dust raining in the slices) with a long camera kick. **No bubble** (request 31): nothing round or dome-shaped; the fireball bursts up and out, hits the ceiling and rolls sideways, and a flat blast wave tears left and right along the floor. Still predictable: the damage radius (64 / 96 px with Bigger Bang) is shown during the charge by hazard brackets on the floor at its two edges (not a circle) and never changes; only the look varies on the cosmetic stream. The scan is a vertical sweep line moving across the floor, not a ring.

*As built:* the hold is still 1.5 s and the radius, damage and kills are unchanged; when it completes, the floor holds completely still for a 0.4 s scan beat (nothing moves, so the outcome is what it would have been), two sweep lines run out from the box to both ends of the floor, then the blast happens. The pause menu's Overload goes through the same beat; a Dead Man's Switch skips the charge and the beat and sweeps over the blast. Blast art: game/assets/fx/overload (two looks, flipped at random, standard 144×96 or Bigger Bang 208×96; the wave starts on blast frame 2 and is mirrored for the left). Slow-mo stays 0.5 s at 30%. Debris and smoke are square pixel tufts, not round puffs; drums set off by the Overload lose their rings and round puffs too. Dust falls in the floors above and below and their slices shake (toned down with Screen shake off). Sound: overload-charge under the hold (music ducked), overload-scan on the beat, overload-blast-big with the old overload-blast layered at 0.6. The Sound Check's Booms tab plays the same three beats (charge, scan, blast) for each new sound; scan pulses there are sweep lines too. The hero's Overload line (bubble and voice) pops a quarter second into the charge (or on the scan beat from the pause menu) and is gone when the blast lands; comic words and speech bubbles are drawn on a top layer over every blast, fire column and wave, and a big word slides sideways off the wall signs; a kill-chain plate waits until a big word has gone, so they never overlap. The frozen frame behind Signal Lost / Full scan sent has no bubbles, words, plates or toasts left in it. The pause menu's Overload button fills red from left to right as it's held, with the charge whine.
- Rescue: the survivor's voice line, a portrait slide-in, "+1 crew".
- The elevator ride with floors ticking past.
- Sound on every action (see Audio).

Nice:
- Flickering lights, sparking wires, rain on the penthouse windows.
- Blood decals on walls (cartoonish, dark red, no gory close-ups).
- A slow-motion beat when the last zombie in a room dies.
- Squash and stretch on landing.
- With Mk II sensors, zombies as flat slate-blue shapes moving in the dimmed rooms next door, slumped if they sleep (a hint, not a reveal; light enough to see against every zone's walls, issue #25).

## Art direction

- **Style line (in every image prompt):** "gritty 16-bit pixel art, side-view cutaway of a night-time office skyscraper, sodium-orange emergency lighting, sickly green zombie glow, deep navy shadows, crisp dark outlines, chunky readable silhouettes, 80s action-movie camp". Prompts never name a film, actor or real character.
- **Nick's likeness:** every Nick prompt leads with his own features (big moustache, dark curly mullet, stocky). Look at mock-hero-nick and portrait-nick when made; if the face reads as a real actor, regenerate.
- **Style anchor:** Deuce in an idle pose, made first in imagegen2 and checked at game size against a zone-1 tile at 1×. Every other character mockup is made with it as reference, so the mockups are the production references.
- **Palette:** one shared palette of about 32 colours saved as game/assets/palette.png: 8 key colours (night navy #121a2e, shadow #0a0d16, emergency orange #ff8a2a, warning yellow #ffd23f, zombie green #7bd84a, blood red #a8222c, office grey #8a8f9c, glass cyan #6fd3e0) plus 3-step ramps for skin, hair, cloth, metal, a zombie-skin ramp, and a reserved 3-colour **weapon ramp** (code recolours it to show the alternate weapon).
- **Readable on a phone:** lit room interiors are mid-value warm orange, not dark; heroes get a 1-px warm rim light; zombies a 1-px green glow outline; each hero has one signature colour block (Deuce brown jacket, Mags orange overalls, Whisper grey suit, Kaboom yellow hat, Patch teal scrubs, Nick white undershirt, UNIT-9 pale blue, Vesper crimson cape).
- **Camera:** side view following the hero; the floors above and below show as dark slices. Logical height **270**; logical width grows with the screen's shape from 480 up to 600, so wider screens show more of the floor rather than bars. Heroes about 28 px tall in a 32×32 frame, rooms 90 px tall. Full-screen paintings are 600×270 with everything important in the centre 480; the skyline is 960×270 for parallax. The HUD anchors to the real edges. **Phones (touch, screen under 500 CSS px tall):** the play view's world is zoomed 1.25× (it shows W/1.25 × 216 logical px: the floor above's bottom edge, the current floor with its floor line at y 162 of 270, and the upper part of the floor below), drawn into its own layer and scaled once to the screen, so at 4× device scale every world pixel is an even 5×5 block. The HUD, prompts strip, toasts, hero shot and every menu stay on the 270-row layer at 1×, so they fit exactly as before. The HUD also keeps clear of a notch (env(safe-area-inset-left/right) past the letterbox).
- **Scaling:** worked out in device pixels (window size × devicePixelRatio). Use the largest whole-number scale for 270 rows; if that fills less than 85% of the screen height, use the exact fractional scale instead (nearest-neighbour, `image-rendering: pixelated`, smoothing off). The rest is navy letterbox. For example: 1920×1080 → 4×; 1280×720 → 2.67×; 667×375 at 2× DPR → 2.78×; 844×390 at 3× DPR → 4× with 600 wide.
- **Pixel pipeline (every character sprite and frame), in this order:**
  1. imagegen2 at 1024×1024 (its smallest square; under 655,360 pixels is refused), transparent, prompted for big chunky pixels, with the **raw 1024 mock** as the first reference (anim8gen's canonical reference) and the anchor second. The weapon (Vesper's claws, UNIT-9's emitter) is prompted as **flat magenta #ff00ff**; frame review rejects frames where it isn't.
  2. anim8gen aligns each animation's frames on one shared canvas (stabilised anchor X).
  3. Brightness-match every frame to frame 0, at full size.
  4. Downscale by **one fixed factor and feet row per character**, taken from its base mock (never fitted per frame), with a box (area) filter.
  5. Quantise to palette.png. Magenta pixels map to the weapon ramp and are written out as the frame's **weapon mask**; the mask's centre is the hand point for a held heavy weapon (masked pixels are hidden while one is held). The base idle sprite's weapon pixels are marked once by hand in Pillow.
  6. Add the 1-px rim light (heroes) or green outline (zombies) in Pillow, then hand-check and fix stray pixels.
- **Portraits:** imagegen2 with the raw 1024 mock and the cleaned 32-px sprite upscaled nearest-neighbour as references, then the same downscale and quantise to 64×64.
- **Risen crew:** drawn in code from that hero's own frames: zombie-skin ramp swapped in, hunched (top rows shifted 2 px forward), green outline, run frames at the risen's speed, run frame 2 as the lunge. No new art.
- **Backgrounds and tiles:** nanogen pro with the zone's cutaway mockup as reference, then the same quantise step. "Seamless" is only prompt wording in nanogen, so wall and floor textures are made at 64×64 or larger and offset-checked in Pillow (shift by half, look for seams, patch). Paintings are made at 21:9 and cropped to 600×270. Map icons, the HUD heart, the logo, signs and every bit of text are drawn in code with one bundled pixel font (Silkscreen, OFL).
- **Props with two states:** the second state (burst tank, open vault, open coffin, powered charging bay, fuse on, open lockdown door, broken crate, broken UV lamp, turret off, open gun locker) is an imagegen2 edit of the first state's sheet with it as reference, so they match.
- **Paintings never show the crew:** roof-hub and street-dawn are painted empty; the real crew is drawn on top from their sprites in code, so the picture matches who's alive.
- **Painted scenes draw people at 2×:** the roof-hub painting was painted at a closer camera than the 1× game sprites (its stairwell door is 92 px tall, its handle 47 px off the floor, the radio crate 33 px; a hero is 27 px), so the crew on the Roof and the run to its door are drawn at **2×** (whole pixels, nearest-neighbour, crisp; `drawFrame(..., { scale: 2 })`), standing on the roof floor round the radio crate (front row at y 246) with the crew strip stopping short of the crate. The door is still about 1.7× a 2× hero: the painting's own scale is nearer 3× (a 3× hero's head sits just under the lintel), but 3× people (81 px, a third of the screen) crowd out the Roof's monitor, cards and buttons, so 2× is the compromise. Scenes judged and kept as they are: **The Street** stays 1× (street-dawn's entrance doors are 38 px tall: 1× heroes fit them; 2× would stand taller than the doors), the **title** horde stays 1× (the painted horde's heads are about 11 px, close to the sprites' 8; at 2× the sprites dwarf it), **Tower Fallen** draws no people, the **elevator ride** car is drawn in code at game scale (1×), and the **Sound Check** stage already draws at 2×.

## Audio direction

- **Music** (120 s each, instrumental, looped in code with a 1.5 s crossfade; a short quiet gap of 2 to 4 s between some loops so it doesn't drone):
  - Title / Roof: a tense, lonely synth theme, wind and radio static under it.
  - Zone 1 Penthouse: slow-burn 80s synth action, low bass pulse.
  - Zone 2 Offices: driving synthwave with a drum machine.
  - Zone 3 Labs: cold, glitchy electronic.
  - Zone 4 Hotel & Mall: grimy, distorted mall muzak turned sinister.
  - Zone 5 Lobby / Street Doors: full-throttle action, guitars and synths.
  - Victory sting and Tower Fallen sting (5 to 8 s).

### Music: still to decide (ask again once the game is playable)

The current plan is 80s action movie as the backbone, with each zone giving it its own flavour, all instrumental:

| Where | Mood |
|---|---|
| Title and the Roof | Tense, lonely synth theme, wind and radio static under it: the crew waiting by the radio |
| Zone 1, Penthouse | Slow-burn 80s synth action, low bass pulse: the opening of the movie |
| Zone 2, Offices | Driving synthwave with a drum machine |
| Zone 3, Labs | Cold, glitchy electronic |
| Zone 4, Hotel & Mall | Grimy, distorted mall muzak turned sinister |
| Zone 5, Lobby and Street Doors | Full-throttle action, guitars and synths: the final reel |
| Stings | A short victory blast, a short "Tower Fallen" sting |

The arc is deliberate: lonely and slow at the top, building to full action by the street, so the music climbs as you descend. Each track is about 2 minutes, looped with a crossfade and an occasional short silence so it doesn't drone over a long tower.

Two other directions are on the table:
- **All-in 80s action-movie score** everywhere (big gated drums, saxophone, power chords), with Labs and Mall as flavours of it rather than departures.
- **Horror-first:** minimal, dread-heavy analogue synth, with the action sound saved for the finale.

**Decision:** made by listening, once the game is playable. The build makes the planned set first; the person then hears it in play and picks this mix or one of the other directions, and the tracks are remade to suit.

- **Sound effects** (short and punchy, 83):
  - Signature weapons (8): dual pistols, shotgun, silenced shot, grenade launch, hacked defibrillator, revolver/machine pistol, arm laser, claw swipe.
  - Alternate weapons (8): hand cannon, double-barrel, silenced SMG, cluster pop, Code Blue, lever rifle, arc zap, bat swarm.
  - Heavy weapons (3): flamethrower loop, rocket launch, empty click.
  - Explosions (2): explosion (shared by drums, grenades, rockets, breach); the Overload blast (deeper and longer, layered with the explosion in code).
  - Hits (4): bullet hits zombie (2 variants), zombie death splat, silent-finish crunch.
  - Specials (8): roll whoosh, shoulder slam, smoke puff, breach beep, heal chime, elbow-drop impact, shield hum, mist whoosh.
  - Movement (4): jump, land, footsteps in shoes, bare footsteps.
  - Doors (7): creak, kick, kick-shove, brute door smash, lockdown slam, vault door, revolving door.
  - Hurt and death (5): hurt, male death grunt, female death grunt, robot shutdown, glass crunch.
  - Zombies (9): groan (also muffled in code for listening), bite, runner screech, screamer shriek, bloater pop, acid sizzle, brute roar, crawler skitter, "!" wake sting.
  - Horde (1): a horde loop (audiogen `--loop`) under the title and the Street Doors.
  - Security (4): turret beep, turret shot, tripwire alarm, a hiss (once the UV burn; now Vesper turning down a snack or a medkit, issue #19).
  - World (8): vent crawl, elevator ding, elevator hum, fuse box flip, switch click, keycard beep, coffin creak, robot power-up.
  - Pickups (3): supplies, medkit/snack, weapon pickup.
  - UI and story (9): Overload whine, scan pulse, rescue fanfare, Workshop purchase, UI move, UI select, map open, toast, radio static ("signal lost").
- **Voice:** the 25 lines in "Voice lines" above.
- **The getaway (issue #2):** 14 new effects (radio tuning sweep, part pickup jingle, parcel hatch clunk + bell, radio hum loop, three engine starts, siren whoop, bus air horn, van horn toot, convoy pull-away, small crowd cheer, tally tick, tally hit), two short original tunes (a 6–8 s music-box ice-cream jingle, no named tune; a 20–30 s instrumental "Radio Free Downtown" outro for the convoy scene) and Kilowatt's 38 lines in one library voice not already used. `radio-static`, `map-open`, `pickup-supplies`, `arsenal-empty-drop` and `fuse-flip` are reused. Her voice is on the voice bus and always gives way to a hero's line. Full lists: "The getaway: Sounds and music" and "Voice: Kilowatt".

## Asset list

Prices used below (real logs): imagegen2 medium 1024² with a reference ≈ $0.06, estimated at $0.08 (knit-knack ASSETS.md); nanogen pro 1K/2K $0.134; an anim8gen 4-frame animation ≈ $0.21 (knit-knack) and 4 frames from 6 edits ≈ $0.45 (xmas-everywhere), so about $0.09 a frame with retries; music ≈ $0.30 a minute; sound effects ≈ $0.12 a try; voice lines ≈ $0.01 each.

| ID | What it is | Tool | Refs | Size and format | Transparent | Animation | Priority |
|---|---|---|---|---|---|---|---|
| anchor-deuce | Deuce idle, the style anchor, made first | imagegen2 medium, style line | — | 1024² → 32×32 PNG | yes | — | must |
| mock-hero-{mags,whisper,kaboom,patch,nick,unit9,vesper} | A sprite-style mock of every other hero, idle (each becomes that hero's base sprite) | imagegen2 medium, style line | anchor-deuce | 1024² → 32×32 | yes | — | must |
| mock-zombie-{shambler,runner,screamer,bloater,brute,crawler} | A sprite-style mock of every zombie kind (each becomes its base sprite) | imagegen2 medium, style line | anchor-deuce | 1024² → 32×32 (brute 48×48) | yes | — | must |
| mock-risen | Risen Deuce, from Deuce's sprite by the risen rule | code | anchor-deuce | 32×32 | yes | — | must |
| mock-lineup | All 8 heroes and all zombies side by side, at 1× and 4× | code (Pillow composite) | the mocks | — | — | — | must |
| mock-zone{1..5} | One cutaway floor per zone, characters from the mocks composited in | nanogen pro 2K 16:9 | anchor-deuce, mock-lineup | → 480×270 reference | no | — | must (zones 1 and 3), should (2, 4, 5) |
| mock-nick | Nick portrait (becomes portrait-nick) | imagegen2 medium | anchor-deuce, mock-hero-nick | 1024² → 64×64 | yes | — | must |
| roof-hub | The empty rooftop at night with the radio mast | nanogen pro 2K 21:9 | mock-zone1 | 600×270 | no | — | must |
| mock-map | The tower map screen | code (Pillow composite) | mock-zone1 | — | — | — | should |
| hero-{deuce,mags,whisper,kaboom,patch,nick,unit9,vesper} | Base sprites and frames | anim8gen (imagegen2), pipeline above | raw 1024 mock first, anchor second | 32×32 + weapon mask per frame | yes | **anim8gen:** run 4f, shoot 2f (Vesper: claw swipe), kick 3f, crouch-shoot 2f, crawl 2f (not UNIT-9), special pose 2f. **Code:** idle bob, jump/fall (run frame 2 + squash), hurt flash, die (fall, flash), stairs and elevator (fade through the door), vent in/out (crawl frame sliding) | must (Patch, Kaboom: should) |
| portrait-{8 heroes} | Crew-card portraits | imagegen2 medium | raw 1024 mock, cleaned sprite upscaled | 1024² → 64×64 | yes | — | must |
| zombie-{shambler,runner,screamer,bloater,brute,crawler} | Enemy sprites | anim8gen (imagegen2), pipeline above | raw 1024 mock | 32×32 (brute 48×48) | yes | **anim8gen:** walk 4f, attack 2f. **Code:** sleep (slumped squash + Zzz), stun stars, death (fall, bits); party-goers are shambler recolours | must |
| zombie-risen | Fallen crew as zombies (not UNIT-9) | code (risen rule) | that hero's frames | 32×32 | yes | the hero's run frames | must |
| tiles-zone{1..5} | Walls, floors, ceilings, windows, door frames, stairwell, elevator shaft and doors, vent duct interior, relay-landing safe room | nanogen pro, Pillow offset-check | mock-zone{n}, anchor-deuce | 16 px grid, textures ≥64 px, one sheet per zone | some | — | must |
| props-zone{1..5} | Named props (below): two sheets for zones 1, 3 and 4, one for 2 and 5 | imagegen2 sheets (8) | mock-zone{n}, anchor-deuce | 1536×1024 → 16–48 px | yes | — | must (set-piece props), should (rest) |
| props-common | Doors (closed, ajar, kicked-off: the closed sprite thrown in code), lockdown door, vault door, fuel drum, supplies crate, medkit, snack, keycard, vault key, fuse box, wall switch, vent grate, turret, laser emitter, UV lamp, broken glass patch, gun locker, monitor bank, blueprint table, shelves, restroom stalls, workbench | imagegen2 sheets (4) | anchor-deuce, mock-zone1 | 1536×1024 → 16–48 px | yes | turret sweep, beams, UV cone, door swing in code | must |
| props-states | Second states of every two-state prop (Art direction) | imagegen2 edits (2) | the sheet it edits | as its sheet | yes | — | must |
| weapons | 8 alternate-weapon icons; flamethrower and rocket launcher as pickup, icon and held overlay (drawn at the mask's hand point) | imagegen2 sheet (1) | anchor-deuce, mock-zone1 | → 16×8 to 24×12 | yes | — | must (heavy: should) |
| radio-monitor | The roof radio set; its screen frames Signal Lost and the death summary | imagegen2 | anchor-deuce, mock-zone1 | → 64×48 | yes | static in code | must |
| bg-skyline | Night city skyline, 2 parallax layers | nanogen pro 2K 21:9 | mock-zone1 | 960×270 | no | — | must |
| title-art | The tower at night with the horde at its foot | nanogen pro 2K 21:9 | mock-zone1 | 600×270 | no | — | must |
| street-dawn | The empty street at dawn outside the revolving doors | nanogen pro edit | title-art | 600×270 | no | — | should |
| ui-panel | Panel frame and button 9-slice, 20 Workshop icons | imagegen2, 2 sheets | anchor-deuce, mock-zone1 | sheet | yes | — | should |
| ui-code | Map icons, HUD heart, logo, signs, How-to-play card, controller symbols, and every effect (below) | code | palette.png | 2–16 px | — | particles | must |
| app-icon | Square app icon from the anchor | imagegen2 + code sizes | anchor-deuce | 512 | no | — | must |
| social-card | Link preview | screenshot of the game | — | 1200×630 JPG | no | — | must |
| music-{title,z1..z5} | 6 looping tracks | audiogen music | — | 120 s mp3 | — | — | must (title, z1, z5), should (z2–z4) |
| sting-{win,fallen} | Short stings | audiogen music | — | 5–8 s | — | — | should |
| sfx-* | 83 effects (Audio direction) | audiogen sfx | — | 0.3–2 s mp3 (horde loop 8 s) | — | — | must (signature weapons, hits, doors, explosions, hurt, deaths, zombies, UI), should (the rest) |
| vo-* | 25 lines (Voice lines) | audiogen voice | — | 1–3 s | — | — | should (Nick's lines: must) |
| mock-convoy-greybox | Grey-box mock of the convoy scene at 480 and 600 wide; settles vehicle sizes, the wheel diameter and the y lines before any vehicle is made | code (Pillow) | hero sprites, street-dawn | 480×270 and 600×270 PNG | no | — | must |
| mock-kilowatt | Kilowatt, sprite-style mock, idle, side view (becomes her base sprite) | imagegen2 medium, style line | anchor-deuce | 1024² → 32×32 | yes | — | must |
| kilowatt | Her standing sprite and gesture | character pipeline; anim8gen (imagegen2) for the gesture | raw 1024 mock first, anchor-deuce second | 32×32 | yes | **anim8gen:** wave / raised mic 3f. **Code:** idle bob | must (gesture: should, cut second) |
| portrait-mama | Portrait for the ON AIR strip, the Convoy board and Sound Check; a 32×32 cut made in Pillow | imagegen2 medium | mock-kilowatt, cleaned sprite upscaled | 1024² → 64×64 (+ 32×32) | yes | — | must (never cut) |
| street-convoy | Side-on street-level backdrop: tower doors at the left, kerb line at y 238, dawn sky, painted empty, no lettering | nanogen pro 2K 21:9 | street-dawn, mock-zone5 | 600×270 | no | — | must |
| vehicle-van | Kilowatt's broadcast van (olive and rust, mast aerial, dish), body with wheels cut out; **the vehicle anchor, made first** | imagegen2 medium, Pillow cut | anchor-deuce, mock-convoy-greybox | → about 96×52 | yes | code: bounce, headlights, exhaust | must (never cut) |
| vehicle-{ambulance,icecream,bus} | White with orange stripe and light bar; pink and cream with a giant roof cone; teal with a dented roof. Bodies with wheels cut out; wheel centres and window rects in the manifest; no lettering or emblems | imagegen2 medium, Pillow cut | vehicle-van first, anchor-deuce | → about 96×48, 88×52, 150×52 (one downscale factor) | yes | code: bounce, headlights, exhaust, siren flash, greyed when unfinished | must (never cut) |
| vehicle-wheel | One wheel for all four vehicles | imagegen2 (on the van's sheet) or Pillow | vehicle-van | one diameter, set in the grey-box mock | yes | 2 frames, turned in code | must |
| parts-sheet | The nine vehicle parts, colour-coded by vehicle (green fuel can, yellow diesel can, keys on a big fob, boxed plugs) | imagegen2 medium sheet (1), the Arsenal item pipeline | anchor-deuce, the vault key and fuel drum sprites | 1536×1024 → up to 16×16 each | yes | code: light pillar, spanner mark | must |
| prop-radio | Reception spot: a transistor radio on a milk crate with a long bent aerial | imagegen2 medium | anchor-deuce, props-common | → about 14×22 | yes | code: blinking cyan light, wave arcs | must |
| soundcheck-radio | Show extras for the Radio tab (pad icons for sounds with no sprite) | imagegen2 medium sheet (1) | the Sound Check pad icons | sheet → 16–24 px | yes | — | nice (cut first) |
| ui-code (getaway) | Parcel hatch with flap and light, map and HUD spanners, board frame and slot silhouettes, convoy strip, ON AIR strip, tally, civilians (newcomer recolours) | code | palette.png | 2–32 px | — | particles | must |
| music-{outro-convoy,jingle-icecream} | "Radio Free Downtown" outro, instrumental; an original music-box ice-cream jingle | audiogen music | — | 20–30 s; 6–8 s mp3 | — | — | must |
| sfx-convoy-* | 14 effects ("The getaway: Sounds and music") | audiogen sfx | — | 0.3–3 s mp3 (radio hum: a loop) | — | — | must (engine starts, vehicle sounds, pickup, hatch), should (the rest) |
| vo-dj-* | Kilowatt's 38 lines | audiogen voice, one library voice not already used | — | 2–4 s (reveals up to about 12 s) | — | — | must (never cut) |

**Named props per zone:**
- Zone 1 (2 sheets): ballroom bar, champagne tower, grand piano, party sofa, wine rack, executive desk, bookshelf, potted palm, coat rack, snack table.
- Zone 2 (1): office desk, copy machine, filing cabinet, conference table, water cooler, cubicle wall, mail sorter, server rack.
- Zone 3 (2): lab tank, lab bench, specimen fridge, centrifuge, server rack (lab), robot charging bay, chemical shelf, decon shower, lab desk, warning sign.
- Zone 4 (2): hotel bed, mall clothes rack, balcony rail, escalator, fountain, shop counter, coffin, luggage cart, mannequin, vending machine.
- Zone 5 (1): lobby desk, revolving doors, lobby sofa, Security HQ monitor wall, planter, elevator bank sign.

**Code effects** (palette colours named): muzzle flash (4–6 px, yellow/orange), shell casings (2×1 px, yellow), bullet hits (3 px, green), explosion (32–64 px, orange/yellow/shadow), blood (2–4 px, blood red), acid puddle (24×4 px, zombie green), dust (2 px, office grey), static (full screen, navy/grey), smoke cloud (Whisper, 48 px, office grey, 3 s), mist form (Vesper's sprite dissolving into violet particles), UNIT-9 shield (36 px ring, glass cyan), flamethrower stream (64 px of orange/yellow particles), rocket (6×3 px) and trail (grey puffs), arm-laser and arc-zap beams (1–2 px, glass cyan, with 3-step branch jags for the arc), homing bats (6 px, 2 flap frames, shadow/blood red), nails (3×1 px, metal ramp), grenades and cluster bomblets (4 px / 2 px, in arcs), UV cone (40 px, violet), scan ring (expanding 1-px ring, glass cyan, lighting rooms it crosses), Overload white flash (full screen, 3 frames).

Animation count: 15 frames for each hero (13 for UNIT-9) = 118, plus 6 per zombie kind = 36: **154 frames**.

## Tech plan

```
game/
  index.html  manifest.webmanifest  sw.js  icons...
  vendor/ gh-feedback.js  report.js
  data/rooms/     ~40 room templates (JSON: walls, platforms, props, grates, spawn spots, anchors, claimed edges per kind)
  src/
    main.js       boot, loop (60 Hz fixed step, accumulator, clamped gaps), screen manager
    input.js      keyboard + touch + gamepad → actions (fresh-press edges, 0.3 s Up hold, stick angle rule)
    audio.js      music crossfade loops per zone, sfx pool, muffle filter, mute, volumes, the load queue (need/ready)
    soundsets.js  which sounds each screen and each floor can play; the loading order
    rng.js        mulberry32 streams: floor = hash(seed, floor, reroll); spine = hash(seed, zone, reroll); life = hash(seed, lifeNo); setpiece = hash(seed, floor, attempt)
    physics.js    movement and collision, DOM-free (used by the game and by tools/ in Node)
    towergen.js   zone spines, floor filling from templates (passed in), the floor graph check and re-rolls; no fetch, no DOM
    graph.js      floor graph (entry nodes, edges per movement kind; sealed-pocket check), route()
    tower.js      the live tower: floors, rooms, deltas from the seed, drift-ins, set-piece state
    blackbox.js   what each sensor level records; the map model; listens; death marks
    entities/     hero.js  zombies.js  security.js  props.js
    crew.js       hero definitions, roster, rescue, weapons
    workshop.js   unlock catalogue and prices
    screens/      title, load, towerSelect, roof, crewCard, workshop, elevator, play, map, pause, settings, signalLost, fallen, street, credits, howto
    saves.js      gamegen's template, unchanged (3 slots, version 1)
    render.js     tiles, sprites, palette and weapon-mask recolour, risen rule, room darkness mask, particles, camera, scaling
  assets/ ...
tools/
  gen-check.mjs        imports towergen.js: 5,000 seeds × 3 heights (see Proof)
  find-traversals.mjs  searches inputs for each claimed template edge over physics.js in Node
  play-route.js        the body passed to playwright-cli run-code for the whole-tower run
  balance.mjs          supplies earned per floor vs. Workshop prices; crew available vs. floors per height
design/solutions/ room-<id>-<edge>-<std|unit9>.json, recorded traversals
```

- **Determinism:** all gameplay randomness comes from the seeded streams on the fixed step; no `Math.random` in gameplay. Cosmetic particles use their own stream that never touches game state. Siege waves and the Street Doors horde come from the set-piece stream with the attempt number. The same seed and the same inputs give the same game.
- **Only the changes are saved.** A tower is rebuilt from its seed; the save holds the deltas, with stable ids from the seed (room `f-r`, zombie `f-r-k`, door, loot, switch, tank ids). Saves use version 1. Schema:

```
slot = {
  unlocks: { weapons: [heroId], crew: [heroId], sensor: 1-5, overload: 0-3, kit: { heart, medkit, fourth } },
  found: { nick, unit9, vesper }, supplies, towersBeaten: { short, tall, sky }, firstGameDone, firstDeathShown,
  tower: null | {
    seed, height, lifeNo, deepest, landingsPowered: [floor],
    stats: { kills, banked, timeMs },
    crew: [{ id, hero, name, hearts, weapon: 'sig'|'alt', status: 'ready'|'out'|'dead',
             keys: [keyId], heavy: { type, ammo } | null, charges, patchFloor, medkit, deadMans }],
    out: null | { crewId, floor, supplies },
    floors: { "<n>": {
      seen: bitmask, known: bitmask, heard: { doorId: [count, awake] },
      doors: { doorId: 'open'|'kicked' }, dead: [zombieId], woken: [zombieId],
      moved: { zombieId: [roomId, x] }, drift: [{ id, type, roomId, x, dead, seen }],
      loot: [lootId], turretsOff: [id], lockdownsOpen: [id], switches: [id],
      breaches: [roomId], rescued: [spotId], deaths: [{ crewId, roomId, x, killer }],
      risen: [{ id, crewId, hero, roomId, x, keys: [keyId], heavy, dead, seen }],
      items: [{ id, kind: 'key'|'heavy', type, ammo, roomId, x }],
      setPiece: null | 'done', burst: [tankId]
    } }
  }
}
shared key: settings + records (deepest per height, fastest Short tower)
```

  Hearts live only in the crew entry. A key or heavy weapon is always in exactly one place: a crew entry, a risen's `keys`/`heavy`, or a floor's `items`. Riding back up or walking up to the roof keeps everything in the crew entry and doesn't bump `lifeNo`. An unfinished siege (`setPiece` null) restarts on the next entry. A 100-floor save stays well under 100 KB.
- **Lighting:** each room has a darkness overlay: dimmed (layout visible, contents hidden) until its door opens; then it fades out over 300 ms (peels left to right on a kick).
- **Loading (sounds by screen, `src/soundsets.js`):** the loading bar waits only for the art and the menus' two clicks. The title appears with its art at once and holds "Press any key or button" until the title music and the crowd under the logo are decoded (a browser plays nothing before the first press anyway), with a small "…" if that takes over a second; the music starts the moment the prompt shows. Everything else is fetched after the bar, six files at a time and decoded one at a time, in the order it's needed: the title's sounds; the Roof's (the vending machine, the weapon swap, the Workshop's buy, the radio static, the ride and the stairwell run, Kilowatt's fragments); floor 1 for Deuce (what any floor plays: doors, every classic zombie kind, hits, pickups, landings, gear, Signal Lost and Pause; Deuce's weapons, takedown and lines; zone 1's music); her other Roof lines and Tower Fallen's; the getaway's floor sounds, the found weapons and every rescue line (floors 2-5); the other heroes' kits in the order they're likely picked; the bosses and the new zombies' sounds; then the newcomers, the other zones' music and the convoy ending. The Roof's picked survivor's first floor and, on each floor, the next floor down move to the front. A screen opens only when every sound it can play is in, so nothing is played late, skipped or synthesised: the Roof waits for its own sounds and the one line `roofLine()` will pick (worked out on copies of the state) — New Game, Continue and Load keep the title or menu up meanwhile; entering a floor waits for that floor's set for the survivor going in (their own kit and lines, a newcomer's in their own voice; the zone's music, the horde's track, found weapons, a boss, the new zombies on towers of 50 and up, the street's revolving door, the getaway's sounds and the rescue lines only where the floor can have them), the ride or the stairwell run lasting longer, or the screen staying dark between floors; Continue straight onto a floor keeps the title up; Tower Fallen waits on Signal Lost; the convoy scene waits while the Street Doors outro holds; the Workshop, the Gun Rack and the Convoy board wait for theirs; the Sound Check opens at once with its loading pads dimmed (ticking dots, not pressable), lighting up as each file comes in. A small "…" shows after about a second of any wait. `__game.soundsMissed()` lists any sound asked to play before it was loaded (always empty); `__game.soundsReady(set)` and `soundsLoading()` for tests; the debug hooks that open the Roof don't wait. A file that can't be fetched is tried again (the bar's files give up after four tries so the title still comes up; the rest keep trying). The synth stays only for a file that can't be decoded at all.
- **Saving, installing, offline:** web-target.md's service worker and manifest (the worker waits for a Restart; see Settings > App above); saves.md's template for the slots. The worker is registered by `pwa.js` only once the game is on screen and floor 1's sounds are in. A first install fetches every file through the browser's HTTP cache, so what the page already downloaded isn't downloaded again; the Pages workflow stamps each file's content hash into sw.js, and the cache keeps that list (`__files.json`); an update copies every file whose hash is unchanged from the old cache and fetches only new or changed files, fresh from the server (`cache: 'reload'`). Pages' ETag and Last-Modified can't be used for this: both are the deploy time for every file. Any file that can't be fetched fails the install and the new cache is deleted.
- **Controller:** gamepad.md's input, symbols drawn in code, rumble with toggle, pause on unplug.
- **Report a bug:** feedback.md's bundled files, in the pause menu and settings, `visibility: 'on'`; Ctrl+Shift+F (the game uses no Ctrl+Shift keys).
- **Debug hook** `window.__game`:
  - `state()`: screen, tower seed and height, floor, room, hero, hearts, crew, supplies, sensor level, heavy weapon, input type and controller id, lifeNo, set-piece state, `traversal` (the clip running and its result), `towerWon`, `towerFallen`.
  - `saveData()`: the current slot as saved. `frames()` (the frame log), `buttons()` (canvas menus), `audioState()`.
  - `newTower({ seed, height })`, `goto(floor, room)`, `god(on)`, `kill()`, `reveal(floor)`, `give(supplies)`, `spawn(type)`, `step(n)` (all for building and soak tests; none used in proof 3 or 4).
  - `route()`: the path from the hero to the stairs down as a list of per-room traversal clips (input timelines with timings, from design/solutions/); `floorGraph(n)`.
  - `autopilot(on)`: follows `route()` in the page, for quick soak tests only (not proof).
  - `recordTraversal(templateId, edge, kind)` / `replayTraversal(file)`: for the room solutions.
  - `window.__runLog`: one line per floor (floor, life, deaths, time) pushed by play-route.js.

### Proof it can be finished

1. **Every floor, every seed:** towergen.js checks each floor's graph as it builds it (every entry place reaches the stairs down, per movement kind; no room you can't leave; vents two-way; breach marks right; spine lined up). `gen-check.mjs` runs it for 5,000 seeds per height and checks: every secret reachable (keycard before the robot bay, vault key before the vault), Nick placed, one rescue per 4-floor block, every set piece and landing present, the first-tower layout (teaching floors 1–2, Penthouse Party on 3, the block 1–4 rescue on floor 4); it reports the most re-rolls any floor and spine needed, and fails if a spine re-rolled more than 2 times or if towergen used any edge that has no traversal file.
2. **Every claimed edge:** each template edge, for each movement kind that claims it (UNIT-9 wherever the standard route used no vent), has a recorded traversal in design/solutions/ (found by find-traversals.mjs or recorded by hand), replayed in the browser twice with matching end states after every change to templates, physics or controls.
3. **Whole floors:** one fixed seed per zone, both teaching floors, every set piece (the siege waited out and won) and the Street Doors, played floor-to-floor by real key presses from `route()`.
4. **The whole game:** one Short tower from New Game to The Street by real input, in one session, with no `goto` or `god`. play-route.js plays `route()`'s clips as real key presses with a simple combat rule (stop and fire at the nearest awake enemy ahead in the room, kick closed doors, wait out the siege), one `run-code` per floor (playtest-guide.md "Long runs"), logging to `__runLog`, with a time limit and a stop after 3 straight deaths on the same floor (reported as a finding). Deaths along the way are part of it.

## Cut list

In order, drop first (savings from the prices above):
1. Found heavy weapons (flamethrower, rocket launcher) and the armory lab rare room: ~$0.45 and a day of work.
2. Two-floor atriums (ordinary wide rooms; the Mall Atrium set piece becomes a wide concourse): work only.
3. The street-dawn painting (title-art with a dawn tint in code): ~$0.27.
4. The second props sheets for zones 1, 3 and 4 (set-piece props stay on the first sheets): ~$0.30.
5. Alternate-weapon sounds (signature sounds re-pitched in code): ~$1.15.
6. Music for zones 2 to 4 (reuse zone 1 and 5 tracks): ~$2.00.
7. Voice lines other than Nick's (death sounds stay): ~$0.35.
8. Crouch-shoot animations (crouch = shoot frames squashed in code): 16 frames, ~$1.45.
9. Crawl animations (crouch frame sliding in code): 14 frames, ~$1.25.
10. Patch (Kaboom stays the Workshop crew unlock): ~$1.60.

Items 5 to 10 together save about $7.80.

**The getaway change (issue #2) has its own cut order,** taken before anything above: (1) the Sound Check Radio tab's show extras (plain pads stay): about $0.16; (2) Kilowatt's gesture animation (the code bob stays): about $0.30. Never cut from it: the vehicles, her portrait, her voice.

Never cut: the door (listen, quiet open, kick and takedown, with the kick animation), the black box map, relay landings, the three tower heights, alternate weapons, Overload and its upgrades, the robot, the vampire, Nick, controller support, save slots, Report a bug.

## Effort and cost estimate

A forecast, not a promise; only the $50 budget is a limit.

- **Effort:** a tower generator with zone spines, about 40 room templates with anchors and claimed edges, 5 set pieces with next-life rules and a graph check; a DOM-free physics module for the traversal search; 8 heroes with 16 weapons; 7 enemy kinds; 4 security systems; about 17 screens; a persistent map with 5 sensor levels; Workshop progression; 3 save slots; keyboard + touch + controller. About 210 generated images (154 of them animation frames), 8 music pieces, 83 sounds and 25 voice lines.
- **Riskiest work:** (1) keeping the generator fair across 100 floors (the spine, the graph check, hundreds of edge traversals); (2) the door-and-darkness reveal feeling tense and readable on a phone, with quiet and loud both worth choosing; (3) 100-floor pacing (rescues, drift-ins, sprinting, set pieces); (4) eight heroes' 15-frame sets staying on-model through the pixel pipeline, weapon masks included.
- **Order to de-risk art:** the anchor, then every character mock and the cutaways (they're also the shared design's pictures); then Deuce's full set (15 frames) through the pipeline, weapon mask and all, and re-forecast from what it really cost before the other heroes. If Deuce's set costs over $2.00, take cut list items 8 and 9 before starting the others.
- **Cost:**
  - Mockups (all reused in the game; a mock of every character): anchor $0.25 (3 tries), 7 hero and 6 zombie mocks at $0.08 with 1 in 2 retried ~$1.56, risen and lineup in code $0, 5 zone cutaways ~$0.94 (7 calls), Nick portrait $0.16, roof-hub $0.27: **about $3.20** of the $20 allowed; the other ~$16.80 returns to the pool.
  - Animations, 154 frames at ~$0.09: **about $13.90**.
  - Cleanup edits of base sprites, if the mocks need them: about $0.50.
  - Portraits (7 more): about $0.80.
  - Sheets (common props 4, zone props 8, prop states 2, weapons 1, UI 2), radio monitor, app icon: about $2.10.
  - nanogen tiles (5 with retries), skyline, title-art, street-dawn: about $1.80.
  - Music: 6 tracks × 2 min + 2 stings ≈ 12.3 min, with retries: about $4.55.
  - Sound effects: 83 at $0.12 with 1 in 5 retried: about $11.95.
  - Voice: 25 lines with takes: about $0.45.
  - **Total: about $39 of $50**, leaving about $11 for retries, overruns and what the build turns out to need.
- **The getaway change (issue #2), added later:** its own $20 budget, forecast about $6–8 (subtotal about $5.20 before overruns; itemised at the end of "The getaway"). Spending so far and the running total are in ASSETS.md.

## Definition of done

- [ ] Starts with no errors at desktop (1280×720, 1920×1080, 1920×950) and phone (landscape 844×390 and 667×375) sizes; at each, the game fills at least 85% of the screen height, the logical width is between 480 and 600, and the rest is navy letterbox.
- [ ] `gen-check.mjs` passes for 5,000 seeds at every height: every entry place on every floor reaches the stairs down without items, for both movement kinds; every secret reachable; one rescue per 4-floor block; spine lined up; the first-tower layout right; no spine re-rolled more than twice; no edge used without a traversal.
- [ ] Every claimed template edge's recorded traversal replays in the browser twice with matching end states.
- [ ] A full Short tower is played from New Game to The Street by real input with play-route.js, in one session, with no `goto` or `god`, its `__runLog` showing every floor.
- [ ] One floor of every zone, both teaching floors, every set piece, the Street Doors, and relay-landing rides on a Tall and a Skyscraper tower are played.
- [ ] The first game on a new slot goes straight from New Game to Deuce on floor 1's arrival stairs; floors 1 and 2 teach quiet open, the takedown, the drum, sneaking a sleeping hall, listening and the kick; the Penthouse Party is floor 3. After that game, all three heights are open on Tower Select.
- [ ] Listening, the peek, kick, sleepers, the 3 s / 64 px wake rule, the takedown, shoves that never kill, "Zzz", "!" and stuns behave as written in "Doors: quiet or loud"; on floor 1's sleeping hall, quiet beats loud.
- [ ] Each set piece's next-life rule holds after a death there (siege lifted stays lifted, an unfinished siege restarts, burst tanks stay burst, the Street Doors horde is the same 16 each attempt), and after Save and quit.
- [ ] Overload works by keyboard, touch (pause menu) and controller: releasing early cancels, it plays the hero's line, it never fires during the replay of every recorded solution, it records the whole floor, its blast kills stay dead, keys drop at the spot (or the nearest grate in a vent), and it's refused in landings and on the roof. Each Overload upgrade does what it says.
- [ ] Dying works: Signal Lost, the death mark with its killer, the Roof summary line, the map updates, supplies bank once, the body rises in its own look (UNIT-9 leaves a wreck) with keys and weapon and gives them back; a button held at death does nothing until pressed again; death to the next survivor takes about 5 s with skips; the slot's first death shows the map tip once; losing the whole crew shows Tower Fallen.
- [ ] Nick, UNIT-9 and Countess Vesper can each be found and played; Nick's line plays when rescued and on setting out; glass hurts only Nick, snacks and medkits don't heal Vesper, exactly inside what's drawn; Nick doesn't read as a real actor.
- [x] More zombies: zone variants show in every zone; elites appear and behave as listed; the 5 new kinds and 5 bosses appear only in the right towers and zones, can be beaten, drop their loot, and never soft-lock (gen-check, soak).
- [ ] The Arsenal: every one of the 26 found weapons fires, runs dry and drops; swap works on every device; the Gun Rack saves; the Arsenal soak and gen-check's weapon assertions pass.
- [ ] Every Workshop unlock can be bought and does what it says (each alternate weapon fires and shows its colour, sensor levels record what they say); a heavy weapon is drawn in the hero's hand with the gun under it hidden.
- [ ] The game can always go on, even when played wrong ("No soft-locks" in review-roles.md): vents climbed in and out both ways, shaft drops (harmless), breach refused where marked, mist dash only through ordinary doors, lockdown and vault doors open from inside, the siege always lifting by 45 s, trap-room switches reachable, alarms ending, stairs back up to the roof, Save and quit resuming at the arrival stairs.
- [ ] Holding Down by stairs or a grate never takes them; a drifting stick never enters a vent; the Use label always names what it will do.
- [ ] Every control works on keyboard, touch and a controller (PlayStation and Xbox names shown right; unplug pauses).
- [ ] Three save slots: each keeps its own tower and unlocks; Continue, Load, Delete and replace work; an unreadable slot is handled; every delta in the schema survives a reload (woken and moved zombies, drift-ins and what's been seen, risen crew, breach holes, turrets off, lockdowns open, listens, set-piece state, keys and heavy weapons and who holds them, including a survivor back on the roof alive, rescues, tower stats).
- [ ] "Report a bug" works from the pause menu, settings and Ctrl+Shift+F, and never opens by accident.
- [ ] Every screen looks finished at every targeted size, from the first load, with its named background; heroes and zombies read clearly against every zone's rooms on a phone; sprites don't jitter or change size between animations.
- [ ] Music and sound play (after the first tap or key), loops crossfade without a click, and mute works.
- [ ] Progress is saved and restored mid-tower.
- [ ] Installs as an app and works offline.
- [ ] The getaway: gen-check's part and reception-spot assertions pass at every height with both fingerprints unchanged; `parts-check.mjs` and the drop soak pass (every unbanked part collectable after every kind of death); the route bot finishes at least one vehicle on its Short seed; balance.mjs holds with the convoy pay.
- [ ] The getaway in play: parts are taken by walking over them, stowed on entering a landing room, shown on the HUD, map, board and loadout card from the saved knowledge level; Tune in works with Use on every device; the reveal plays at the first fuse, reveal-2 on the next Roof (the board stays shut until opened), and a stow card shows each part going into its vehicle; Kilowatt's line never delays Send, never shows in the CRT, and never replays on Continue; every line and tag fits the ON AIR strip at 667×375.
- [ ] The getaway's ending: the convoy scene plays full, partial and on foot with the right tally and closing line, can't be skipped before the first vehicle rolls, and "People out of the city" and the bests are saved; a tower saved before the change has no parts or Convoy button and still wins on foot with the crew counted.
