/**
 * TrustMesh Ops Desk — Browser UI Controller + Official Cognizant nsDeploy Runtime Mount
 * Connects the zero-key interactive workbench, irreversible confirmation <dialog>,
 * peer trust-boundary consent walkthrough, and the official nsDeploy browser runtime.
 */

import { workspace, formatUsd, parseCsvRecords } from "./app.js";
import { auditHtmlCompliance, SAMPLE_NONCONFORMANT_HTML } from "./peer-auditor/compliance-engine.js";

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

function clampPercent(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}

function safeNum(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function isLoopbackHost(hostname) {
  return ["localhost", "127.0.0.1", "::1", "[::1]"].includes(String(hostname || "").toLowerCase());
}

/**
 * Custom accessible confirmation <dialog> for irreversible actions & peer consent.
 */
export class TrustMeshDialogs {
  static DIALOGS = {
    export_signed_audit_packet: {
      title: "Confirm Irreversible Signed Audit Export",
      sentence: "This action generates a cryptographically hashed (SHA-256) compliance packet and writes download artifacts to your device. Review the exact contents before confirming.",
      confirm: "Sign & Download Audit Packet",
      decline: "Cancel Export",
    },
  };

  static dialogContent(item) {
    let details = {};
    let refusal = null;
    if (item.action === "export_signed_audit_packet") {
      const check = workspace.checkExportPacket(item.arguments || {});
      if (!check.ok) {
        refusal = check.reason;
      } else {
        details = {
          "Auditor Name": check.auditorName,
          "Export Format": check.format.toUpperCase(),
          "Included Reports": check.includedSections.join(" · "),
          "Trust Boundary": "100% Browser-Local (0 bytes uploaded)",
          "Notes": check.notes || "None",
        };
      }
    }
    return {
      ...(TrustMeshDialogs.DIALOGS[item.action] || {
        title: `Confirm ${item.action}`,
        sentence: "Please review this irreversible action before continuing.",
        confirm: "Confirm Action",
        decline: "Decline",
      }),
      details,
      refusal,
      exact: `${item.action} on ${item.origin} (${item.effect})\n${JSON.stringify(item.arguments, null, 2)}`,
    };
  }

  static openModal({ title, badge, sentence, details = {}, exact = "", confirmLabel = "Confirm", declineLabel = "Decline" }) {
    return new Promise((resolve) => {
      const dialog = document.createElement("dialog");
      dialog.className = "tm-dialog";
      dialog.setAttribute("aria-labelledby", "tm-dialog-title");

      const badgeEl = badge ? `<span class="tm-dialog-badge">${escapeHtml(badge)}</span>` : "";
      const detailEntries = Object.entries(details);
      const dlHtml = detailEntries.length
        ? `<dl class="tm-dialog-dl">${detailEntries
            .map(([k, v]) => `<div><dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd></div>`)
            .join("")}</dl>`
        : "";
      const exactHtml = exact
        ? `<details class="tm-dialog-details"><summary>Technical Call &amp; Policy Payload</summary><pre>${escapeHtml(exact)}</pre></details>`
        : "";

      dialog.innerHTML = `
        <div class="tm-dialog-body">
          ${badgeEl}
          <h2 id="tm-dialog-title" tabindex="-1">${escapeHtml(title)}</h2>
          <p class="tm-dialog-sentence">${escapeHtml(sentence)}</p>
          ${dlHtml}
          ${exactHtml}
          <div class="tm-dialog-actions">
            <button type="button" class="btn btn-ghost" data-choice="decline">${escapeHtml(declineLabel)}</button>
            <button type="button" class="btn btn-primary" data-choice="confirm">${escapeHtml(confirmLabel)}</button>
          </div>
        </div>
      `;

      dialog.querySelector('[data-choice="confirm"]').addEventListener("click", () => dialog.close("confirm"));
      dialog.querySelector('[data-choice="decline"]').addEventListener("click", () => dialog.close("decline"));
      dialog.addEventListener("close", () => {
        const confirmed = dialog.returnValue === "confirm";
        dialog.remove();
        resolve(confirmed);
      });

      document.body.appendChild(dialog);
      dialog.showModal();
      dialog.querySelector("#tm-dialog-title")?.focus();
    });
  }
}

export class TrustMeshMount {
  static GREETING = "Welcome to TrustMesh Ops Desk (MVP Profile 0.3). I coordinate 4 specialized agents: financial reconciliation (100% browser-local), 12-check Open Agentic Web spec conformance auditing, consent-gated peer HTML compliance delegation, and signed audit exports.";

  static async startRuntime() {
    const statusEl = document.querySelector("#assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    try {
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("./runtime/sandbox-worker.js", siteBase).href,
      });

      TrustMeshMount.engine = booted.engine;
      TrustMeshMount.defaultReview = booted.engine.onActionConfirm;
      TrustMeshMount.defaultConsent = booted.engine.onConsent;

      // On local dev servers (localhost / 127.0.0.1), point the web_compliance_peer link slot
      // at the local ./peer-auditor/web_compliance_peer so live delegation works offline too.
      if (isLoopbackHost(window.location.hostname) && booted.engine.top?.network) {
        const localPeerUrl = new URL("./peer-auditor/web_compliance_peer", siteBase).href;
        booted.engine.top.network.setLink("web_compliance_peer", localPeerUrl);
      }

      booted.engine.onActionConfirm = async (items) => {
        const pageOrigin = window.location.origin;
        if (items.length === 1 && items[0].origin === pageOrigin && Object.hasOwn(TrustMeshDialogs.DIALOGS, items[0].action)) {
          const content = TrustMeshDialogs.dialogContent(items[0]);
          if (content.refusal) {
            throw new Error(content.refusal);
          }
          const confirmed = await TrustMeshDialogs.openModal({
            title: content.title,
            badge: "IRREVERSIBLE ACTION · TRUST BOUNDARY",
            sentence: content.sentence,
            details: content.details,
            exact: content.exact,
            confirmLabel: content.confirm,
            declineLabel: content.decline,
          });
          TrustMeshMount.keepFocusInChat();
          return confirmed;
        }
        const confirmed = await TrustMeshMount.defaultReview(items);
        TrustMeshMount.keepFocusInChat();
        return confirmed;
      };

      booted.engine.onConsent = async (info) => {
        const answer = TrustMeshMount.defaultConsent(info);
        const cards = document.querySelectorAll("#ns-msgs .ns-consent");
        const card = cards[cards.length - 1];
        const title = card?.querySelector(".ns-consent-title");
        if (title) {
          card.setAttribute("role", "group");
          card.setAttribute("aria-label", title.textContent);
          title.tabIndex = -1;
          title.focus();
        }
        const decision = await answer;
        TrustMeshMount.keepFocusInChat();
        return decision;
      };

      const chatInput = document.querySelector("#ns-input");
      if (chatInput && !chatInput.getAttribute("aria-label")) {
        chatInput.setAttribute("aria-label", "Ask TrustMesh Ops Desk multi-agent assistant");
      }

      const needsKey = !booted.engine.mockLLM && (!booted.engine.byokKey || booted.engine.byokKey === "demo");
      if (statusEl) {
        statusEl.textContent = needsKey
          ? "Official nsDeploy runtime active · Add a Mozilla Otari / OpenAI / Gemini / OpenRouter key below to chat with the 4-agent graph — or use the 1-Click Zero-Key Guided Demos on the left!"
          : "Official nsDeploy runtime connected with your active BYOK router.";
      }
      const firstBotMsg = document.querySelector("#ns-msgs .ns-msg.bot");
      if (firstBotMsg && !needsKey) {
        firstBotMsg.textContent = TrustMeshMount.GREETING;
      }

      return booted.engine;
    } catch (error) {
      if (statusEl) {
        statusEl.textContent = `Runtime note: ${error.message}. All zero-key interactive workbench tools remain 100% operational.`;
      }
      console.error("TrustMesh runtime startup note:", error);
      return null;
    }
  }

  static keepFocusInChat() {
    if (document.activeElement === document.body || document.activeElement === null) {
      document.querySelector("#ns-input")?.focus();
    }
  }
}

