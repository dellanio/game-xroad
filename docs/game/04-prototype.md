# Prototype: skipped

No throwaway prototype was made. The brief asked for the finished game at once, so the driving model was built straight in
`src/game/hero.js` against numbers in `tests/driving.test.mjs`.

**The question of the design page is still open:** is it fun to cross from the avenue to the surf at 80 mph, hitting everything on the way?
**Answer: unknown.** Tests show that it can be done and that no prop stops the car dead. They do not show that it is fun.
**What skipping costs:** if the answer is no, the driving numbers change after the town was built around them (ramp spacing, lane width, prop density).

## Numbers that hold, from the tests
- 0 to 60 mph in about 3 s, about 95 mph flat out, about 110 mph with boost, under 90 m to stop from top speed.
- A row of beach furniture at 70 mph costs less than a third of the speed.
- A flatbed ramp taken at 70 mph gives more than 1 s of air, more than 5 m high.

Status: draft
