# Working rules for agents

## Never start a process and just wait for it

This applies to anything that runs unattended: a build, a bake, a test run, a batch of renders, a browser probe, a subagent, a cloud session.

Before starting it:

1. Guess how long it should take, and say so.
2. Guess the earliest moment you could tell it is going wrong (the first tile grown, the first file written, the first line of output).
3. Set a timer for each.

Then:

- **At the first timer, look.** If what you see surprises you, stop waiting and find out why: read the code, measure where the time goes.
- **At the second timer, if it has not finished, assume it is broken.** Stop it and start over with what you learned. Do not extend the deadline.

A process that takes hours when it should have taken minutes is the failure this rule exists to catch.

## Do not queue on one machine

CPU-bound batches (many seeds, many drafts, many renders) can go to several cloud sessions at once. Each one gets the same two timers.