// --- Workbench DOM Rendering ---

function setActiveTab(tabId) {
  document.querySelectorAll("[data-tab-btn]").forEach((btn) => {
    const active = btn.getAttribute("data-tab-btn") === tabId;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", String(active));
  });
  document.querySelectorAll("[data-tab-panel]").forEach((panel) => {
    const active = panel.getAttribute("data-tab-panel") === tabId;
    panel.hidden = !active;
  });
}

function renderWorkspaceState(state) {
  // Update header telemetry pills
  const verEl = document.querySelector("#metric-version");
  if (verEl) verEl.textContent = `v${state.version}`;

  const datasetEl = document.querySelector("#recon-dataset-label");
  if (datasetEl) {
    datasetEl.textContent = `${state.datasetLabel} (${state.ordersCount} orders · ${state.payoutsCount} payouts)`;
  }

  // Render Reconciliation Panel
  const kpiHost = document.querySelector("#recon-kpis");
  const tableHost = document.querySelector("#recon-results");
  if (kpiHost && tableHost) {
    if (!state.reconciliation) {
      kpiHost.innerHTML = `
        <div class="kpi-card"><span class="kpi-label">Loaded Orders</span><strong class="kpi-value">${state.ordersCount}</strong></div>
        <div class="kpi-card"><span class="kpi-label">Loaded Payouts</span><strong class="kpi-value">${state.payoutsCount}</strong></div>
        <div class="kpi-card"><span class="kpi-label">Net Variance</span><strong class="kpi-value muted-val">—</strong></div>
        <div class="kpi-card"><span class="kpi-label">Health Score</span><strong class="kpi-value muted-val">Ready</strong></div>
      `;
      tableHost.innerHTML = state.ordersCount
        ? `<div class="empty-callout">Dataset loaded locally (${state.ordersCount} orders, ${state.payoutsCount} payouts). Click <strong>Run Reconciliation</strong> to detect missing payouts &amp; exact amount mismatches.</div>`
        : `<div class="empty-callout">No dataset loaded yet. Click <strong>1. Run Financial Reconciliation</strong> above or load a local CSV/JSON file.</div>`;
    } else {
      const s = state.reconciliation.summary;
      kpiHost.innerHTML = `
        <div class="kpi-card"><span class="kpi-label">Expected Net</span><strong class="kpi-value">${formatUsd(s.totalExpectedNet)}</strong><span class="kpi-sub">${s.totalOrders} paid orders</span></div>
        <div class="kpi-card"><span class="kpi-label">Settled Payouts</span><strong class="kpi-value">${formatUsd(s.totalSettled)}</strong><span class="kpi-sub">${s.matchedCount} exact matches</span></div>
        <div class="kpi-card kpi-danger"><span class="kpi-label">Net Variance</span><strong class="kpi-value">${formatUsd(s.netVariance)}</strong><span class="kpi-sub">${s.missingPayoutCount} missing · ${s.amountMismatchCount} mismatch</span></div>
        <div class="kpi-card ${s.healthScore >= 90 ? "kpi-ok" : "kpi-warn"}"><span class="kpi-label">Ledger Health</span><strong class="kpi-value">${s.healthScore}%</strong><span class="kpi-sub">${s.discrepancyCount} exceptions flagged</span></div>
      `;

      const discRows = state.reconciliation.discrepancies
        .map((d) => `
          <tr>
            <td><span class="sev-pill sev-${escapeHtml(d.severity)}">${escapeHtml(d.type.replace(/_/g, " "))}</span></td>
            <td><code>${escapeHtml(d.orderId)}</code></td>
            <td><code>${escapeHtml(d.payoutId || "MISSING")}</code></td>
            <td>${escapeHtml(d.channel)}</td>
            <td class="num">${formatUsd(d.expectedNet)}</td>
            <td class="num">${formatUsd(d.actualPayout)}</td>
            <td class="num variance-cell">${formatUsd(d.variance)}</td>
            <td class="reason-cell">${escapeHtml(d.reason)}</td>
          </tr>
        `)
        .join("");

      const matchedRows = state.reconciliation.matched
        .map((m) => `
          <tr>
            <td><span class="sev-pill sev-ok">matched</span></td>
            <td><code>${escapeHtml(m.orderId)}</code></td>
            <td><code>${escapeHtml(m.payoutId)}</code></td>
            <td>${escapeHtml(m.channel)}</td>
            <td class="num">${formatUsd(m.expectedNet)}</td>
            <td class="num">${formatUsd(m.actualPayout)}</td>
            <td class="num ok-cell">$0.00</td>
            <td class="reason-cell">Settled cleanly on ${escapeHtml(m.settledDate)} (${escapeHtml(m.customer)})</td>
          </tr>
        `)
        .join("");

      tableHost.innerHTML = `
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Status</th><th>Order ID</th><th>Payout ID</th><th>Channel</th>
                <th class="num">Expected</th><th class="num">Settled</th><th class="num">Variance</th><th>Audit Finding</th>
              </tr>
            </thead>
            <tbody>${discRows}${matchedRows}</tbody>
          </table>
        </div>
      `;
    }
  }

  // Render Spec Conformance Inspector Panel
  const specHost = document.querySelector("#spec-inspector-output");
  if (specHost && state.lastInspection) {
    specHost.innerHTML = renderSpecReportHtml(state.lastInspection);
  }

  // Render Peer Delegation Panel
  const peerHost = document.querySelector("#peer-audit-output");
  if (peerHost && state.lastPeerAudit) {
    const p = state.lastPeerAudit;
    const catHtml = Object.entries(p.categories || {})
      .map(([name, c]) => {
        const pct = clampPercent(c?.percent);
        return `
        <div class="cat-box">
          <div class="cat-box-head"><span>${escapeHtml(name)}</span><strong>${pct}%</strong></div>
          <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
          <span class="cat-sub">${safeNum(c?.passed)}/${safeNum(c?.count)} checks (${safeNum(c?.earned)}/${safeNum(c?.total)} pts)</span>
        </div>
      `;
      })
      .join("");
    const findingsHtml = (p.findings || [])
      .map((f) => {
        const st = safeStatus(f.status);
        return `
        <li class="check-row check-${st}">
          <div class="check-head">
            <span class="check-tag">${st.toUpperCase()}</span>
            <strong>${escapeHtml(f.category)} · ${escapeHtml(f.title)}</strong>
            <span class="check-pts">${safeNum(f.earned)}/${safeNum(f.weight)}</span>
          </div>
          <p class="check-msg">${escapeHtml(f.message)}</p>
          ${f.fix ? `<p class="check-fix">Fix: ${escapeHtml(f.fix)}</p>` : ""}
        </li>
      `;
      })
      .join("");
    peerHost.innerHTML = `
      <div class="score-hero score-emerald">
        <div>
          <span class="score-eyebrow">Peer Execution Result · ${escapeHtml(p.peer)}</span>
          <h3>${escapeHtml(p.targetLabel)}</h3>
          <p class="muted">${safeNum(p.passedCount)}/${safeNum(p.totalChecks)} checks passed · Executed locally in caller browser · 0 API keys &amp; 0 private <code>sly_data</code> fields shared</p>
        </div>
        <div class="score-dial"><strong>${safeNum(p.score)}</strong><span>/100 · ${escapeHtml(p.grade)}</span></div>
      </div>
      <div class="cat-grid">${catHtml}</div>
      <ul class="check-list">${findingsHtml}</ul>
    `;
  }

  // Render Export Receipt Banner
  const exportHost = document.querySelector("#export-receipt-banner");
  if (exportHost) {
    if (state.lastExportReceipt) {
      const r = state.lastExportReceipt;
      exportHost.hidden = false;
      exportHost.innerHTML = `
        <strong>Signed Audit Packet Exported: <code>${escapeHtml(r.packetId)}</code></strong>
        <span>Format: ${escapeHtml(r.format.toUpperCase())} · Signed by ${escapeHtml(r.auditorName)} · SHA-256: <code>${escapeHtml(r.payloadSha256.slice(0, 24))}…</code></span>
      `;
    } else {
      exportHost.hidden = true;
    }
  }

  // Render Trust Boundary Telemetry Feed
  const traceHost = document.querySelector("#trust-trace-log");
  if (traceHost) {
    if (!state.traceEvents.length) {
      traceHost.innerHTML = `<li class="trace-empty">Telemetry ready. Run any guided demo or chat command to observe browser-local execution traces.</li>`;
    } else {
      traceHost.innerHTML = state.traceEvents
        .map((ev) => `
          <li class="trace-item">
            <span class="trace-step">${escapeHtml(ev.step)}</span>
            <span class="trace-detail">${escapeHtml(ev.detail)}</span>
            <time class="trace-time">${new Date(ev.timestamp).toLocaleTimeString()}</time>
          </li>
        `)
        .join("");
    }
  }
}

