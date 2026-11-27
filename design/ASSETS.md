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
