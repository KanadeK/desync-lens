function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function displayValue(value) {
  if (value === undefined) {
    return "—";
  }
  const serialized = JSON.stringify(value, null, 2);
  if (serialized.length <= 420) {
    return serialized;
  }
  return `${serialized.slice(0, 417)}…`;
}

function shortHash(hash) {
  if (!hash) {
    return "—";
  }
  return `${hash.slice(0, 15)}…${hash.slice(-7)}`;
}

function collectRows(comparison) {
  const rows = [];
  for (const entry of comparison.timeline) {
    for (const scope of ["frame", "input", "state", "events"]) {
      for (const difference of entry[scope].differences) {
        rows.push({
          tick: entry.tick,
          scope,
          ...difference,
        });
      }
    }
  }
  return rows;
}

function renderDifferenceRows(rows) {
  if (rows.length === 0) {
    return `
      <tr class="empty-row">
        <td colspan="6">No differences under the active comparison policy.</td>
      </tr>`;
  }
  return rows
    .map(
      (row) => `
      <tr
        data-diff-row
        data-tick="${row.tick}"
        data-scope="${escapeHtml(row.scope)}"
        data-search="${escapeHtml(`${row.path} ${row.kind} ${row.scope}`.toLowerCase())}"
      >
        <td><a class="tick-link" href="#tick-${row.tick}">${row.tick}</a></td>
        <td><span class="scope scope-${escapeHtml(row.scope)}">${escapeHtml(row.scope)}</span></td>
        <td><code>${escapeHtml(row.path)}</code></td>
        <td><span class="kind kind-${escapeHtml(row.kind)}">${escapeHtml(row.kind)}</span></td>
        <td><pre>${escapeHtml(displayValue(row.expected))}</pre></td>
        <td><pre>${escapeHtml(displayValue(row.actual))}</pre></td>
      </tr>`,
    )
    .join("");
}

function renderTimeline(comparison) {
  if (comparison.timeline.length === 0) {
    return `
      <div class="timeline-empty">
        <div class="signal-orb signal-ok"></div>
        <p>Every captured tick agrees.</p>
      </div>`;
  }

  return comparison.timeline
    .map((entry, index) => {
      const scopes = ["frame", "input", "state", "events"]
        .filter((scope) => entry[scope].count > 0)
        .map(
          (scope) =>
            `<span class="scope scope-${scope}">${scope} ${entry[scope].count}</span>`,
        )
        .join("");
      return `
        <article class="tick-card ${index === 0 ? "first" : ""}" id="tick-${entry.tick}">
          <div class="tick-rail">
            <span class="tick-dot"></span>
            <span class="tick-number">${entry.tick === -1 ? "INIT" : `T${entry.tick}`}</span>
          </div>
          <div class="tick-body">
            <div class="tick-heading">
              <div>
                <strong>${entry.differenceCount} visible difference${entry.differenceCount === 1 ? "" : "s"}</strong>
                ${entry.truncated ? '<span class="truncated">scope truncated</span>' : ""}
              </div>
              <div class="scope-list">${scopes}</div>
            </div>
            <div class="hash-pair">
              <code title="${escapeHtml(entry.baselineHash)}">A ${escapeHtml(shortHash(entry.baselineHash))}</code>
              <span>≠</span>
              <code title="${escapeHtml(entry.candidateHash)}">B ${escapeHtml(shortHash(entry.candidateHash))}</code>
            </div>
          </div>
        </article>`;
    })
    .join("");
}

function renderConfig(config) {
  const ignores =
    config.ignore.length === 0
      ? "none"
      : config.ignore.map((item) => `<code>${escapeHtml(item)}</code>`).join(", ");
  const tolerance = `${config.numericTolerance.absolute} abs / ${config.numericTolerance.relative} rel`;
  return `
    <dl class="policy-grid">
      <div><dt>Ignored paths</dt><dd>${ignores}</dd></div>
      <div><dt>Default tolerance</dt><dd><code>${escapeHtml(tolerance)}</code></dd></div>
      <div><dt>Path tolerances</dt><dd>${config.tolerances.length}</dd></div>
      <div><dt>Diff cap</dt><dd>${config.maxDiffsPerScope} / scope</dd></div>
    </dl>`;
}

