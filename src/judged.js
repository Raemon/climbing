// judged.js — what whoever led a round of world-making thinks of each world, set beside what its own maker says. Pure.
// guess: how good the owner will find it to play, 0 to 10, where 5 is as good as the Fells; why: a line or two, put
// first among the world's notes; move: the world's own move, which the board holds it to (tools/survey/board.js). (The maker's own guess is kept as ownGuess.) Loaded after drafts.js; a world not
// named here keeps what its maker said.
(function (root) {
  'use strict';
  const PA = root.PA;
  const JUDGED = {
    table: { move: 'wallrun', guess: 6, why: 'The one to play first, and from HALF WAY: the first wall-run comes only after the sea cliffs, about two and a half minutes of perfect play and more like five of a first try, and those cliffs still play like the Fells. Then half a kilometre of level limestone where what lies ahead is in view, with twelve to sixteen wall-runs, forced on all three seeds, each over a fall of six or seven metres that does not kill. The fastest way is 268 to 296 s (the Fells: 171 to 211), climbing a third of it. Bodies driven with the game\'s physics got over eight crossings of eight by running on along the shelf and eight of eight by jumping at its end. Nineteen iterations. Not played by a person. Still wrong: near the way the fissures are evenly spaced, square and in rings, and can look laid out; readers not told what the crossing is say "jump" first (from the shelf the jump works; away from the dyke it falls in). An independent reviewer guessed 5: 7 if the crossing reads to you, 4 if you find yourself jumping at fissures.' },
    stair: { move: 'kick', guess: 5, why: 'About sixty low steps in place of fifteen cliffs: the way is run, jump at a lip, pull over, again, with hand-climbing 15 to 31% of the time (the Fells: about 55%). In the game it reads as a real stepped moor. Twelve iterations. Not played by a person. Be warned that part of its measured variety is labelling: a "catch" and a "kick" are the same keys (run at the wall and jump), and readers shown a wall could not tell which it was or whether it was a climb. It is only 1.15 to 1.3 times as long as the Fells, on some seeds nearly half of it is plain running, and nothing in it asks for a wall-run. A round spent on making the walls readable made it worse and was undone. An independent reviewer guessed 4.' },
    cirque: { move: 'jump', guess: 4, why: 'The most striking outline: a horseshoe round a bay, the way all round its rim from the low horn to the high one, the summit in sight over the water from the start. Leaps and catches along the crest; climbing a quarter of the time. Thirteen iterations. But nearly half the fastest way is walking, and a leap costs little to avoid: worth opening for the shape, not yet for the play.' },
    horn: { move: 'kick', guess: 4, why: 'Low steps that steepen to real climbing, with no deadly miss on any seed. To play it is the Stair with a harder top, and by its mix of moves it is nearly the Spine.' },
    dykes: { move: 'wallrun', guess: 4, why: 'Made to answer "I kept thinking I was supposed to jump": a dyke across each fissure, a shelf along it. A jump from the shelf becomes the wall-run and gets over (16 of 16 driven, from two metres early to the edge, twenty degrees either way). But the run is forced on one seed of three, readers not told what it is do not name it first, and by its mix of moves the world is close to the Fells. Thirteen iterations. Its crossing is what the Table uses.' },
    spine: { move: 'jump', guess: 4, why: 'A long ridge climbed end to end through seven kinds of rock. Longer than the Fells on two seeds of three; to play, much like them.' },
    caldera: { move: 'jump', guess: 4, why: 'The one way that goes down as well as up: over the rim, across the sunken floor, up the cone; jumping costs over a minute to avoid. Fifty to seventy-five gaps on the way that tempt a jump, far the most of any world.' },
    wall: { move: 'climb', guess: 3, why: 'The climbing world: a dozen cliffs with holds only in breaks, so the way zigzags from ledge to ledge. Two thirds hand-climbing, about as long as the Fells; the ledges do too little. Its maker says so plainly. Thirteen iterations.' },
    steps: { move: 'jump', guess: 3, why: 'A first draft: three great walls with broad terraces. Eighty or more gaps on the way that tempt a jump.' },
    gorge: { move: 'jump', guess: 3, why: 'A first draft: a tableland with one gorge. Climbing and walking, like the Fells.' },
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
