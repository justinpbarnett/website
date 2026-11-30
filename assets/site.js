(() => {
  const getText = (el) => el?.textContent.replace(/\s+/g, " ").trim() || "";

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
        // Fall through when the Clipboard API rejects in unfocused or restricted contexts.
      }
    }
    if (!fallbackCopy(text)) {
      throw new Error("Copy command failed");
    }
  };

  const pushTags = (lines, container) => {
    const tags = Array.from(container.querySelectorAll(".chip"))
      .map(getText)
      .filter(Boolean);
    if (tags.length) lines.push(`- Tags: ${tags.join(", ")}`);
  };

  const formatTimelineItem = (lines, item) => {
    const company = getText(item.querySelector("h3"));
    const period = getText(item.querySelector(".timeline-period"));
    const role = getText(item.querySelector(".timeline-role"));
    const location = getText(item.querySelector(".timeline-location"));
    const description = getText(item.querySelector(".timeline-desc"));

    if (company) lines.push(`### ${company}`);
    const meta = [role, location, period].filter(Boolean).join(" | ");
    if (meta) lines.push(meta);
    if (description) lines.push("", description);
    pushTags(lines, item);
    lines.push("");
  };

  const formatProjectCard = (lines, project) => {
    const name = getText(project.querySelector("h3"));
    const description = getText(project.querySelector("p"));
    const link = project.querySelector("a.project-link[href]");

    if (name) lines.push(`### ${name}`);
    if (description) lines.push("", description);
    pushTags(lines, project);
    if (link) lines.push(`- [${getText(link)}](${link.getAttribute("href")})`);
    lines.push("");
  };

  const formatSection = (lines, section) => {
    const heading = getText(section.querySelector("h2"));
    if (heading) lines.push(`## ${heading}`, "");

    section.querySelectorAll(".timeline-item").forEach((item) => {
      formatTimelineItem(lines, item);
    });
    section.querySelectorAll(".project-card").forEach((project) => {
      formatProjectCard(lines, project);
    });
    section.querySelectorAll("[data-md-prose]").forEach((paragraph) => {
      const text = getText(paragraph);
      if (text) lines.push(text, "");
    });
  };

  const buildWorkMarkdown = () => {
    const main = document.querySelector("main");
    if (!main) return "";

    const lines = [];
    const title = getText(main.querySelector(".hero h1"));
    const subtitle = getText(main.querySelector(".hero .subtitle"));
    const resumeHref = main.querySelector("a[download]")?.getAttribute("href");

    if (title) lines.push(`# ${title}`, "");
    if (subtitle) lines.push(subtitle, "");
    if (resumeHref) lines.push(`[Download one-page PDF resume](${resumeHref})`, "");

    main.querySelectorAll("[data-md-section]").forEach((section) => {
      formatSection(lines, section);
    });

    return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
  };

  const workCopyButton = document.getElementById("copy-work-markdown");
  if (!workCopyButton) return;

  const statusEl = document.getElementById("copy-work-status");
  const resetLabel = getText(workCopyButton);
  let timer = null;

  window.buildWorkMarkdown = buildWorkMarkdown;

  workCopyButton.addEventListener("click", async () => {
    window.clearTimeout(timer);
    statusEl?.classList.remove("is-error");
    try {
      await copyText(buildWorkMarkdown());
      if (statusEl) statusEl.textContent = "Copied.";
      workCopyButton.textContent = "Copied";
      workCopyButton.classList.add("copied");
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
      workCopyButton.textContent = resetLabel;
      workCopyButton.classList.remove("copied");
    }, 2000);
  });
})();