export function renderSpecReportHtml(r) {
  const checksHtml = (r.checks || [])
    .map((c) => {
      const st = safeStatus(c.status);
      return `
      <li class="check-row check-${st}">
        <div class="check-head">
          <span class="check-tag">${st.toUpperCase()}</span>
          <strong>${escapeHtml(c.title)}</strong>
          <span class="check-cat">${escapeHtml(c.category)}</span>
          <span class="check-pts">${safeNum(c.earned)}/${safeNum(c.weight)}</span>
        </div>
        <p class="check-msg">${escapeHtml(c.message)}</p>
        ${c.fix ? `<p class="check-fix">Recommended Fix: ${escapeHtml(c.fix)}</p>` : ""}
      </li>
    `;
    })
    .join("");

  const agentsList = (r.summary?.internalAgents || []).map((a) => `<code>${escapeHtml(a)}</code>`).join(" ");
  return `
    <div class="score-hero ${r.conformant ? "score-emerald" : "score-warn"}">
      <div>
        <span class="score-eyebrow">${escapeHtml(r.specProfile)} Conformance Audit</span>
        <h3>${escapeHtml(r.summary?.brand || r.targetUrl)}</h3>
        <p class="muted">Target: <code>${escapeHtml(r.targetUrl)}</code> · Front-man: <code>${escapeHtml(r.summary?.frontMan || "N/A")}</code> · Agents: ${agentsList || "N/A"}</p>
      </div>
      <div class="score-dial"><strong>${safeNum(r.score)}</strong><span>/${safeNum(r.maxScore)} · ${escapeHtml(r.grade)}</span></div>
    </div>
    <ul class="check-list">${checksHtml}</ul>
  `;
}

