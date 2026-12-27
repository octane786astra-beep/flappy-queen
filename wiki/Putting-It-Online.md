# Putting it online

The game is on Vercel as the project `flappy-queen`: https://flappy-queen.vercel.app

## Update the live game

**Pushing to GitHub does not update the live game.** Run these in the project folder:

    npm test
    npx vercel login     # only if you are signed out
    npx vercel --prod --project flappy-queen

If Vercel says you are deploying your home directory, answer **no**: the terminal is in the wrong folder.

Only the files listed in `.vercelignore` are uploaded.

## Take it down

Delete the `flappy-queen` project in the Vercel dashboard. Making this repository private or deleting it does not take the game offline.

## Privacy

- The repository is private, but the live game is public. Anyone with the link can see her face.
- Search engines are asked not to list it.
- The original photos are neither in the repository nor on the site.
- The soundtrack is someone else's recording, so a public site could get a takedown request.
