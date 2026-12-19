// judged.js — what whoever led a round of world-making thinks of each world, set beside what its own maker says. Pure.
// guess: how good the owner will find it to play, 0 to 10, where 5 is as good as the Fells; why: a line or two, put
// first among the world's notes; move: the world's own move, which the board holds it to (tools/survey/board.js). (The maker's own guess is kept as ownGuess.) Loaded after drafts.js; a world not
// named here keeps what its maker said.
(function (root) {
  'use strict';
  const PA = root.PA;
  const JUDGED = {
    table: { move: 'wallrun', guess: 6, why: 'The one to play first. Two acts: five tiers of sea cliff, then half a kilometre of level limestone where what lies ahead is in view. On three seeds the fastest way is 268 to 296 s (the Fells: 171 to 211), climbing a third of it, with twelve to sixteen wall-runs, forced, each over a fall of six or seven metres that does not kill. Bodies driven with the game\'s physics got over eight crossings of eight by running on along the shelf and eight of eight by jumping at its end. Nineteen iterations. Still wrong: near the way the fissures are evenly spaced and square and can look dug; kicks, jumps and catches are each a small share; readers not told what the crossing is still say "jump" first (from the shelf the jump works).' },
    stair: { move: 'kick', guess: 6, why: 'The most different from the Fells to play: about sixty low steps, and by the measured fastest way it is jumps to a lip, kicks off walls and catches, with climbing 15 to 31% of the time (the Fells: about 55%). In the game it reads as a real stepped moor. Twelve iterations. Still wrong: it is only 1.15 to 1.3 times as long as the Fells; on some seeds nearly half the way is plain running; from below, a wall to catch, a wall to kick up and a wall to climb look alike, and a round spent on that made it worse and was undone.' },
    cirque: { move: 'jump', guess: 5, why: 'The most striking outline: a horseshoe round a bay, the way all round its rim from the low horn to the high one, the summit in sight over the water from the start. Leaps and catches along the crest; climbing a quarter of the time. Thirteen iterations. Still wrong: nearly half the fastest way is walking, and a leap costs little to avoid.' },
    horn: { move: 'kick', guess: 5, why: 'Low steps that steepen to real climbing: a quarter of the way is kicks and jumps, and there is no deadly miss on any seed. Plays like the Stair with a harder top.' },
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
