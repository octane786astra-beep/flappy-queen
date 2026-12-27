# Flappy Queen

![Flappy Queen](public/share.jpg)

A birthday game in the style of Flappy Bird: her face, a party hat, and some very silly buildings. The music speeds up as she flies higher, and her face changes as the score grows.

**Play:** https://flappy-queen.vercel.app

**Read more:** [wiki](wiki/Home.md) for guides, [DESIGN.md](DESIGN.md) for how it was designed and why.

## Make it yours

1. **Name and jokes:** edit `src/config.ts`.
2. **Faces:** put cut-outs (PNG, background removed) in `photos/face/`. Which face appears at which score is set in `src/config.ts` by file name. `photos/face/faces.json` fine-tunes the size and where the hat sits.
3. **Buildings:** put any number of pictures in `photos/buildings/`. Tall ones work best. Cut-outs look better than plain photos.
4. **Music:** replace `src/assets/track.mp3`. The repeat points are `LOOP_START` and `LOOP_END` in `src/audio.ts`; how far the speed swings is in `src/config.ts`.
5. Run `npm run assets`. It crops, outlines and shrinks everything, removes location data, and works out what counts as a crash.

Use JPG or PNG. iPhone HEIC files need exporting first. Delete a picture and run the command again to go back to the stand-ins.

**On a fresh copy of this repository**, put the face cut-outs back in `photos/face/` before running `npm run assets`. They aren't stored here, and without them her faces are replaced by cartoon stand-ins. Everything else works without them.

## Run it

    npm install
    npm run dev      # play locally
    npm test         # rules, fairness, and links
    npm run build    # what Vercel runs

## Put it on Vercel

    npx vercel login     # opens your browser to sign in
    npx vercel --prod --project flappy-queen    # goes live: anyone with the link can play

Run these in this folder. Pushing to GitHub does not update the live game.

Only the files listed in `.vercelignore` are uploaded, never your original photos. To update the game later, run the second command again. To take it down, delete the project in the Vercel dashboard.

The game asks search engines not to list it, but anyone with the link can open it.
