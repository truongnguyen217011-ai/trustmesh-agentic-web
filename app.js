/**
 * TrustMesh Ops Desk — Core Local Workbench & Financial Reconciliation Engine
 * 100% browser-local execution (zero server uploads). Works cleanly in both
 * Browser DOM and Node.js unit tests.
 */

import {
  inspectLiveAgenticSite,
  inspectRawJsonText,
  SPEC_PROFILE_VERSION,
} from "./validator/agentic-spec-validator.js";

export const DEMO_FINANCIAL_CASES = {
  ecommerce_q4_dirty: {
    id: "ecommerce_q4_dirty",
    label: "Northstar Commerce · Q4 Stripe & PayPal Settlement Batch (Dirty Dataset)",
    currency: "USD",
    orders: [
      { orderId: "ORD-4011", date: "2026-11-18", customer: "Hannah Lin", channel: "Stripe", grossAmount: 249.00, gatewayFee: 7.52, expectedNet: 241.48, status: "paid" },
      { orderId: "ORD-4012", date: "2026-11-18", customer: "Marcus Vance", channel: "Stripe", grossAmount: 890.00, gatewayFee: 26.11, expectedNet: 863.89, status: "paid" },
      { orderId: "ORD-4013", date: "2026-11-19", customer: "Priya Nair", channel: "PayPal", grossAmount: 420.50, gatewayFee: 15.17, expectedNet: 405.33, status: "paid" },
      { orderId: "ORD-4014", date: "2026-11-19", customer: "David Okafor", channel: "Stripe", grossAmount: 1250.00, gatewayFee: 36.55, expectedNet: 1213.45, status: "paid" },
      { orderId: "ORD-4015", date: "2026-11-20", customer: "Elena Rostova", channel: "ShopifyPay", grossAmount: 185.00, gatewayFee: 5.67, expectedNet: 179.33, status: "paid" },
      { orderId: "ORD-4016", date: "2026-11-20", customer: "Kenji Sato", channel: "PayPal", grossAmount: 640.00, gatewayFee: 22.83, expectedNet: 617.17, status: "paid" },
      { orderId: "ORD-4017", date: "2026-11-21", customer: "Sofia Morales", channel: "Stripe", grossAmount: 310.00, gatewayFee: 9.29, expectedNet: 300.71, status: "paid" },
      { orderId: "ORD-4018", date: "2026-11-21", customer: "Liam Gallagher", channel: "Stripe", grossAmount: 530.00, gatewayFee: 15.67, expectedNet: 514.33, status: "paid" },
      { orderId: "ORD-4019", date: "2026-11-22", customer: "Aisha Rahman", channel: "ShopifyPay", grossAmount: 775.00, gatewayFee: 22.78, expectedNet: 752.22, status: "paid" },
      { orderId: "ORD-4020", date: "2026-11-22", customer: "Noah Bergstrom", channel: "PayPal", grossAmount: 145.00, gatewayFee: 5.55, expectedNet: 139.45, status: "paid" },
    ],
    payouts: [
      { payoutId: "PO-9001", orderId: "ORD-4011", settledDate: "2026-11-20", channel: "Stripe", payoutAmount: 241.48, reference: "ch_3Q9a1" },
      // ORD-4012: exact amount mismatch (-$42.00 silent FX / dispute reserve hold)
      { payoutId: "PO-9002", orderId: "ORD-4012", settledDate: "2026-11-20", channel: "Stripe", payoutAmount: 821.89, reference: "ch_3Q9a2 (reserve hold)" },
      { payoutId: "PO-9003", orderId: "ORD-4013", settledDate: "2026-11-21", channel: "PayPal", payoutAmount: 405.33, reference: "pp_7721a" },
      // ORD-4014: MISSING PAYOUT ($1,213.45 uncollected!)
      { payoutId: "PO-9005", orderId: "ORD-4015", settledDate: "2026-11-22", channel: "ShopifyPay", payoutAmount: 179.33, reference: "sp_1004" },
      // ORD-4016: exact amount mismatch (-$18.50 unrecorded cross-border fee)
      { payoutId: "PO-9006", orderId: "ORD-4016", settledDate: "2026-11-22", channel: "PayPal", payoutAmount: 598.67, reference: "pp_7790b (fx fee)" },
      { payoutId: "PO-9007", orderId: "ORD-4017", settledDate: "2026-11-23", channel: "Stripe", payoutAmount: 300.71, reference: "ch_3Q9c7" },
      // ORD-4018: MISSING PAYOUT ($514.33 uncollected!)
      { payoutId: "PO-9009", orderId: "ORD-4019", settledDate: "2026-11-24", channel: "ShopifyPay", payoutAmount: 752.22, reference: "sp_1089" },
      { payoutId: "PO-9010", orderId: "ORD-4020", settledDate: "2026-11-24", channel: "PayPal", payoutAmount: 139.45, reference: "pp_7824c" },
      // Orphan payout not tied to any order in ledger
      { payoutId: "PO-9099", orderId: "ORD-3998", settledDate: "2026-11-24", channel: "Stripe", payoutAmount: 129.00, reference: "ch_orphan_manual_adj" },
    ],
  },
  saas_stripe_clean_edge: {
    id: "saas_stripe_clean_edge",
    label: "CloudPulse SaaS · Monthly Subscription Payouts (1 Duplicate + 1 Mismatch)",
    currency: "USD",
    orders: [
      { orderId: "SUB-101", date: "2026-11-01", customer: "Acme DevTools", channel: "Stripe", grossAmount: 499.00, gatewayFee: 14.77, expectedNet: 484.23, status: "paid" },
      { orderId: "SUB-102", date: "2026-11-01", customer: "Helios Labs", channel: "Stripe", grossAmount: 999.00, gatewayFee: 29.27, expectedNet: 969.73, status: "paid" },
      { orderId: "SUB-103", date: "2026-11-02", customer: "Kestrel Bio", channel: "Stripe", grossAmount: 299.00, gatewayFee: 8.97, expectedNet: 290.03, status: "paid" },
    ],
    payouts: [
      { payoutId: "PO-S1", orderId: "SUB-101", settledDate: "2026-11-03", channel: "Stripe", payoutAmount: 484.23, reference: "in_101" },
      { payoutId: "PO-S2A", orderId: "SUB-102", settledDate: "2026-11-03", channel: "Stripe", payoutAmount: 969.73, reference: "in_102" },
      { payoutId: "PO-S2B", orderId: "SUB-102", settledDate: "2026-11-04", channel: "Stripe", payoutAmount: 969.73, reference: "in_102_dup" },
      { payoutId: "PO-S3", orderId: "SUB-103", settledDate: "2026-11-04", channel: "Stripe", payoutAmount: 275.03, reference: "in_103_dispute_fee" },
    ],
  },
};

