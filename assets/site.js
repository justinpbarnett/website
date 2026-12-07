(() => {
  const el = (tag, attrs = {}, children = []) => {
    const node = document.createElement(tag);
    for (const [key, val] of Object.entries(attrs)) {
      if (val === undefined || val === null || val === false) continue;
      if (key === "className") {
        node.className = val;
      } else if (key === "text") {
        node.textContent = String(val);
      } else {
        node.setAttribute(key, String(val));
      }
    }
    for (const child of children) {
      if (child === undefined || child === null || child === false) continue;
      node.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
    }
    return node;
  };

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

  const buildDotStrip = (passed, total, emphasize) => {
    const pips = [];
    for (let i = 0; i < total; i += 1) {
      const cls =
        i < passed ? (emphasize ? "dot-pip is-on" : "dot-pip is-on-muted") : "dot-pip is-off";
      pips.push(el("span", { className: cls }));
    }
    return el(
      "span",
      { className: "dot-strip", role: "img", "aria-label": `${passed} of ${total} passed` },
      pips,
    );
  };

  const buildFeaturedRows = (data) =>
    data.runs
      .filter((run) => run.featured)
      .map((run, idx) => {
        const isTop = idx === 0;
        const stackChildren = [
          el("span", { className: "bench-runtime", text: run.runtime }),
          el("span", { className: "bench-quant", text: run.quant }),
        ];
        if (run.badge) {
          stackChildren.push(
            el("span", {
              className: isTop ? "bench-badge is-primary" : "bench-badge",
              text: run.badge,
            }),
          );
        }

        const timeoutWord = run.timeouts === 1 ? "timeout" : "timeouts";
        const subText = `${run.model} \u00b7 ${run.kv_cache} KV \u00b7 ${run.timeouts} ${timeoutWord}`;

        return el("article", { className: "bench-row" }, [
          el("div", { className: "bench-id" }, [
            el("div", { className: "bench-stack" }, stackChildren),
            el("div", { className: "bench-sub", text: subText }),
          ]),
          el("div", { className: "bench-pass" }, [
            el("div", { className: "bench-pass-top" }, [
              el("span", {
                className: isTop ? "bench-num is-best" : "bench-num",
                text: `${run.passed}/${run.total}`,
              }),
              el("span", { className: "sect", text: `${run.pass_rate_pct.toFixed(1)}%` }),
            ]),
            buildDotStrip(run.passed, run.total, isTop),
          ]),
          el("div", { className: "bench-metric" }, [
            el("span", { className: "bench-metric-label", text: "Median wall" }),
            el("span", { className: "bench-metric-val", text: `${run.median_wall_s}s` }),
          ]),
          el("div", { className: "bench-metric" }, [
            el("span", { className: "bench-metric-label", text: "Tokens / task" }),
            el("span", { className: "bench-metric-val", text: `${run.median_tokens_k}K` }),
          ]),
          el("a", {
            href: run.x_url,
            target: "_blank",
            rel: "noopener noreferrer",
            className: "bench-link",
            text: "X run \u2197",
          }),
        ]);
      });

  const buildLedgerCards = (data) =>
    data.runs.map((run, idx) => {
      const isTop = idx === 0;
      const timeoutCls = run.timeouts === 0 ? " is-green" : run.timeouts >= 3 ? " is-red" : "";
      const totalWall = `${run.total_task_wall_s.toLocaleString("en-US")}s sum`;
      const tokLabel = run.tok_s_4slot
        ? `${run.tok_s_4slot} tok/s (4-slot)`
        : run.batch_wall_min
          ? `${run.batch_wall_min}m batch wall`
          : "$0.00 API";

      const titleChildren = [
        el("h3", { text: `${run.runtime} + ${run.quant}` }),
        el("span", { className: "chip", text: run.model }),
        el("span", { className: "chip", text: `${run.kv_cache} KV` }),
      ];
      if (run.badge) {
        titleChildren.push(
          el("span", {
            className: isTop ? "bench-badge is-primary" : "bench-badge",
            text: run.badge,
          }),
        );
      }

      const kv = (label, value, extraCls = "") =>
        el("div", { className: "ledger-kv" }, [
          el("span", { className: "ledger-k", text: label }),
          el("span", { className: `ledger-v${extraCls}`, text: value }),
        ]);

      return el("article", { className: "ledger-card" }, [
        el("div", { className: "ledger-head" }, [
          el("div", { className: "ledger-title-group" }, titleChildren),
          el("span", { className: "bench-date", text: run.date }),
        ]),
        el("div", { className: "bench-pass" }, [
          el("div", { className: "bench-pass-top" }, [
            el("span", {
              className: isTop ? "bench-num is-best" : "bench-num",
              text: `${run.passed}/${run.total} verified (${run.pass_rate_pct.toFixed(1)}%)`,
            }),
            el("span", { className: "sect", text: tokLabel }),
          ]),
          buildDotStrip(run.passed, run.total, isTop),
        ]),
        el("div", { className: "ledger-metrics" }, [
          kv("Median wall", `${run.median_wall_s}s`, isTop ? " is-act" : ""),
          kv("Total wall", totalWall),
          kv("Median tokens", `${run.median_tokens_k}K`),
          kv("Prefix cache", `${run.cache_hit_pct.toFixed(1)}%`),
          kv("Timeouts", String(run.timeouts), timeoutCls),
          kv("API cost", "$0.00"),
        ]),
        el("div", { className: "ledger-foot" }, [
          el("p", { className: "ledger-note", text: run.note }),
          el("a", {
            href: run.x_url,
            target: "_blank",
            rel: "noopener noreferrer",
            className: "bench-link",
            text: `${run.x_label} \u2197`,
          }),
        ]),
      ]);
    });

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
      if (featuredMount) featuredMount.replaceChildren(...buildFeaturedRows(cachedData));
      if (ledgerMount) ledgerMount.replaceChildren(...buildLedgerCards(cachedData));
      window.buildBenchMarkdown = () => buildBenchMarkdown(cachedData);
    } catch {
      // Static pre-rendered HTML remains intact if fetch is unavailable.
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
