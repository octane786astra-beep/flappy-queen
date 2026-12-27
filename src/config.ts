// Everything you might want to personalise lives here.
export const config = {
  /** The big title, one word per line. Also change it in index.html and public/app.webmanifest. */
  title: ['Flappy', 'Queen'],
  /** Shown on the start screen. Anyone with the link can read it. */
  friendName: 'The Birthday Star',
  /** Her face changes when the score reaches each number. `face` is a file name from photos/face. */
  stages: [
    { at: 0, face: 'grin', say: '' },
    { at: 3, face: 'homework', say: 'Homework mode' },
    { at: 7, face: 'gasp', say: 'Wait, is that a cat?' },
    { at: 12, face: 'cola', say: 'Cola break' },
    { at: 18, face: 'pout', say: 'Main character energy' },
    { at: 25, face: 'glam', say: 'Final form. Happy birthday!' },
  ],
  /** Party hat on or off. */
  hat: true,
  /** The look when she hits something. */
  crashFace: 'stare',
  /** What the score card says about each building, by picture file name. */
  crashInto: {
    bottle: 'Too much fizz.', cactus: 'The cactus wanted a hug.', cake: 'Cake got in the way.', cat: 'The cat did that on purpose.',
    duck: 'Defeated by a rubber duck.', loo: 'Occupied!', notebooks: 'Homework strikes again.', pizza: 'Stopped for pizza.',
    shoes: 'Tripped over a shoe.', teacups: 'Tea break.', toaster: 'Toast. Literally.',
  } as Record<string, string>,
  hitGround: 'Forgot to flap.',
  /** Used for buildings without a line of their own. One is picked at random. */
  crashLines: ['Hit a building. Classic.', 'That building came out of nowhere.', 'The hat survived.', 'Planning permission denied.', 'She is not impressed.'],
  /** Music speed at the ground and at the top of the sky. 1 is the original speed. */
  music: { low: 0.68, high: 1.5 },
}