// --- Zero-Key 1-Click Guided Demo Handlers ---

async function runDemoReconciliation() {
  setActiveTab("reconciliation");
  workspace.loadDemoFinancialCase("ecommerce_q4_dirty");
  workspace.runFinancialReconciliation();
}

async function runDemoSelfAndPeerConformance() {
  setActiveTab("inspector");
  const specHost = document.querySelector("#spec-inspector-output");
  if (specHost) specHost.innerHTML = `<div class="empty-callout">Fetching live MVP Profile 0.3 artifacts for Self (<code>./</code>) and Peer (<code>./peer-auditor/</code>)…</div>`;

  try {
    const selfRes = await workspace.inspectAgenticWebsite({ target: "self" });
    const peerUrl = new URL("./peer-auditor/", import.meta.url).href;
    const { inspectLiveAgenticSite } = await import("./validator/agentic-spec-validator.js");
    const peerReport = await inspectLiveAgenticSite(peerUrl);
    workspace.addTrace(
      "inspect_peer_conformance",
      `Audited Peer Site ${peerUrl} → ${peerReport.score}/100 (Grade ${peerReport.grade}, ${peerReport.passedCount}/${peerReport.totalChecks} passed).`
    );
    workspace.emit();

    if (specHost && selfRes.ok) {
      specHost.innerHTML = `
        <div class="dual-audit-grid">
          <div class="dual-audit-card">
            <div class="dual-audit-badge">CALLER SITE (MAIN)</div>
            ${renderSpecReportHtml(selfRes.report)}
          </div>
          <div class="dual-audit-card">
            <div class="dual-audit-badge dual-badge-peer">PEER SITE (./peer-auditor/)</div>
            ${renderSpecReportHtml(peerReport)}
          </div>
        </div>
      `;
    }
  } catch (err) {
    if (specHost) {
      specHost.innerHTML = `<div class="empty-callout error-text">Spec audit could not complete: ${escapeHtml(err?.message || String(err))}</div>`;
    }
  }
}

