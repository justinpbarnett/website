(() => {
  const getText = (el) => el?.textContent.replace(/\s+/g, " ").trim() || "";

  const fallbackCopy = (text) => {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    document.body.appendChild(textarea);
    textarea.select();
    const copied = document.execCommand("copy");
    textarea.remove();
    return copied;
  };

  const copyText = async (text) => {
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return;
      } catch {
        // Fall through to execCommand fallback when Clipboard API is unavailable or unfocused.
      }
    }
    if (!fallbackCopy(text)) {
      throw new Error("Copy command failed");
    }
  };

  const bindCopyButton = (button, statusEl, getPayload, resetLabel) => {
    if (!button || !statusEl) return;
    let timer = null;

    button.addEventListener("click", async () => {
      window.clearTimeout(timer);
      statusEl.classList.remove("is-error");
      try {
        await copyText(getPayload());
        statusEl.textContent = "Copied.";
        button.textContent = "Copied";
        button.classList.add("copied");
      } catch {
        statusEl.textContent = "Copy failed.";
        statusEl.classList.add("is-error");
      }
      timer = window.setTimeout(() => {
        statusEl.textContent = "";
        statusEl.classList.remove("is-error");
        button.textContent = resetLabel;
        button.classList.remove("copied");
      }, 2000);
    });
  };

  const buildWorkMarkdown = () => {
    const main = document.querySelector("main");
    if (!main) return "";

    const lines = [];
    const title = getText(main.querySelector(".hero h1"));
    const subtitle = getText(main.querySelector(".hero .subtitle"));

    if (title) lines.push(`# ${title}`, "");
    if (subtitle) lines.push(subtitle, "");
    lines.push("[Download one-page PDF resume](Justin_Barnett_Resume.pdf)", "");

    const pushTags = (container) => {
      const tags = Array.from(container.querySelectorAll(".chip"))
        .map(getText)
        .filter(Boolean);
      if (tags.length) lines.push(`- Tags: ${tags.join(", ")}`);
    };

    main.querySelectorAll("[data-md-section]").forEach((section) => {
      const heading = section.getAttribute("data-md-section");
      if (heading) lines.push(`## ${heading}`, "");

      section.querySelectorAll(".timeline-item").forEach((item) => {
        const company = getText(item.querySelector("h3"));
        const period = getText(item.querySelector(".timeline-period"));
        const role = getText(item.querySelector(".timeline-role"));
        const location = getText(item.querySelector(".timeline-location"));
        const description = getText(item.querySelector(".timeline-desc"));

        if (company) lines.push(`### ${company}`);
        const meta = [role, location, period].filter(Boolean).join(" | ");
        if (meta) lines.push(meta);
        if (description) lines.push("", description);
        pushTags(item);
        lines.push("");
      });

      section.querySelectorAll(".project-card").forEach((project) => {
        const name = getText(project.querySelector("h3"));
        const description = getText(project.querySelector(".project-desc"));
        const link = project.querySelector("a.project-link[href]");

        if (name) lines.push(`### ${name}`);
        if (description) lines.push("", description);
        pushTags(project);
        if (link) lines.push(`- [${getText(link)}](${link.getAttribute("href")})`);
        lines.push("");
      });

      section.querySelectorAll("[data-md-prose]").forEach((paragraph) => {
        const text = getText(paragraph);
        if (text) lines.push(text, "");
      });
    });

    return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
  };

  const workCopyButton = document.getElementById("copy-work-markdown");
  if (workCopyButton) {
    window.buildWorkMarkdown = buildWorkMarkdown;
    bindCopyButton(
      workCopyButton,
      document.getElementById("copy-work-status"),
      buildWorkMarkdown,
      getText(workCopyButton),
    );
  }

  document.querySelectorAll("[data-copy-text]").forEach((button) => {
    const statusId = button.getAttribute("data-copy-status");
    const statusEl = statusId ? document.getElementById(statusId) : null;
    const payload = button.getAttribute("data-copy-text") || "";
    bindCopyButton(button, statusEl, () => payload, getText(button));
  });
})();
