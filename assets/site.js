(() => {
  const escHtml = (value) =>
    String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");

  const fallbackCopy = (text) => {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    document.body.appendChild(textarea);
    try {
      textarea.select();
      return document.execCommand("copy");
    } finally {
      textarea.remove();
    }
  };

  const copyText = async (text) => {
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return;
      } catch {
        // Fall through when Clipboard API is blocked.
      }
    }
    if (!fallbackCopy(text)) {
      throw new Error("Copy command failed");
    }
  };

  const renderDotStrip = (passed, total, emphasize) => {
    const pips = [];
    for (let i = 0; i < total; i += 1) {
      const cls = i < passed ? (emphasize ? "dot-pip is-on" : "dot-pip is-on-muted") : "dot-pip is-off";
      pips.push(`<span class="${cls}"></span>`);
    }
    return `<span class="dot-strip" role="img" aria-label="${passed} of ${total} passed">${pips.join("")}</span>`;
  };

  const renderFeaturedRows = (data) =>
    data.runs
      .filter((run) => run.featured)
      .map((run, idx) => {
        const isTop = idx === 0;
        const badge = run.badge
          ? `<span class="bench-badge${isTop ? " is-primary" : ""}">${escHtml(run.badge)}</span>`
          : "";
        return `<article class="bench-row">
          <div class="bench-id">
            <div class="bench-stack">
              <span class="bench-runtime">${escHtml(run.runtime)}</span>
              <span class="bench-quant">${escHtml(run.quant)}</span>
              ${badge}
            </div>
            <div class="bench-sub">${escHtml(run.model)} &middot; ${escHtml(run.kv_cache)} KV &middot; ${run.timeouts} timeout${run.timeouts === 1 ? "" : "s"}</div>
          </div>
          <div class="bench-pass">
            <div class="bench-pass-top">
              <span class="bench-num${isTop ? " is-best" : ""}">${run.passed}/${run.total}</span>
              <span class="sect">${run.pass_rate_pct.toFixed(1)}%</span>
            </div>
            ${renderDotStrip(run.passed, run.total, isTop)}
          </div>
          <div class="bench-metric">
            <span class="bench-metric-label">Median wall</span>
            <span class="bench-metric-val">${run.median_wall_s}s</span>
          </div>
          <div class="bench-metric">
            <span class="bench-metric-label">Tokens / task</span>
            <span class="bench-metric-val">${run.median_tokens_k}K</span>
          </div>
          <a href="${escHtml(run.x_url)}" target="_blank" rel="noopener noreferrer" class="bench-link">X run &nearr;</a>
        </article>`;
      })
      .join("");

  const renderLedgerCards = (data) =>
    data.runs
      .map((run, idx) => {
        const isTop = idx === 0;
        const badge = run.badge
          ? `<span class="bench-badge${isTop ? " is-primary" : ""}">${escHtml(run.badge)}</span>`
          : "";
        const timeoutCls = run.timeouts === 0 ? " is-green" : run.timeouts >= 3 ? " is-red" : "";
        const totalWall = `${run.total_task_wall_s.toLocaleString("en-US")}s sum`;
        const tokLabel = run.tok_s_4slot
          ? `${run.tok_s_4slot} tok/s (4-slot)`
          : run.batch_wall_min
            ? `${run.batch_wall_min}m batch wall`
            : "$0.00 API";
        return `<article class="ledger-card">
          <div class="ledger-head">
            <div class="ledger-title-group">
              <h3>${escHtml(run.runtime)} + ${escHtml(run.quant)}</h3>
              <span class="chip">${escHtml(run.model)}</span>
              <span class="chip">${escHtml(run.kv_cache)} KV</span>
              ${badge}
            </div>
            <span class="bench-date">${escHtml(run.date)}</span>
          </div>
          <div class="bench-pass">
            <div class="bench-pass-top">
              <span class="bench-num${isTop ? " is-best" : ""}">${run.passed}/${run.total} verified (${run.pass_rate_pct.toFixed(1)}%)</span>
              <span class="sect">${escHtml(tokLabel)}</span>
            </div>
            ${renderDotStrip(run.passed, run.total, isTop)}
          </div>
          <div class="ledger-metrics">
            <div class="ledger-kv">
              <span class="ledger-k">Median wall</span>
              <span class="ledger-v${isTop ? " is-amber" : ""}">${run.median_wall_s}s</span>
            </div>
            <div class="ledger-kv">
              <span class="ledger-k">Total wall</span>
              <span class="ledger-v">${escHtml(totalWall)}</span>
            </div>
            <div class="ledger-kv">
              <span class="ledger-k">Median tokens</span>
              <span class="ledger-v">${run.median_tokens_k}K</span>
            </div>
            <div class="ledger-kv">
              <span class="ledger-k">Prefix cache</span>
              <span class="ledger-v">${run.cache_hit_pct.toFixed(1)}%</span>
            </div>
            <div class="ledger-kv">
              <span class="ledger-k">Timeouts</span>
              <span class="ledger-v${timeoutCls}">${run.timeouts}</span>
            </div>
            <div class="ledger-kv">
              <span class="ledger-k">API cost</span>
              <span class="ledger-v">$0.00</span>
            </div>
          </div>
          <div class="ledger-foot">
            <p class="ledger-note">${escHtml(run.note)}</p>
            <a href="${escHtml(run.x_url)}" target="_blank" rel="noopener noreferrer" class="bench-link">${escHtml(run.x_label)} &nearr;</a>
          </div>
        </article>`;
      })
      .join("");

  const buildBenchMarkdown = (data) => {
    const lines = [
      `# RTX 3090 Local Harness Benchmarks (${data.suite})`,
      "",
      `Hardware: ${data.hardware} | Workers: ${data.protocol.workers} | Cap: ${data.protocol.timeout_cap_s}s | API Cost: $0.00`,
      "",
      "| Stack | Model | Pass | Median Wall | Total Wall | Median Tokens | Prefix Cache | Timeouts | Source |",
      "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |",
    ];
    for (const run of data.runs) {
      lines.push(
        `| ${run.runtime} + ${run.quant} | ${run.model} | ${run.passed}/${run.total} (${run.pass_rate_pct.toFixed(1)}%) | ${run.median_wall_s}s | ${run.total_task_wall_s}s | ${run.median_tokens_k}K | ${run.cache_hit_pct.toFixed(1)}% | ${run.timeouts} | [X post](${run.x_url}) |`,
      );
    }
    return lines.join("\n") + "\n";
  };

  let cachedData = null;

  const hydrate = async () => {
    const featuredMount = document.querySelector('[data-bench-mount="featured"]');
    const ledgerMount = document.querySelector('[data-bench-mount="ledger"]');
    if (!featuredMount && !ledgerMount) return;

    try {
      const response = await fetch("data/benchmarks.json", { cache: "no-store" });
      if (!response.ok) return;
      cachedData = await response.json();
      if (featuredMount) featuredMount.innerHTML = renderFeaturedRows(cachedData);
      if (ledgerMount) ledgerMount.innerHTML = renderLedgerCards(cachedData);
      window.buildBenchMarkdown = () => buildBenchMarkdown(cachedData);
    } catch {
      // Static pre-rendered HTML remains intact if fetch is unavailable (e.g. file://).
    }
  };

  const copyBtn = document.getElementById("copy-bench-markdown");
  if (copyBtn) {
    const statusEl = document.getElementById("copy-bench-status");
    const resetLabel = copyBtn.textContent.trim();
    let timer = null;

    copyBtn.addEventListener("click", async () => {
      window.clearTimeout(timer);
      statusEl?.classList.remove("is-error");
      try {
        if (!cachedData) {
          const res = await fetch("data/benchmarks.json");
          if (res.ok) cachedData = await res.json();
        }
        if (!cachedData) throw new Error("Benchmark data unavailable");
        await copyText(buildBenchMarkdown(cachedData));
        if (statusEl) statusEl.textContent = "Copied.";
        copyBtn.textContent = "Copied";
        copyBtn.classList.add("copied");
      } catch {
        if (statusEl) {
          statusEl.textContent = "Copy failed.";
          statusEl.classList.add("is-error");
        }
      }
      timer = window.setTimeout(() => {
        if (statusEl) {
          statusEl.textContent = "";
          statusEl.classList.remove("is-error");
        }
        copyBtn.textContent = resetLabel;
        copyBtn.classList.remove("copied");
      }, 2000);
    });
  }

  hydrate();
})();
