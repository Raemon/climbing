// judged.js — what whoever led a round of world-making thinks of each world, set beside what its own maker says. Pure.
// guess: how good the owner will find it to play, 0 to 10, where 5 is as good as the Fells; why: a line or two, put
// first among the world's notes; move: the world's own move, which the board holds it to (tools/survey/board.js). (The maker's own guess is kept as ownGuess.) Loaded after drafts.js; a world not
// named here keeps what its maker said.
(function (root) {
  'use strict';
  const PA = root.PA;
  const JUDGED = {
    stair: { move: 'kick', guess: 6, why: 'The most different from the Fells to play: by the measured fastest way it is jumps, kicks off walls and catches, with climbing a seventh of the time (the Fells: three fifths). In the game it reads as a real stepped moor. Still wrong: nearly half the time is plain running between steps, and a wall to catch, a wall to kick up and a wall to climb look alike from below.' },
    table: { move: 'wallrun', guess: 6, why: 'Two acts: sea cliffs, then a level tableland where what lies ahead is in view. The only draft in which a wall-run is forced. Still wrong: the sea cliffs are mostly hand-climbing, there are gaps on the way that tempt a jump that cannot be made, and the wall-run has not yet passed a reading by someone not told what it is.' },
    horn: { move: 'kick', guess: 5, why: 'Low steps that steepen to real climbing: a quarter of the way is kicks and jumps. Plays like the Stair with a harder top.' },
    cirque: { move: 'jump', guess: 5, why: 'The most striking outline: a horseshoe, with the way all round its rim to the high horn. Long. To play it is still mostly climbing and running.' },
    dykes: { move: 'wallrun', guess: 4, why: 'Made to answer "I kept thinking I was supposed to jump": a dyke across each fissure with a shelf to run. The run works under the game\'s physics, but readers shown the approach and not told what it is did not choose it, and it can be walked round.' },
    spine: { move: 'jump', guess: 4, why: 'A long ridge climbed end to end. Longer than the Fells; plays much like them.' },
    caldera: { move: 'jump', guess: 4, why: 'The one way that goes down as well as up: over the rim, across the hollow, up the cone. Many gaps that tempt a jump.' },
    wall: { move: 'climb', guess: 3, why: 'The climbing world. Two thirds hand-climbing: the ledges-and-breaks idea has not yet changed how the way goes.' },
    steps: { move: 'jump', guess: 3, why: 'A first draft: three great terraces. Many gaps that tempt a jump.' },
    gorge: { move: 'jump', guess: 3, why: 'A first draft: the way does not yet go by the gorge.' },
  };
  for (const w of PA.Worlds.list) {
    const J = JUDGED[w.id];
    if (!J) continue;
    if (J.move && w.sheet && !w.sheet.move) w.sheet.move = J.move;
    if (w.guess !== undefined) w.ownGuess = w.guess;
    w.guess = J.guess;
    w.notes = [J.why + (w.ownGuess !== undefined && w.ownGuess !== J.guess ? ' (Its maker guessed ' + w.ownGuess + '.)' : '')].concat(w.notes || []);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
