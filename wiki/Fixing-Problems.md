# Fixing problems

| What you see | What to check |
|---|---|
| No sound | Check the speaker button and the phone's volume. On iPhone, also check the silent switch. |
| Her face turned into a cartoon | `npm run assets` was run without her photos. Undo with `git checkout -- src/assets public`, or put the cut-outs back and run it again. |
| The live game didn't change | Pushing doesn't update it. See [Putting it online](Putting-It-Online.md). |
| WhatsApp shows an old picture or title | WhatsApp may keep an older preview of a link for a while. |
| A photo won't load in `npm run assets` | Use JPG or PNG. Export iPhone HEIC photos first. |
| Install or build fails | Use Node 24, then run `npm ci` and `npm run build`. |

The game has been tested in a simulated Android Chrome, not on every real phone. If something is wrong on one, note the phone model and browser.