function toCents(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

function fromCents(cents) {
  return Number((cents / 100).toFixed(2));
}

export function formatUsd(amount) {
  const sign = amount < 0 ? "-" : "";
  return `${sign}$${Math.abs(Number(amount) || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/**
 * Deterministic 100% local reconciliation of Orders vs Payouts in integer cents.
 */
export function reconcileOrdersAndPayouts(orders = [], payouts = []) {
  if (!Array.isArray(orders) || !Array.isArray(payouts)) {
    throw new Error("orders and payouts must be arrays.");
  }

  const validOrders = [];
  const orderMap = new Map();
  for (const order of orders) {
    if (!order || order.orderId === undefined || order.orderId === null || !String(order.orderId).trim()) continue;
    const oid = String(order.orderId).trim();
    validOrders.push(order);
    orderMap.set(oid, order);
  }

  const payoutsByOrder = new Map();
  const orphanPayouts = [];

  for (const payout of payouts) {
    if (!payout) continue;
    const oid = String(payout.orderId || "").trim();
    if (!oid || !orderMap.has(oid)) {
      orphanPayouts.push(payout);
      continue;
    }
    if (!payoutsByOrder.has(oid)) payoutsByOrder.set(oid, []);
    payoutsByOrder.get(oid).push(payout);
  }

  const matched = [];
  const discrepancies = [];

  let totalExpectedNetCents = 0;
  let totalSettledCents = 0;
  let missingPayoutCount = 0;
  let amountMismatchCount = 0;
  let duplicatePayoutCount = 0;

  for (const order of validOrders) {
    const oid = String(order.orderId).trim();
    const expectedNet = order.expectedNet !== undefined
      ? Number(order.expectedNet)
      : Number(order.grossAmount || 0) - Number(order.gatewayFee || 0);
    const expectedCents = toCents(expectedNet);
    totalExpectedNetCents += expectedCents;

    const linkedPayouts = payoutsByOrder.get(oid) || [];

    if (linkedPayouts.length === 0) {
      missingPayoutCount++;
      discrepancies.push({
        type: "missing_payout",
        severity: "critical",
        orderId: oid,
        payoutId: null,
        customer: order.customer || "Unknown",
        channel: order.channel || "Unknown",
        expectedNet: fromCents(expectedCents),
        actualPayout: 0,
        variance: fromCents(-expectedCents),
        reason: `Order ${oid} is marked '${order.status || "paid"}' but has no corresponding settlement payout.`,
      });
      continue;
    }

    const settledSumCents = linkedPayouts.reduce((sum, p) => sum + toCents(p.payoutAmount), 0);
    totalSettledCents += settledSumCents;

    if (linkedPayouts.length > 1) {
      duplicatePayoutCount++;
      discrepancies.push({
        type: "duplicate_payout",
        severity: "high",
        orderId: oid,
        payoutId: linkedPayouts.map((p) => p.payoutId).join(", "),
        customer: order.customer || "Unknown",
        channel: order.channel || "Unknown",
        expectedNet: fromCents(expectedCents),
        actualPayout: fromCents(settledSumCents),
        variance: fromCents(settledSumCents - expectedCents),
        reason: `Order ${oid} received ${linkedPayouts.length} separate payouts (${linkedPayouts.map((p) => p.payoutId).join(", ")}).`,
      });
      continue;
    }

    const payout = linkedPayouts[0];
    const payoutCents = toCents(payout.payoutAmount);
    const diffCents = payoutCents - expectedCents;

    if (diffCents === 0) {
      matched.push({
        orderId: oid,
        payoutId: payout.payoutId,
        customer: order.customer || "Unknown",
        channel: order.channel || payout.channel || "Unknown",
        expectedNet: fromCents(expectedCents),
        actualPayout: fromCents(payoutCents),
        settledDate: payout.settledDate || order.date || "",
      });
    } else {
      amountMismatchCount++;
      discrepancies.push({
        type: "amount_mismatch",
        severity: Math.abs(diffCents) >= 2500 ? "high" : "medium",
        orderId: oid,
        payoutId: payout.payoutId,
        customer: order.customer || "Unknown",
        channel: order.channel || payout.channel || "Unknown",
        expectedNet: fromCents(expectedCents),
        actualPayout: fromCents(payoutCents),
        variance: fromCents(diffCents),
        reason: `Expected net ${formatUsd(fromCents(expectedCents))} vs settled ${formatUsd(fromCents(payoutCents))} (delta ${formatUsd(fromCents(diffCents))})${payout.reference ? ` · ref: ${payout.reference}` : ""}.`,
      });
    }
  }

  for (const orphan of orphanPayouts) {
    const payoutCents = toCents(orphan.payoutAmount);
    totalSettledCents += payoutCents;
    discrepancies.push({
      type: "orphan_payout",
      severity: "medium",
      orderId: orphan.orderId || "(none)",
      payoutId: orphan.payoutId || "(unknown)",
      customer: "Unmatched Ledger Entry",
      channel: orphan.channel || "Unknown",
      expectedNet: 0,
      actualPayout: fromCents(payoutCents),
      variance: fromCents(payoutCents),
      reason: `Payout ${orphan.payoutId} references unknown order '${orphan.orderId || "N/A"}' (${formatUsd(fromCents(payoutCents))}).`,
    });
  }

  const netVarianceCents = totalSettledCents - totalExpectedNetCents;
  const totalChecked = Math.max(validOrders.length + orphanPayouts.length, 1);
  const healthScore = Math.max(0, Math.round((matched.length / totalChecked) * 100));

  return {
    summary: {
      totalOrders: validOrders.length,
      totalPayouts: payouts.length,
      matchedCount: matched.length,
      missingPayoutCount,
      amountMismatchCount,
      duplicatePayoutCount,
      orphanPayoutCount: orphanPayouts.length,
      discrepancyCount: discrepancies.length,
      totalExpectedNet: fromCents(totalExpectedNetCents),
      totalSettled: fromCents(totalSettledCents),
      netVariance: fromCents(netVarianceCents),
      healthScore,
      reconciledAt: new Date().toISOString(),
    },
    matched,
    discrepancies,
  };
}

const FORBIDDEN_CSV_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function splitCsvLine(line) {
  const cells = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      cells.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

/**
 * Simple local CSV parser for user-supplied Orders/Payouts CSV files.
 * Supports RFC-4180 quoted values and blocks prototype-pollution keys.
 */
export function parseCsvRecords(csvText) {
  const lines = String(csvText || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) {
    throw new Error("CSV must contain a header row and at least one data row.");
  }
  const headers = splitCsvLine(lines[0]);
  const numericFields = ["grossAmount", "gatewayFee", "expectedNet", "payoutAmount"];
  return lines.slice(1).map((line) => {
    const cells = splitCsvLine(line);
    const row = Object.create(null);
    headers.forEach((h, i) => {
      if (!h || FORBIDDEN_CSV_KEYS.has(h)) return;
      const val = cells[i] ?? "";
      row[h] = numericFields.includes(h) && val !== "" && !Number.isNaN(Number(val)) ? Number(val) : val;
    });
    return { ...row };
  });
}

/**
 * Compute deterministic SHA-256 hex digest using Web Crypto API (browser + Node 18+).
 */
export async function computeSha256Hex(text) {
  const encoder = new TextEncoder();
  const data = encoder.encode(String(text));
  const hashBuffer = await globalThis.crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(hashBuffer)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Build a signed JSON + Markdown audit packet with SHA-256 payload digest.
 */
export async function buildSignedAuditPacket({
  state,
  auditorName = "TrustMesh Operator",
  format = "both",
  notes = "",
}) {
  const exportedAt = new Date().toISOString();
  const payload = {
    packetVersion: "1.0.0",
    specProfile: SPEC_PROFILE_VERSION,
    exportedAt,
    auditorName,
    notes,
    trustBoundaryAttestation: {
      executionMode: "100% browser-local (zero server uploads)",
      byokCredentialLeakage: false,
      privateContextPolicy: "deny-by-default (sly_data: [])",
      peerPolicyMode: "closed",
    },
    financialDataset: state.datasetLabel,
    reconciliationSummary: state.reconciliation?.summary || null,
    discrepancies: state.reconciliation?.discrepancies || [],
    specConformanceAudit: state.lastInspection
      ? {
          targetUrl: state.lastInspection.targetUrl,
          score: state.lastInspection.score,
          grade: state.lastInspection.grade,
          passedCount: state.lastInspection.passedCount,
          totalChecks: state.lastInspection.totalChecks,
          conformant: state.lastInspection.conformant,
          fixes: state.lastInspection.fixes,
        }
      : null,
    peerComplianceAudit: state.lastPeerAudit
      ? {
          peer: state.lastPeerAudit.peer,
          targetLabel: state.lastPeerAudit.targetLabel,
          score: state.lastPeerAudit.score,
          grade: state.lastPeerAudit.grade,
          categories: state.lastPeerAudit.categories,
          fixes: state.lastPeerAudit.fixes,
        }
      : null,
  };

  const canonicalPayload = JSON.stringify(payload, null, 2);
  const sha256 = await computeSha256Hex(canonicalPayload);
  const packetId = `TM-AUD-${sha256.slice(0, 10).toUpperCase()}`;

  const signedJson = JSON.stringify(
    {
      packetId,
      signatureAlgorithm: "SHA-256-Browser-Attestation",
      payloadSha256: sha256,
      payload,
    },
    null,
    2
  );

  const rec = payload.reconciliationSummary;
  const spec = payload.specConformanceAudit;
  const peer = payload.peerComplianceAudit;

  const markdown = [
    `# TrustMesh Signed Audit Packet (\`${packetId}\`)`,
    ``,
    `- **Generated At:** ${exportedAt}`,
    `- **Auditor:** ${auditorName}`,
    `- **Spec Profile:** ${SPEC_PROFILE_VERSION}`,
    `- **SHA-256 Digest:** \`${sha256}\``,
    `- **Execution Guarantee:** 100% Browser-Local · Zero Server Uploads · Deny-by-Default \`sly_data\``,
    notes ? `- **Notes:** ${notes}` : null,
    ``,
    `## 1. Financial Reconciliation Summary`,
    rec
      ? [
          `- **Dataset:** ${payload.financialDataset}`,
          `- **Orders / Payouts:** ${rec.totalOrders} orders vs ${rec.totalPayouts} payouts`,
          `- **Matched Cleanly:** ${rec.matchedCount}`,
          `- **Flagged Exceptions:** ${rec.discrepancyCount} (${rec.missingPayoutCount} missing payouts, ${rec.amountMismatchCount} amount mismatches, ${rec.duplicatePayoutCount} duplicates, ${rec.orphanPayoutCount} orphans)`,
          `- **Expected Net:** ${formatUsd(rec.totalExpectedNet)} | **Settled:** ${formatUsd(rec.totalSettled)} | **Net Variance:** ${formatUsd(rec.netVariance)}`,
          ``,
          `| Type | Order ID | Payout ID | Expected | Actual | Variance | Reason |`,
          `| --- | --- | --- | ---: | ---: | ---: | --- |`,
          ...payload.discrepancies.map((d) => {
            const esc = (v) => String(v ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
            return `| ${esc(d.type)} | ${esc(d.orderId)} | ${esc(d.payoutId || "—")} | ${formatUsd(d.expectedNet)} | ${formatUsd(d.actualPayout)} | ${formatUsd(d.variance)} | ${esc(d.reason)} |`;
          }),
        ].join("\n")
      : `_No reconciliation run recorded yet._`,
    ``,
    `## 2. Open Agentic Web Spec Conformance Audit`,
    spec
      ? `- **Target:** ${spec.targetUrl}\n- **Score:** ${spec.score}/100 (Grade ${spec.grade}, ${spec.passedCount}/${spec.totalChecks} checks passed)\n- **Conformant:** ${spec.conformant ? "YES" : "NO"}`
      : `_No spec conformance inspection recorded yet._`,
    ``,
    `## 3. Peer Web Compliance Delegation Audit`,
    peer
      ? `- **Peer Site:** ${peer.peer}\n- **Audited Document:** ${peer.targetLabel}\n- **Score:** ${peer.score}/100 (Grade ${peer.grade})`
      : `_No peer delegation audit recorded yet._`,
    ``,
  ]
    .filter((line) => line !== null)
    .join("\n");

  return {
    ok: true,
    packetId,
    format,
    auditorName,
    exportedAt,
    payloadSha256: sha256,
    jsonContent: signedJson,
    markdownContent: markdown,
  };
}

/**
 * Shared stateful controller used identically by the Browser UI buttons
 * AND the nsDeploy site-actions.js tools.
 */
export class TrustMeshWorkspace {
  constructor() {
    this.version = 1;
    this.datasetId = null;
    this.datasetLabel = "No financial dataset loaded";
    this.orders = [];
    this.payouts = [];
    this.reconciliation = null;
    this.lastInspection = null;
    this.lastPeerAudit = null;
    this.lastExportReceipt = null;
    this.peerConnection = {
      peerName: "TrustMesh Web Compliance Peer",
      network: "web_compliance_peer",
      relativePath: "./peer-auditor/",
      policyMode: "closed",
      consentState: "awaiting_user_approval",
      byokIsolation: "verified_router_only",
      slyDataForwarded: [],
    };
    this.traceEvents = [];
    this.listeners = new Set();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    for (const fn of this.listeners) {
      try { fn(this.getState()); } catch (err) { console.error("Workspace listener error", err); }
    }
  }

  addTrace(step, detail, status = "ok") {
    this.traceEvents.unshift({
      id: `tr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      step,
      detail,
      status,
    });
    if (this.traceEvents.length > 30) this.traceEvents.pop();
  }

  getState() {
    return {
      version: this.version,
      datasetId: this.datasetId,
      datasetLabel: this.datasetLabel,
      ordersCount: this.orders.length,
      payoutsCount: this.payouts.length,
      orders: this.orders,
      payouts: this.payouts,
      reconciliation: this.reconciliation,
      lastInspection: this.lastInspection,
      lastPeerAudit: this.lastPeerAudit,
      lastExportReceipt: this.lastExportReceipt,
      peerConnection: { ...this.peerConnection },
      traceEvents: this.traceEvents.slice(0, 12),
    };
  }

  loadDemoFinancialCase(caseId = "ecommerce_q4_dirty") {
    const selected = DEMO_FINANCIAL_CASES[caseId];
    if (!selected) {
      return {
        ok: false,
        reason: `Unknown demo case '${caseId}'. Choose one of: ${Object.keys(DEMO_FINANCIAL_CASES).join(", ")}.`,
        field: "caseId",
      };
    }
    this.datasetId = selected.id;
    this.datasetLabel = selected.label;
    this.orders = structuredClone(selected.orders);
    this.payouts = structuredClone(selected.payouts);
    this.reconciliation = null;
    this.version++;
    this.addTrace("load_demo_financial_case", `Loaded ${this.orders.length} orders and ${this.payouts.length} payouts (${selected.label}).`);
    this.emit();
    return {
      ok: true,
      version: this.version,
      caseId: selected.id,
      datasetLabel: selected.label,
      ordersCount: this.orders.length,
      payoutsCount: this.payouts.length,
    };
  }

  loadCustomDataset(orders, payouts, label = "Custom Browser-Local Dataset") {
    if (!Array.isArray(orders) || orders.length === 0) {
      return { ok: false, reason: "Orders dataset must contain at least one record.", field: "orders" };
    }
    if (!Array.isArray(payouts)) {
      return { ok: false, reason: "Payouts dataset must be an array.", field: "payouts" };
    }
    this.datasetId = "custom_local";
    this.datasetLabel = label;
    this.orders = structuredClone(orders);
    this.payouts = structuredClone(payouts);
    this.reconciliation = null;
    this.version++;
    this.addTrace("load_custom_dataset", `Loaded ${orders.length} custom orders and ${payouts.length} payouts locally (0 bytes uploaded).`);
    this.emit();
    return { ok: true, version: this.version, ordersCount: orders.length, payoutsCount: payouts.length };
  }

  runFinancialReconciliation() {
    if (this.orders.length === 0) {
      return {
        ok: false,
        reason: "No Orders dataset is loaded yet. Call load_demo_financial_case first or upload local records.",
        field: "orders",
      };
    }
    const result = reconcileOrdersAndPayouts(this.orders, this.payouts);
    this.reconciliation = result;
    this.version++;
    this.addTrace(
      "run_financial_reconciliation",
      `Matched ${result.summary.matchedCount}/${result.summary.totalOrders} orders; flagged ${result.summary.discrepancyCount} discrepancies (net variance ${formatUsd(result.summary.netVariance)}).`
    );
    this.emit();
    return {
      ok: true,
      version: this.version,
      datasetLabel: this.datasetLabel,
      ...result,
    };
  }

  async inspectAgenticWebsite({ target = "self", rawJson = "", fetchImpl = globalThis.fetch } = {}) {
    let report;
    if (typeof rawJson === "string" && rawJson.trim()) {
      report = inspectRawJsonText(rawJson);
      this.addTrace("inspect_agentic_website", `Audited pasted JSON: ${report.score}/100 (${report.grade}).`);
    } else {
      let resolvedUrl = String(target || "self").trim();
      if (resolvedUrl === "self" || resolvedUrl === ".") {
        if (typeof window !== "undefined") {
          resolvedUrl = new URL("./", import.meta.url).href;
        } else {
          return { ok: false, reason: "Provide an absolute http(s) URL or rawJson when running outside a browser.", field: "target" };
        }
      } else if (resolvedUrl === "peer" || resolvedUrl === "./peer-auditor/") {
        if (typeof window !== "undefined") {
          resolvedUrl = new URL("./peer-auditor/", import.meta.url).href;
        } else {
          return { ok: false, reason: "Provide an absolute http(s) URL or rawJson when running outside a browser.", field: "target" };
        }
      }
      report = await inspectLiveAgenticSite(resolvedUrl, { fetchImpl });
      this.addTrace(
        "inspect_agentic_website",
        `Inspected ${report.targetUrl} → ${report.score}/100 (Grade ${report.grade}, ${report.passedCount}/${report.totalChecks} passed).`
      );
    }
    this.lastInspection = report;
    this.version++;
    this.emit();
    return { ok: true, version: this.version, report };
  }

  recordPeerAudit(peerReport, { consentedOrigin = "" } = {}) {
    this.lastPeerAudit = peerReport;
    this.peerConnection = {
      ...this.peerConnection,
      consentState: "approved_for_session",
      lastContactedOrigin: consentedOrigin || (typeof window !== "undefined" ? window.location.origin : "local"),
      lastAuditAt: peerReport.auditedAt,
    };
    this.version++;
    this.addTrace(
      "peer_delegation_audit",
      `Peer web_compliance_peer audited "${peerReport.targetLabel}" → ${peerReport.score}/100 (${peerReport.grade}). 0 private sly_data fields shared.`
    );
    this.emit();
    return { ok: true, version: this.version, peerReport };
  }

  checkExportPacket(args = {}) {
    const auditorName = String(args.auditorName || "").trim();
    if (!auditorName || auditorName.length > 80) {
      return { ok: false, reason: "auditorName is required (1–80 characters).", field: "auditorName" };
    }
    const format = args.format || "both";
    if (!["json", "markdown", "both"].includes(format)) {
      return { ok: false, reason: "format must be 'json', 'markdown', or 'both'.", field: "format" };
    }
    if (args.expectedVersion !== undefined && Number(args.expectedVersion) !== this.version) {
      return {
        ok: false,
        reason: `Stale workspace version (got ${args.expectedVersion}, current is ${this.version}). Call get_workspace_state first.`,
        field: "expectedVersion",
      };
    }
    if (!this.reconciliation && !this.lastInspection && !this.lastPeerAudit) {
      return {
        ok: false,
        reason: "Nothing to export yet. Run financial reconciliation, spec inspection, or a peer audit first.",
        field: "workspace",
      };
    }
    return {
      ok: true,
      auditorName,
      format,
      notes: String(args.notes || "").trim(),
      includedSections: [
        this.reconciliation ? `Financial Reconciliation (${this.reconciliation.summary.discrepancyCount} exceptions)` : null,
        this.lastInspection ? `Spec Conformance Audit (${this.lastInspection.score}/100)` : null,
        this.lastPeerAudit ? `Peer Compliance Audit (${this.lastPeerAudit.score}/100)` : null,
      ].filter(Boolean),
    };
  }

  async exportSignedAuditPacket(args = {}) {
    const check = this.checkExportPacket(args);
    if (!check.ok) return check;

    const packet = await buildSignedAuditPacket({
      state: this.getState(),
      auditorName: check.auditorName,
      format: check.format,
      notes: check.notes,
    });

    this.lastExportReceipt = {
      packetId: packet.packetId,
      format: packet.format,
      auditorName: packet.auditorName,
      exportedAt: packet.exportedAt,
      payloadSha256: packet.payloadSha256,
      includedSections: check.includedSections,
    };
    this.version++;
    this.addTrace(
      "export_signed_audit_packet",
      `User confirmed irreversible export ${packet.packetId} (${packet.format}, SHA-256 ${packet.payloadSha256.slice(0, 12)}…).`
    );

    if (typeof window !== "undefined" && typeof document !== "undefined") {
      if (packet.format === "json" || packet.format === "both") {
        triggerDownload(`${packet.packetId}.json`, packet.jsonContent, "application/json");
      }
      if (packet.format === "markdown" || packet.format === "both") {
        triggerDownload(`${packet.packetId}.md`, packet.markdownContent, "text/markdown");
      }
    }

    this.emit();
    return {
      ok: true,
      version: this.version,
      packetId: packet.packetId,
      format: packet.format,
      auditorName: packet.auditorName,
      exportedAt: packet.exportedAt,
      payloadSha256: packet.payloadSha256,
      includedSections: check.includedSections,
      jsonPreview: packet.jsonContent.slice(0, 600),
      markdownPreview: packet.markdownContent.slice(0, 600),
    };
  }
}

function triggerDownload(filename, content, mimeType) {
  try {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  } catch {
    // Non-browser or restricted test environment
  }
}

export const workspace = new TrustMeshWorkspace();