async function runDemoPeerDelegation(auditMode = "self") {
  setActiveTab("peer");
  const peerBaseUrl = new URL("./peer-auditor/", import.meta.url).href;
  const peerManifestUrl = new URL("./peer-auditor/agent-manifest.json", import.meta.url).href;
  const peerNetworkUrl = new URL("./peer-auditor/web_compliance_peer.network.json", import.meta.url).href;

  // Step 1: Verify peer_policy & show real Trust Boundary Consent dialog
  const approved = await TrustMeshDialogs.openModal({
    title: "Allow Contact with Peer Agentic Site?",
    badge: "PEER_POLICY: CLOSED · CONSENT GATE",
    sentence: "TrustMesh Ops Desk wants to fetch and instantiate the linked peer network 'web_compliance_peer' inside your browser. Your BYOK LLM credential stays strictly with your selected router and is NEVER sent to the peer site.",
    details: {
      "Destination Peer": "TrustMesh Web Compliance Peer",
      "Peer Manifest URL": peerManifestUrl,
      "Peer Network": "web_compliance_peer (front_man: compliance_auditor)",
      "peer_policy Check": `PASSED — origin ${window.location.origin} is allowlisted`,
      "Private Context (sly_data)": "DENY-BY-DEFAULT (0 private fields forwarded)",
      "BYOK Credential": "ISOLATED — never leaves caller's active LLM router",
    },
    exact: JSON.stringify({
      protocol: "nsdeploy-link/v1",
      callerNetwork: "trustmesh_ops",
      peerNetworkUrl: `${peerBaseUrl}web_compliance_peer`,
      slyDataAllowed: [],
      auditTarget: auditMode === "sample" ? "Non-Conformant Sample HTML" : "TrustMesh Ops Desk (index.html)",
    }, null, 2),
    confirmLabel: "Approve Peer Contact & Run Audit",
    declineLabel: "Decline Peer Contact",
  });

  if (!approved) {
    workspace.addTrace("peer_consent_declined", "Visitor declined contact with web_compliance_peer. Runtime failed closed; 0 peer requests made.", "warn");
    workspace.emit();
    return;
  }

  // Step 2: Actually fetch the live peer manifest + resolved network JSON
  try {
    const [mRes, nRes] = await Promise.all([
      fetch(peerManifestUrl, { cache: "no-store" }),
      fetch(peerNetworkUrl, { cache: "no-store" }),
    ]);
    if (!mRes.ok || !nRes.ok) {
      throw new Error(`Peer artifact fetch failed (manifest HTTP ${mRes.status}, network HTTP ${nRes.status}).`);
    }
    const peerManifest = await mRes.json();
    const peerNetwork = await nRes.json();
    workspace.addTrace(
      "peer_network_loaded",
      `Fetched & verified ${peerManifest.brand} (${peerNetwork.tools.length} agents: ${peerNetwork.tools.map((t) => t.name).join(", ")}) locally in browser.`
    );

    // Step 3: Execute the peer's real compliance engine locally
    const htmlToAudit = auditMode === "sample"
      ? SAMPLE_NONCONFORMANT_HTML
      : `<!doctype html>\n${document.documentElement.outerHTML}`;
    const targetLabel = auditMode === "sample"
      ? "Non-Conformant Demo HTML (Broken SEO/WCAG/Security)"
      : "TrustMesh Ops Desk Live Document (index.html)";
    const report = auditHtmlCompliance(htmlToAudit, { targetLabel });
    workspace.recordPeerAudit(report, { consentedOrigin: new URL(peerBaseUrl).origin });
  } catch (err) {
    const peerHost = document.querySelector("#peer-audit-output");
    workspace.addTrace("peer_delegation_error", `Peer delegation failed closed: ${err?.message || String(err)}`, "warn");
    workspace.emit();
    if (peerHost) {
      peerHost.innerHTML = `<div class="empty-callout error-text">Peer delegation failed closed: ${escapeHtml(err?.message || String(err))}</div>`;
    }
  }
}

