# Asteroid Patrol deterministic replay fixture

This headless mini-simulation is intentionally small enough to audit and real
enough to exercise state, events, movement, collision, seeded initialization,
and weapon timing.

The candidate adapter contains one off-by-one defect: when the cooldown reaches
zero on the current tick, it ignores a fire input until the next tick. The
reference adapter decrements first and accepts that input immediately.

With seed `404`, the full input stream first diverges at tick `3`. Desync Lens
then replaces irrelevant ticks with the adapter's neutral input and proves that
the fire pulses at ticks `0` and `3` are a 1-minimal reproducer.

Run the complete example:

```bash
npm run demo
node ./bin/desync-lens.js compare \
  examples/generated/baseline.replay.json \
  examples/generated/candidate.replay.json \
  --html examples/generated/report.html
```
