# Benchmark

Recorded on 2026-07-28:

| Field | Value |
| --- | --- |
| Platform | Windows x64, kernel `10.0.26200` |
| CPU | Intel Core i9-14900HX |
| Node | 24.18.0 |
| Workload | two independent 1,000-frame captures plus full structural comparison |
| Capture | 87.32 ms |
| Compare | 54.00 ms |
| Total | 141.32 ms |
| RSS after run | 73.88 MiB |

This is a regression sample, not a universal performance claim. Replay cost
scales with the serialized state and the number of JSON nodes. CI enforces a
deliberately generous five-second budget so ordinary runner variance does not
create flaky builds while catastrophic regressions still fail.

Reproduce:

```bash
npm run benchmark
```
