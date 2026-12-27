# Flappy Queen: system design

## The idea

Your friend's cut-out head, wearing a party hat and paper wings, flies between ridiculous buildings.

- **Look:** a cut-paper collage. Photos of a face and real buildings never match a cartoon world, but they look deliberate as die-cut stickers on printed paper. Every image gets the same white border and shadow.
- **Hook:** the soundtrack follows her height. Low is slow and deep, high is fast and bright, and a crash winds it down like a stopped record. The skyline, hills and sun bounce with the bass.
- **Progress:** her face changes at 3, 7, 12, 18 and 25 points. The score card shows which faces are still locked.
- **Challenge links:** sharing a score sends `?beat=12&seed=…`. The other person gets the *same* course and a score to beat, with no server involved.

## Architecture

```
photos/  ──►  scripts/build-assets.mjs  ──►  src/assets/generated + manifest.json
(originals,    trim, resize, outline,          (small WebP files, committed)
 never         strip EXIF, trace hit shape                │
 deployed)                                                ▼
              input ──► sim.ts ──► render.ts ──► canvas
                        pure rules  drawing only
                        120 steps/s any refresh rate
                           │
                           └─events─► audio.ts, main.ts (score, cards, sharing)

npm run build ──► dist/ (static files) ──► Vercel CDN
```

| Decision | Chosen | Rejected, and why |
|---|---|---|
| Rendering | Canvas 2D | Phaser or Pixi: a large download for about 20 sprites. DOM/React: layout work every frame. |
| Hosting | Static files only | Functions or a database: cold starts, cost and abuse, for no gain here. |
| Game rules | Pure module with a seeded random generator | Rules mixed into drawing code cannot be tested or replayed. |
| Image processing | On your computer, results committed | At deploy time: a bad photo could break the deploy. |
| Music | One MP3, decoded in memory, speed set every frame | An `<audio>` element: its speed changes are uneven and it leaves a gap when looping. |
| Sound effects | Synthesised, mostly without a pitch | Notes: they would clash as the music's key moves with her height. |
| Leaderboard | Challenge links | Public leaderboard: needs a server and is trivially cheated. |

## Trying to break it

| Attack | What would go wrong | Defence |
|---|---|---|
| 120/144 Hz screen, or 30 fps in low-power mode | Game runs at double or half speed | Fixed 1/120 s simulation step; drawing interpolates between steps |
| Tab hidden, then reopened | One huge step teleports the player through a building | Auto-pause, and elapsed time is capped |
| Random gaps | An impossible jump ends the run unfairly | Height change between gaps is limited; bots play thousands of gates in the tests |
| Building photo with a thin spire | You die touching empty sky | Collision follows the photo's actual outline, not its rectangle |
| Short, wide or huge photo | Building floats, stretches or gets cut off | Fixed width; short ones stand on generated floors; tall ones are cropped |
| Photo without a transparent background | Ugly box | Rendered as a bordered snapshot, and the script warns you |
| Phone photo contains GPS location | Friend's home address leaks | Metadata is stripped; originals are never deployed |
| Other people in the photos | Strangers end up in the game | Only her cut-out head is exported; originals are never deployed |
| Friend's face in search results | Privacy | `noindex` header and tag. Anyone with the link can still open it. |
| iPhone audio blocked or "interrupted" | Silence, or a crash | Unlocked by a gesture, resumed on return; the game never waits for audio |
| Mashing at the moment of death | Restarts before you see the score | Input stays locked until shortly after landing |
| Track missing or slow to download | Game hangs on load | It loads after the game is ready, and the game plays without it |
| Tab hidden on Android | Music keeps playing in a pocket | Audio is suspended while hidden |
| Music loop point | A click or bump on every repeat | The seam is blended into the file itself |
| Double-tap zoom, long-press menu, held space bar | Browser hijacks the controls | `touch-action: none`, menu suppressed, key repeat ignored |
| Private browsing blocks storage | Crash on load | Storage is wrapped; best score lasts for the session |
| Tampered challenge link | Script injection, `NaN` scores | Strict integer parsing, written as text only |
| Tiny, ultra-wide or rotated screen | Unfair or broken layout | Rules ignore screen size; only the camera changes |
| Slow phone | Stutter | Sprites pre-rendered; resolution drops automatically if that helps |
| Vercel serves an old version | Half-updated game | Hashed files cached forever, HTML always revalidated |
| Link preview in WhatsApp | No picture | Absolute image address taken from Vercel's build settings |

## Known limits

- Challenge scores can be faked by editing the link. Fine for a birthday, not for prizes.
- An iPhone's silent switch may mute the game.
- The soundtrack is someone's recording. That is fine to play among friends, but a public site could get a takedown request.
- Vercel's free Hobby plan is for personal, non-commercial use, which this is.