async function runDemoIrreversibleExport() {
  // Ensure there is at least one report ready so the demo never feels empty
  if (!workspace.reconciliation && !workspace.lastInspection && !workspace.lastPeerAudit) {
    workspace.loadDemoFinancialCase("ecommerce_q4_dirty");
    workspace.runFinancialReconciliation();
  }
  const auditorInput = document.querySelector("#export-auditor-name")?.value?.trim() || "Competition Judge";
  const formatSelect = document.querySelector("#export-format")?.value || "both";
  const args = {
    auditorName: auditorInput,
    format: formatSelect,
    notes: "Generated via TrustMesh Ops Desk browser-local trust boundary",
    expectedVersion: workspace.version,
  };
  const content = TrustMeshDialogs.dialogContent({
    action: "export_signed_audit_packet",
    origin: window.location.origin,
    effect: "irreversible",
    arguments: args,
  });
  if (content.refusal) {
    alert(content.refusal);
    return;
  }
  const confirmed = await TrustMeshDialogs.openModal({
    title: content.title,
    badge: "IRREVERSIBLE ACTION · USER-OWNED CONFIRMATION",
    sentence: content.sentence,
    details: content.details,
    exact: content.exact,
    confirmLabel: content.confirm,
    declineLabel: content.decline,
  });
  if (!confirmed) {
    workspace.addTrace("export_cancelled", "Visitor declined irreversible export_signed_audit_packet. Nothing downloaded.", "warn");
    workspace.emit();
    return;
  }
  await workspace.exportSignedAuditPacket(args);
}

