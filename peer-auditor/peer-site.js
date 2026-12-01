import { auditHtmlCompliance, SAMPLE_NONCONFORMANT_HTML } from "./compliance-engine.js";

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeStatus(status) {
  const s = String(status || "").toLowerCase();
  return s === "pass" || s === "warn" || s === "fail" ? s : "fail";
}

function safeNum(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function renderReportHtml(report) {
  const catCards = Object.entries(report.categories || {})
    .map(([name, c]) => `<div class="cat-pill"><strong>${escapeHtml(name)}</strong>${safeNum(c?.earned)}/${safeNum(c?.total)} pts (${safeNum(c?.percent)}%)</div>`)
    .join("");
  const items = (report.findings || [])
    .map((f) => {
      const st = safeStatus(f.status);
      return `
      <li class="finding-item ${st}">
        <strong>[${st.toUpperCase()}] ${escapeHtml(f.category)} · ${escapeHtml(f.title)}</strong> (${safeNum(f.earned)}/${safeNum(f.weight)})
        <div>${escapeHtml(f.message)}</div>
        ${f.fix ? `<div class="finding-fix">Fix: ${escapeHtml(f.fix)}</div>` : ""}
      </li>
    `;
    })
    .join("");

  return `
    <div class="score-banner">
      <div>
        <strong>${escapeHtml(report.targetLabel)}</strong>
        <div class="muted">${safeNum(report.passedCount)}/${safeNum(report.totalChecks)} checks passed · Audited locally at ${escapeHtml(new Date(report.auditedAt).toLocaleTimeString())}</div>
      </div>
      <div class="score-value">${safeNum(report.score)}/100 (${escapeHtml(report.grade)})</div>
    </div>
    <div class="cat-grid">${catCards}</div>
    <ul class="finding-list">${items}</ul>
  `;
}

function renderReport(report) {
  const host = document.querySelector("#peer-report");
  if (!host) return;
  host.innerHTML = renderReportHtml(report);
}

async function initPeerPage() {
  const textarea = document.querySelector("#html-input");
  if (textarea) {
    textarea.value = SAMPLE_NONCONFORMANT_HTML;
  }

  window.__trustmeshPeerRenderReport = renderReport;

  document.querySelector("#btn-audit-sample")?.addEventListener("click", () => {
    if (textarea) textarea.value = SAMPLE_NONCONFORMANT_HTML;
    renderReport(auditHtmlCompliance(SAMPLE_NONCONFORMANT_HTML, { targetLabel: "Built-in Non-Conformant Sample HTML" }));
  });

  document.querySelector("#btn-audit-self")?.addEventListener("click", () => {
    const html = `<!doctype html>\n${document.documentElement.outerHTML}`;
    if (textarea) textarea.value = html;
    renderReport(auditHtmlCompliance(html, { targetLabel: "TrustMesh Web Compliance Peer (index.html)" }));
  });

  document.querySelector("#btn-run-custom")?.addEventListener("click", () => {
    const raw = textarea?.value || "";
    try {
      renderReport(auditHtmlCompliance(raw, { targetLabel: "Custom Pasted HTML" }));
    } catch (err) {
      const host = document.querySelector("#peer-report");
      if (host) host.innerHTML = `<p class="finding-fix">${escapeHtml(err.message)}</p>`;
    }
  });

  const status = document.querySelector("#peer-runtime-status");
  const siteBase = new URL("./", import.meta.url).href;
  try {
    const { boot } = await import("../runtime/index.js");
    const booted = await boot("#agent-app", {
      originUrl: siteBase,
      sandboxWorkerUrl: new URL("../runtime/sandbox-worker.js", siteBase).href,
    });
    const chatInput = document.querySelector("#ns-input");
    if (chatInput && !chatInput.getAttribute("aria-label")) {
      chatInput.setAttribute("aria-label", "Ask TrustMesh Web Compliance Peer assistant");
    }
    const needsKey = !booted.engine.mockLLM && (!booted.engine.byokKey || booted.engine.byokKey === "demo");
    if (status) {
      status.textContent = needsKey
        ? "Peer runtime ready (MVP Profile 0.3). Add an AI provider key in settings to chat directly, or use the zero-key workbench on the left."
        : "Peer runtime connected with active BYOK router.";
    }
  } catch (err) {
    if (status) {
      status.textContent = `Runtime note: ${err.message}. Zero-key HTML compliance auditor remains fully active.`;
    }
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("DOMContentLoaded", initPeerPage);
}