export function generateHtmlReport(
  comparison,
  {
    title = "Desync Lens · Replay Forensics",
    sourceLabel = "Generated locally from replay evidence",
  } = {},
) {
  const rows = collectRows(comparison);
  const statusClass = comparison.match ? "match" : "desync";
  const statusWord = comparison.match ? "SYNC" : "DESYNC";
  const firstTick =
    comparison.summary.firstDivergenceTick === null
      ? "—"
      : comparison.summary.firstDivergenceTick === -1
        ? "INIT"
        : comparison.summary.firstDivergenceTick;

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="dark">
  <title>${escapeHtml(title)}</title>
  <style>
    :root {
      --ink: #e8eef7;
      --muted: #8491a5;
      --panel: rgba(19, 26, 38, 0.82);
      --panel-strong: #151e2d;
      --line: rgba(143, 168, 202, 0.16);
      --cyan: #4de3ff;
      --lime: #9bf57d;
      --amber: #ffcc66;
      --red: #ff627c;
      --purple: #ba8cff;
      --blue: #6ea8ff;
    }
    * { box-sizing: border-box; }
    html { scroll-behavior: smooth; }
    body {
      margin: 0;
      min-height: 100vh;
      color: var(--ink);
      background:
        radial-gradient(circle at 12% -8%, rgba(66, 214, 255, 0.16), transparent 31rem),
        radial-gradient(circle at 92% 13%, rgba(186, 140, 255, 0.12), transparent 27rem),
        #080d15;
      font: 15px/1.55 Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }
    body::before {
      position: fixed;
      inset: 0;
      pointer-events: none;
      content: "";
      opacity: 0.22;
      background-image:
        linear-gradient(rgba(255,255,255,.025) 1px, transparent 1px),
        linear-gradient(90deg, rgba(255,255,255,.025) 1px, transparent 1px);
      background-size: 36px 36px;
      mask-image: linear-gradient(to bottom, #000, transparent 80%);
    }
    a { color: inherit; }
    code, pre {
      font-family: "SFMono-Regular", Consolas, "Liberation Mono", monospace;
    }
    .shell {
      position: relative;
      width: min(1180px, calc(100% - 32px));
      margin: 0 auto;
      padding: 34px 0 72px;
    }
    .topbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 20px;
      margin-bottom: 28px;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 12px;
      font-weight: 750;
      letter-spacing: .01em;
    }
    .lens-mark {
      position: relative;
      width: 34px;
      height: 34px;
      border: 2px solid var(--cyan);
      border-radius: 50%;
      box-shadow: 0 0 22px rgba(77, 227, 255, .32), inset 0 0 12px rgba(77, 227, 255, .15);
    }
    .lens-mark::after {
      position: absolute;
      right: -8px;
      bottom: -5px;
      width: 13px;
      height: 3px;
      content: "";
      border-radius: 2px;
      background: var(--cyan);
      transform: rotate(45deg);
    }
    .provenance {
      color: var(--muted);
      font-size: 13px;
    }
    .hero {
      overflow: hidden;
      position: relative;
      padding: clamp(25px, 5vw, 54px);
      border: 1px solid var(--line);
      border-radius: 24px;
      background: linear-gradient(145deg, rgba(24, 35, 51, .96), rgba(13, 20, 31, .9));
      box-shadow: 0 30px 90px rgba(0,0,0,.28);
    }
    .hero::after {
      position: absolute;
      top: -180px;
      right: -130px;
      width: 420px;
      height: 420px;
      content: "";
      border: 1px solid rgba(77, 227, 255, .16);
      border-radius: 50%;
      box-shadow:
        0 0 0 48px rgba(77, 227, 255, .025),
        0 0 0 96px rgba(77, 227, 255, .018);
    }
    .eyebrow {
      margin: 0 0 13px;
      color: var(--cyan);
      font: 700 12px/1.2 "SFMono-Regular", Consolas, monospace;
      letter-spacing: .18em;
      text-transform: uppercase;
    }
    h1 {
      max-width: 790px;
      margin: 0;
      font-size: clamp(34px, 6vw, 67px);
      font-weight: 760;
      line-height: .98;
      letter-spacing: -.045em;
    }
    .hero-copy {
      max-width: 720px;
      margin: 22px 0 0;
      color: #b8c3d2;
      font-size: clamp(16px, 2.1vw, 20px);
    }
    .status-stamp {
      display: inline-flex;
      align-items: center;
      gap: 9px;
      margin-top: 30px;
      padding: 9px 13px;
      border: 1px solid;
      border-radius: 999px;
      font: 800 12px/1 "SFMono-Regular", Consolas, monospace;
      letter-spacing: .12em;
    }
    .status-stamp.desync {
      color: #ff8da0;
      border-color: rgba(255, 98, 124, .35);
      background: rgba(255, 98, 124, .09);
    }
    .status-stamp.match {
      color: var(--lime);
      border-color: rgba(155, 245, 125, .35);
      background: rgba(155, 245, 125, .08);
    }
    .pulse {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: currentColor;
      box-shadow: 0 0 12px currentColor;
    }
    .metrics {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 12px;
      margin: 14px 0 42px;
    }
    .metric, .panel {
      border: 1px solid var(--line);
      background: var(--panel);
      backdrop-filter: blur(12px);
    }
    .metric {
      padding: 18px 20px;
      border-radius: 15px;
    }
    .metric-label {
      display: block;
      margin-bottom: 7px;
      color: var(--muted);
      font-size: 12px;
      letter-spacing: .08em;
      text-transform: uppercase;
    }
    .metric-value {
      font: 750 25px/1.2 "SFMono-Regular", Consolas, monospace;
    }
    .section-heading {
      display: flex;
      align-items: end;
      justify-content: space-between;
      gap: 24px;
      margin: 42px 0 15px;
    }
    .section-heading h2 {
      margin: 0;
      font-size: 23px;
      letter-spacing: -.025em;
    }
    .section-heading p {
      max-width: 650px;
      margin: 0;
      color: var(--muted);
    }
    .panel {
      border-radius: 17px;
    }
    .diagnosis {
      display: grid;
      grid-template-columns: 160px 1fr;
      gap: 22px;
      padding: 24px;
    }
    .diagnosis-category {
      color: var(--amber);
      font: 700 13px/1.3 "SFMono-Regular", Consolas, monospace;
      letter-spacing: .08em;
      text-transform: uppercase;
    }
    .diagnosis p { margin: 0; color: #c7d0dd; }
    .compare-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 1px;
      overflow: hidden;
    }
    .replay-card {
      min-width: 0;
      padding: 23px;
      background: rgba(13, 20, 31, .68);
    }
    .replay-label {
      color: var(--cyan);
      font: 750 12px/1.2 "SFMono-Regular", Consolas, monospace;
      letter-spacing: .15em;
    }
    .replay-card h3 {
      overflow: hidden;
      margin: 8px 0 18px;
      font-size: 21px;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .replay-meta {
      display: grid;
      grid-template-columns: 90px minmax(0, 1fr);
      gap: 8px 12px;
      margin: 0;
    }
    .replay-meta dt { color: var(--muted); }
    .replay-meta dd {
      overflow: hidden;
      margin: 0;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .timeline {
      display: grid;
      gap: 10px;
    }
    .tick-card {
      display: grid;
      grid-template-columns: 105px 1fr;
      min-width: 0;
      border: 1px solid var(--line);
      border-radius: 14px;
      background: rgba(16, 24, 36, .72);
      scroll-margin-top: 18px;
    }
    .tick-card.first {
      border-color: rgba(255, 98, 124, .4);
      box-shadow: inset 3px 0 var(--red);
    }
    .tick-rail {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 18px;
      border-right: 1px solid var(--line);
    }
    .tick-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--red);
      box-shadow: 0 0 11px rgba(255, 98, 124, .75);
    }
    .tick-number {
      color: #dce6f4;
      font: 750 13px/1 "SFMono-Regular", Consolas, monospace;
    }
    .tick-body { min-width: 0; padding: 16px 18px; }
    .tick-heading {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
    }
    .truncated { margin-left: 8px; color: var(--amber); font-size: 12px; }
    .scope-list {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 6px;
    }
    .scope, .kind {
      display: inline-block;
      padding: 3px 7px;
      border-radius: 5px;
      font: 700 11px/1.2 "SFMono-Regular", Consolas, monospace;
      text-transform: uppercase;
    }
    .scope-frame { color: var(--red); background: rgba(255, 98, 124, .12); }
    .scope-input { color: var(--amber); background: rgba(255, 204, 102, .11); }
    .scope-state { color: var(--cyan); background: rgba(77, 227, 255, .1); }
    .scope-events { color: var(--purple); background: rgba(186, 140, 255, .12); }
    .hash-pair {
      display: flex;
      align-items: center;
      gap: 9px;
      margin-top: 10px;
      color: var(--muted);
      font-size: 12px;
    }
    .timeline-empty {
      display: grid;
      place-items: center;
      min-height: 170px;
      color: var(--lime);
    }
    .signal-orb {
      width: 42px;
      height: 42px;
      border: 1px solid;
      border-radius: 50%;
      box-shadow: 0 0 34px currentColor, inset 0 0 22px currentColor;
      opacity: .65;
    }
    .controls {
      display: grid;
      grid-template-columns: 1fr 180px;
      gap: 10px;
      margin-bottom: 10px;
    }
    .controls input, .controls select {
      width: 100%;
      padding: 11px 13px;
      color: var(--ink);
      border: 1px solid var(--line);
      border-radius: 9px;
      outline: none;
      background: #0d1521;
      font: inherit;
    }
    .controls input:focus, .controls select:focus {
      border-color: rgba(77, 227, 255, .55);
      box-shadow: 0 0 0 3px rgba(77, 227, 255, .08);
    }
    .table-wrap {
      overflow: auto;
      max-height: 690px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13px;
    }
    th {
      position: sticky;
      top: 0;
      z-index: 2;
      padding: 12px;
      color: var(--muted);
      background: #101824;
      text-align: left;
      letter-spacing: .06em;
      text-transform: uppercase;
    }
    td {
      max-width: 300px;
      padding: 11px 12px;
      border-top: 1px solid var(--line);
      vertical-align: top;
    }
    td code { color: #cfe7ed; word-break: break-all; }
    td pre {
      overflow: auto;
      max-height: 150px;
      margin: 0;
      color: #aeb9c8;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .tick-link { color: var(--cyan); font-family: monospace; text-decoration: none; }
    .kind-changed, .kind-type { color: var(--amber); background: rgba(255, 204, 102, .1); }
    .kind-added { color: var(--lime); background: rgba(155, 245, 125, .1); }
    .kind-removed { color: var(--red); background: rgba(255, 98, 124, .1); }
    .empty-row td { padding: 48px; color: var(--lime); text-align: center; }
    .policy-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      margin: 0;
    }
    .policy-grid > div { min-width: 0; padding: 19px; }
    .policy-grid > div + div { border-left: 1px solid var(--line); }
    .policy-grid dt { color: var(--muted); font-size: 12px; }
    .policy-grid dd { overflow-wrap: anywhere; margin: 6px 0 0; }
    footer {
      display: flex;
      justify-content: space-between;
      gap: 16px;
      margin-top: 42px;
      color: var(--muted);
      font-size: 12px;
    }
    [hidden] { display: none !important; }
    @media (max-width: 760px) {
      .metrics { grid-template-columns: 1fr 1fr; }
      .compare-grid, .diagnosis { grid-template-columns: 1fr; }
      .replay-card + .replay-card { border-top: 1px solid var(--line); }
      .policy-grid { grid-template-columns: 1fr 1fr; }
      .policy-grid > div + div { border-left: 0; }
      .tick-card { grid-template-columns: 84px 1fr; }
      .tick-heading { align-items: flex-start; flex-direction: column; }
      .scope-list { justify-content: flex-start; }
      .controls { grid-template-columns: 1fr; }
      .provenance { display: none; }
    }
  </style>
</head>
<body>
  <main class="shell">
    <header class="topbar">
      <div class="brand"><span class="lens-mark" aria-hidden="true"></span> Desync Lens</div>
      <div class="provenance">${escapeHtml(sourceLabel)}</div>
    </header>

    <section class="hero">
      <p class="eyebrow">Deterministic replay forensics</p>
      <h1>${comparison.match ? "The simulations agree." : "Found the first crack in the timeline."}</h1>
      <p class="hero-copy">${escapeHtml(comparison.diagnosis.message)}</p>
      <div class="status-stamp ${statusClass}"><span class="pulse"></span>${statusWord}</div>
    </section>

    <section class="metrics" aria-label="Comparison summary">
      <div class="metric">
        <span class="metric-label">First divergence</span>
        <span class="metric-value">${firstTick}</span>
      </div>
      <div class="metric">
        <span class="metric-label">Divergent ticks</span>
        <span class="metric-value">${comparison.summary.divergentTicks}</span>
      </div>
      <div class="metric">
        <span class="metric-label">Visible diffs</span>
        <span class="metric-value">${comparison.summary.differenceCount}${comparison.summary.anyScopeTruncated ? "+" : ""}</span>
      </div>
      <div class="metric">
        <span class="metric-label">Seed</span>
        <span class="metric-value">${escapeHtml(comparison.baseline.seed)}</span>
      </div>
    </section>

    <div class="section-heading">
      <div><p class="eyebrow">Evidence pair</p><h2>Replay identity</h2></div>
    </div>
    <section class="panel compare-grid">
      <article class="replay-card">
        <span class="replay-label">A · BASELINE</span>
        <h3>${escapeHtml(comparison.baseline.name)}</h3>
        <dl class="replay-meta">
          <dt>Adapter</dt><dd>${escapeHtml(comparison.baseline.adapter)}</dd>
          <dt>Frames</dt><dd>${comparison.baseline.frameCount}</dd>
          <dt>Final hash</dt><dd><code title="${escapeHtml(comparison.baseline.finalHash)}">${escapeHtml(shortHash(comparison.baseline.finalHash))}</code></dd>
        </dl>
      </article>
      <article class="replay-card">
        <span class="replay-label">B · CANDIDATE</span>
        <h3>${escapeHtml(comparison.candidate.name)}</h3>
        <dl class="replay-meta">
          <dt>Adapter</dt><dd>${escapeHtml(comparison.candidate.adapter)}</dd>
          <dt>Frames</dt><dd>${comparison.candidate.frameCount}</dd>
          <dt>Final hash</dt><dd><code title="${escapeHtml(comparison.candidate.finalHash)}">${escapeHtml(shortHash(comparison.candidate.finalHash))}</code></dd>
        </dl>
      </article>
    </section>

    <div class="section-heading">
      <div><p class="eyebrow">Triage</p><h2>Likely fault class</h2></div>
    </div>
    <section class="panel diagnosis">
      <div class="diagnosis-category">${escapeHtml(comparison.diagnosis.category)}</div>
      <p>${escapeHtml(comparison.diagnosis.message)}</p>
    </section>

    <div class="section-heading">
      <div><p class="eyebrow">Timeline</p><h2>Divergent ticks</h2></div>
      <p>Hashes prove the captured payloads; path-level diffs explain how they separate.</p>
    </div>
    <section class="timeline">
      ${renderTimeline(comparison)}
    </section>

    <div class="section-heading">
      <div><p class="eyebrow">Path diff</p><h2>Changed values</h2></div>
      <p>Search by JSON pointer, then narrow to inputs, state, events, or frame shape.</p>
    </div>
    <div class="controls">
      <input id="path-filter" type="search" placeholder="Filter paths, kinds, or scopes…" aria-label="Filter differences">
      <select id="scope-filter" aria-label="Filter by scope">
        <option value="all">All scopes</option>
        <option value="input">Input</option>
        <option value="state">State</option>
        <option value="events">Events</option>
        <option value="frame">Frame</option>
      </select>
    </div>
    <section class="panel table-wrap">
      <table>
        <thead>
          <tr><th>Tick</th><th>Scope</th><th>JSON pointer</th><th>Kind</th><th>Baseline</th><th>Candidate</th></tr>
        </thead>
        <tbody id="diff-body">${renderDifferenceRows(rows)}</tbody>
      </table>
    </section>

    <div class="section-heading">
      <div><p class="eyebrow">Policy</p><h2>Comparison settings</h2></div>
    </div>
    <section class="panel">${renderConfig(comparison.config)}</section>

    <footer>
      <span>Desync Lens comparison format v1</span>
      <span>Generated ${escapeHtml(comparison.generatedAt)}</span>
    </footer>
  </main>
  <script>
    (() => {
      const query = document.querySelector("#path-filter");
      const scope = document.querySelector("#scope-filter");
      const rows = [...document.querySelectorAll("[data-diff-row]")];
      const apply = () => {
        const needle = query.value.trim().toLowerCase();
        const selectedScope = scope.value;
        for (const row of rows) {
          const searchMatch = needle === "" || row.dataset.search.includes(needle);
          const scopeMatch = selectedScope === "all" || row.dataset.scope === selectedScope;
          row.hidden = !(searchMatch && scopeMatch);
        }
      };
      query.addEventListener("input", apply);
      scope.addEventListener("change", apply);
    })();
  </script>
</body>
</html>
`;
  return html.replace(/[ \t]+$/gm, "");
}
