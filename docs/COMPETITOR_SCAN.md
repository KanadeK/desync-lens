# Competitor and gap scan

Research date: 2026-07-28.

The goal was not to invent another game engine, recorder UI, or engine-specific
plugin. The project targets a narrower missing layer: portable evidence and
first-divergence triage after a deterministic simulation already exists.

## Signals

- GitHub's 2026 survey of open-source game tools emphasizes focused,
  pipeline-friendly tools that solve one production pain point and work beside
  an engine.
- Box2D 3.2 added an excellent native replay system for capturing complete
  physics state and API calls. It is deliberately Box2D-specific.
- GameTest captures and injects keyboard, mouse, and gamepad input for C/C++
  games on Win32.
- VisualReplayDebugger is a Windows C#/C visual inspection application focused
  on positions, transforms, logs, and debug shapes; its README describes it as
  work in progress.
- `trecs` combines deterministic serialization and input playback inside a
  Unity ECS.
- Exact GitHub repository searches on 2026-07-28 returned zero repositories for
  “desync debugger” and one small repository for “replay debugger” in a game
  context. Search terms are imperfect, so this is gap evidence, not proof that
  no adjacent project exists.

## Differentiation

| Project | Engine/language boundary | Primary job | Desync Lens difference |
| --- | --- | --- | --- |
| Box2D Replay | Box2D C API | Faithfully reproduce physics state and API calls | Consumes arbitrary JSON simulation evidence and compares versions; not a physics recorder. |
| GameTest | C/C++, Win32 input APIs | Capture and inject device input for automated replay | Adapter-based, cross-platform, state/event path diff, hash chain, and delta-debug minimization. |
| VisualReplayDebugger | Windows C#/C serializers | Visualize recorded transforms, logs, and debug shapes | CLI/CI-first forensic comparison and portable HTML; no desktop viewer dependency. |
| `trecs` | Unity ECS | Serializable deterministic ECS with playback | Does not replace an ECS or engine; wraps an existing headless simulation. |

## Deliberately out of scope

- video or transform recording;
- rollback netcode;
- deterministic physics;
- save-game editing;
- live multiplayer transport;
- an all-purpose game engine;
- implicit global patching of time and randomness.

## Sources

- [GitHub: Beyond the engine — 10 open source projects shaping how games get made](https://github.blog/open-source/gaming/beyond-the-engine-10-open-source-projects-shaping-how-games-actually-get-made/)
- [Box2D: Replay](https://box2d.org/posts/2026/06/replay/)
- [GameTest](https://github.com/luppichristian/GameTest)
- [VisualReplayDebugger](https://github.com/gitdonohue/VisualReplayDebugger)
- [`trecs`](https://github.com/svermeulen/trecs)
