# Make it yours

Most changes are in `src/config.ts`: the name on the start screen, the score for each face, the messages, the crash jokes, the hat and the music speeds. Anyone with the link can read these.

The title is in three places: `src/config.ts`, `index.html` and `public/app.webmanifest`.

## Faces and buildings

1. Put face cut-outs (PNG, background removed) in `photos/face/`. File names must match the `face` names in `src/config.ts`.
2. Put building pictures in `photos/buildings/`. If there are any, they replace **all** the drawn buildings.
3. Run `npm run assets`, then `npm run dev` to look.

`photos/face/faces.json` sets each face's centre, size and hat position. To give a building its own crash joke, add its file name to `crashInto` in `src/config.ts`.

> **Important:** the photos are not in the repository. On a fresh copy, put the face cut-outs back in `photos/face/` before running `npm run assets`. Otherwise it replaces her faces with cartoon stand-ins. Playing, testing and building need no photos, because the finished pictures are included.

## Music

Replace `src/assets/track.mp3`, then set `LOOP_START` and `LOOP_END` (in seconds) in `src/audio.ts` to the part that should repeat. The speeds at the ground and the top of the sky are under `music` in `src/config.ts`, where 1 is the original speed.