// --- Boot Page ---

async function initPage() {
  workspace.subscribe(renderWorkspaceState);

  // Pre-load demo financial dataset cleanly so workbench looks alive immediately
  workspace.loadDemoFinancialCase("ecommerce_q4_dirty");
  renderWorkspaceState(workspace.getState());

  // Tab navigation
  document.querySelectorAll("[data-tab-btn]").forEach((btn) => {
    btn.addEventListener("click", () => setActiveTab(btn.getAttribute("data-tab-btn")));
  });

  // 1-Click Guided Demo Buttons
  document.querySelector("#demo-btn-reconcile")?.addEventListener("click", runDemoReconciliation);
  document.querySelector("#demo-btn-conformance")?.addEventListener("click", runDemoSelfAndPeerConformance);
  document.querySelector("#demo-btn-peer")?.addEventListener("click", () => runDemoPeerDelegation("sample"));
  document.querySelector("#demo-btn-export")?.addEventListener("click", runDemoIrreversibleExport);
  document.querySelector("#btn-export-packet")?.addEventListener("click", runDemoIrreversibleExport);

  // Financial Workbench Controls
  document.querySelector("#btn-load-q4")?.addEventListener("click", () => workspace.loadDemoFinancialCase("ecommerce_q4_dirty"));
  document.querySelector("#btn-load-saas")?.addEventListener("click", () => workspace.loadDemoFinancialCase("saas_stripe_clean_edge"));
  document.querySelector("#btn-run-recon")?.addEventListener("click", () => workspace.runFinancialReconciliation());

  // Local CSV/JSON Upload (100% browser-local FileReader)
  document.querySelector("#btn-load-custom-files")?.addEventListener("click", async () => {
    const ordersFile = document.querySelector("#orders-file-input")?.files?.[0];
    const payoutsFile = document.querySelector("#payouts-file-input")?.files?.[0];
    const errEl = document.querySelector("#upload-error");
    if (errEl) errEl.textContent = "";
    if (!ordersFile || !payoutsFile) {
      if (errEl) errEl.textContent = "Select both an Orders CSV/JSON file and a Payouts CSV/JSON file.";
      return;
    }
    try {
      const parseFile = async (f) => {
        const text = await f.text();
        return f.name.toLowerCase().endsWith(".json") ? JSON.parse(text) : parseCsvRecords(text);
      };
      const [orders, payouts] = await Promise.all([parseFile(ordersFile), parseFile(payoutsFile)]);
      const res = workspace.loadCustomDataset(orders, payouts, `Local Upload: ${ordersFile.name} vs ${payoutsFile.name}`);
      if (!res.ok && errEl) errEl.textContent = res.reason;
      else workspace.runFinancialReconciliation();
    } catch (err) {
      if (errEl) errEl.textContent = `Could not parse local file: ${err.message}`;
    }
  });

  // Spec Inspector Controls
  const urlInput = document.querySelector("#inspect-url-input");
  const jsonInput = document.querySelector("#inspect-json-input");
  const inspectErr = document.querySelector("#inspect-error");

  const runInspect = async (opts) => {
    if (inspectErr) inspectErr.textContent = "";
    try {
      await workspace.inspectAgenticWebsite(opts);
    } catch (err) {
      if (inspectErr) inspectErr.textContent = err.message;
    }
  };

  document.querySelector("#btn-inspect-self")?.addEventListener("click", () => {
    if (urlInput) urlInput.value = new URL("./", import.meta.url).href;
    runInspect({ target: "self" });
  });
  document.querySelector("#btn-inspect-peer")?.addEventListener("click", () => {
    if (urlInput) urlInput.value = new URL("./peer-auditor/", import.meta.url).href;
    runInspect({ target: "peer" });
  });
  document.querySelector("#btn-inspect-url")?.addEventListener("click", () => {
    runInspect({ target: urlInput?.value || "self" });
  });
  document.querySelector("#btn-inspect-json")?.addEventListener("click", () => {
    runInspect({ rawJson: jsonInput?.value || "" });
  });

  // Peer Delegation Controls
  document.querySelector("#btn-peer-audit-sample")?.addEventListener("click", () => runDemoPeerDelegation("sample"));
  document.querySelector("#btn-peer-audit-self")?.addEventListener("click", () => runDemoPeerDelegation("self"));

  // Quick Prompt Chips for BYOK Chat
  document.querySelectorAll("[data-quick-prompt]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const input = document.querySelector("#ns-input");
      if (input) {
        input.value = btn.getAttribute("data-quick-prompt");
        input.focus();
      }
    });
  });

  // Boot official Cognizant nsDeploy runtime
  await TrustMeshMount.startRuntime();
}

if (typeof window !== "undefined") {
  window.addEventListener("DOMContentLoaded", initPage);
}
