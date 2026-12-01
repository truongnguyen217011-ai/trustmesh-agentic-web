import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { fileURLToPath } from "node:url";

import {
  validateManifest,
  validateNetworkDefinition,
  inspectLiveAgenticSite,
  inspectRawJsonText,
} from "../validator/agentic-spec-validator.js";
import { auditLocalDirectory } from "../validator/cli.mjs";
import { AgentNetwork, validateNetwork as runtimeValidateNetwork } from "../runtime/kernel.js";
import { ActionRegistry } from "../runtime/actions.js";
import { registerActions as registerMainActions } from "../site-actions.js";
import { registerActions as registerPeerActions } from "../peer-auditor/site-actions.js";
import { workspace, reconcileOrdersAndPayouts, parseCsvRecords, buildSignedAuditPacket } from "../app.js";
import { auditHtmlCompliance, SAMPLE_NONCONFORMANT_HTML } from "../peer-auditor/compliance-engine.js";
import { renderSpecReportHtml, escapeHtml } from "../site.js";
import { renderReportHtml } from "../peer-auditor/peer-site.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PEER_DIR = path.join(ROOT, "peer-auditor");

function readJson(relPath) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, relPath), "utf8"));
}

test("1. Main site MVP Profile 0.3 artifacts achieve 100/100 conformance & pass Cognizant runtime validation", () => {
  const report = auditLocalDirectory(ROOT);
  assert.equal(report.score, 100, `Expected 100/100, got ${report.score}. Fixes: ${JSON.stringify(report.fixes)}`);
  assert.equal(report.grade, "A+");
  assert.equal(report.passedCount, 12);
  assert.equal(report.conformant, true);

  const rootManifest = readJson("agent-manifest.json");
  const wellKnownManifest = readJson(".well-known/agent-manifest.json");
  assert.deepEqual(rootManifest, wellKnownManifest, ".well-known/agent-manifest.json must match root agent-manifest.json");

  const manifestValidation = validateManifest(rootManifest);
  assert.equal(manifestValidation.ok, true, `Manifest errors: ${manifestValidation.errors.join("; ")}`);
  assert.ok(rootManifest.allowed_peers.includes("https://truongnguyen217011-ai.github.io"));
  assert.ok(rootManifest.allowed_peers.includes("http://127.0.0.1:8080"));
  assert.ok(rootManifest.allowed_peers.includes("http://localhost:8080"));

  const networkJson = readJson("trustmesh_ops.network.json");
  const netCheck = validateNetworkDefinition(networkJson, "trustmesh_coordinator");
  assert.equal(netCheck.ok, true, `Network errors: ${netCheck.errors.join("; ")}`);
  assert.equal(netCheck.frontMan, "trustmesh_coordinator");
  assert.deepEqual(netCheck.agents, [
    "trustmesh_coordinator",
    "reconciliation_specialist",
    "spec_conformance_specialist",
    "peer_delegation_specialist",
  ]);
  assert.deepEqual(netCheck.linkSlots, ["web_compliance_peer"]);

  // Verify against Cognizant's official cross-compiled runtime validator
  const links = readJson("links.json");
  assert.equal(links.version, 1);
  assert.match(links.networks.trustmesh_ops.web_compliance_peer, /^https:\/\/truongnguyen217011-ai\.github\.io\/trustmesh-agentic-web\/peer-auditor\/web_compliance_peer$/);

  const agentNet = new AgentNetwork({ ...networkJson, links: links.networks.trustmesh_ops }, "trustmesh_ops");
  const runtimeValidation = runtimeValidateNetwork(agentNet);
  assert.deepEqual(runtimeValidation.errors, [], `Official runtime errors: ${runtimeValidation.errors.join("; ")}`);
  assert.equal(agentNet.findFrontMan(), "trustmesh_coordinator");
});

test("2. Peer site (/peer-auditor/) MVP Profile 0.3 artifacts achieve 100/100 conformance & pass Cognizant runtime validation", () => {
  const report = auditLocalDirectory(PEER_DIR);
  assert.equal(report.score, 100, `Expected 100/100 for peer site, got ${report.score}. Fixes: ${JSON.stringify(report.fixes)}`);
  assert.equal(report.grade, "A+");
  assert.equal(report.passedCount, 12);
  assert.equal(report.conformant, true);

  const peerManifest = readJson("peer-auditor/agent-manifest.json");
  const peerWellKnown = readJson("peer-auditor/.well-known/agent-manifest.json");
  assert.deepEqual(peerManifest, peerWellKnown);

  const peerNetwork = readJson("peer-auditor/web_compliance_peer.network.json");
  const netCheck = validateNetworkDefinition(peerNetwork, "compliance_auditor");
  assert.equal(netCheck.ok, true, `Peer network errors: ${netCheck.errors.join("; ")}`);
  assert.equal(netCheck.frontMan, "compliance_auditor");

  const agentNet = new AgentNetwork(peerNetwork, "web_compliance_peer");
  const runtimeValidation = runtimeValidateNetwork(agentNet);
  assert.deepEqual(runtimeValidation.errors, []);
  assert.equal(agentNet.findFrontMan(), "compliance_auditor");
});

test("3. Main site-actions.js registers all 5 tools, validates schemas safely, rejects invalid input, and executes deterministically", async () => {
  const registry = new ActionRegistry();
  const scope = { base: "http://127.0.0.1:8080", network: "trustmesh_ops" };
  registerMainActions({
    register: (def) => registry.register(scope, def),
  });

  const catalog = registry.catalog(scope);
  const manifestTools = readJson("agent-manifest.json").actions.agentTools;
  assert.deepEqual(
    catalog.map((a) => a.name).sort(),
    [...manifestTools].sort(),
    "Registered site-actions must exactly match agent-manifest.json actions.agentTools"
  );

  // Check effect classifications (read, write, irreversible)
  const byName = Object.fromEntries(catalog.map((a) => [a.name, a]));
  assert.equal(byName.get_workspace_state.effect, "read");
  assert.equal(byName.load_demo_financial_case.effect, "write");
  assert.equal(byName.run_financial_reconciliation.effect, "write");
  assert.equal(byName.inspect_agentic_website.effect, "read");
  assert.equal(byName.export_signed_audit_packet.effect, "irreversible");

  const runAction = async (reg, sc, name, args, confirmFn = async () => true) => {
    const ref = `${sc.base}/${encodeURIComponent(sc.network)}#${name}`;
    const plan = reg.prepare({ kind: "action", action: ref, arguments: args });
    const receipts = await reg.execute(plan, confirmFn, `test-${name}`);
    if (receipts === null) return { cancelled: true };
    assert.equal(receipts.length, 1);
    assert.equal(receipts[0].status, "succeeded", `Action ${name} failed: ${receipts[0].error}`);
    return receipts[0].result;
  };

  // Schema rejection: invalid enum & unexpected property
  assert.throws(
    () => registry.prepare({
      kind: "action",
      action: `${scope.base}/${encodeURIComponent(scope.network)}#load_demo_financial_case`,
      arguments: { caseId: "nonexistent_case" },
    }),
    /Invalid arguments\.caseId/i
  );
  assert.throws(
    () => registry.prepare({
      kind: "action",
      action: `${scope.base}/${encodeURIComponent(scope.network)}#get_workspace_state`,
      arguments: { unexpectedKey: 123 },
    }),
    /Unexpected arguments\.unexpectedKey/i
  );

  // Execute load_demo_financial_case + run_financial_reconciliation through official ActionRegistry
  const loaded = await runAction(registry, scope, "load_demo_financial_case", { caseId: "ecommerce_q4_dirty" });
  assert.equal(loaded.ok, true);
  assert.equal(loaded.ordersCount, 10);
  assert.equal(loaded.payoutsCount, 9);

  const recon = await runAction(registry, scope, "run_financial_reconciliation", {});
  assert.equal(recon.ok, true);
  assert.equal(recon.summary.matchedCount, 6);
  assert.equal(recon.summary.missingPayoutCount, 2);
  assert.equal(recon.summary.amountMismatchCount, 2);
  assert.equal(recon.summary.orphanPayoutCount, 1);
  assert.equal(recon.summary.discrepancyCount, 5);
  // Exact cent-level variance check:
  // Expected net: 241.48+863.89+405.33+1213.45+179.33+617.17+300.71+514.33+752.22+139.45 = 5227.36
  // Settled:      241.48+821.89+405.33+0+179.33+598.67+300.71+0+752.22+139.45+129.00 = 3568.08
  // Variance:     3568.08 - 5227.36 = -1659.28
  assert.equal(recon.summary.totalExpectedNet, 5227.36);
  assert.equal(recon.summary.totalSettled, 3568.08);
  assert.equal(recon.summary.netVariance, -1659.28);

  // Spec inspection via rawJson action path
  const rawAudit = await runAction(registry, scope, "inspect_agentic_website", {
    rawJson: JSON.stringify(readJson("trustmesh_ops.network.json")),
  });
  assert.equal(rawAudit.ok, true);
  assert.equal(rawAudit.report.conformant, true);
  assert.equal(rawAudit.report.score, 100);

  // Irreversible export: declining confirmation cancels execution cleanly
  const stateBefore = await runAction(registry, scope, "get_workspace_state", {});
  const declined = await runAction(
    registry,
    scope,
    "export_signed_audit_packet",
    {
      auditorName: "QA Auditor",
      format: "both",
      expectedVersion: stateBefore.version,
    },
    async () => false
  );
  assert.equal(declined.cancelled, true);

  // Irreversible export rejects stale expectedVersion safely
  const staleRes = await runAction(registry, scope, "export_signed_audit_packet", {
    auditorName: "QA Auditor",
    format: "both",
    expectedVersion: 1,
  });
  assert.equal(staleRes.ok, false);
  assert.match(staleRes.reason, /stale workspace version/i);

  // Valid irreversible export succeeds with deterministic SHA-256 digest
  const state = await runAction(registry, scope, "get_workspace_state", {});
  const exported = await runAction(registry, scope, "export_signed_audit_packet", {
    auditorName: "QA Auditor",
    format: "both",
    notes: "Automated test verification",
    expectedVersion: state.version,
  });
  assert.equal(exported.ok, true);
  assert.match(exported.packetId, /^TM-AUD-[A-F0-9]{10}$/);
  assert.match(exported.payloadSha256, /^[a-f0-9]{64}$/);
});

test("4. Peer auditor audit_html_compliance detects missing SEO/WCAG/OpenGraph/Security tags and scores own pages 100/100", async () => {
  const badReport = auditHtmlCompliance(SAMPLE_NONCONFORMANT_HTML, { targetLabel: "Broken Demo HTML" });
  assert.equal(badReport.ok, true);
  assert.ok(badReport.score < 35, `Expected low score on broken HTML, got ${badReport.score}`);

  const failedIds = new Set(badReport.findings.filter((f) => f.status === "fail").map((f) => f.id));
  assert.ok(failedIds.has("seo_title"));
  assert.ok(failedIds.has("seo_meta_description"));
  assert.ok(failedIds.has("wcag_html_lang"));
  assert.ok(failedIds.has("wcag_img_alt"));
  assert.ok(failedIds.has("wcag_input_labels"));
  assert.ok(failedIds.has("og_title"));
  assert.ok(failedIds.has("sec_no_inline_handlers"));
  assert.ok(failedIds.has("sec_no_mixed_scripts"));
  assert.ok(failedIds.has("sec_safe_target_blank"));

  // Both TrustMesh index.html AND peer-auditor/index.html should score 100/100!
  const mainHtml = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const mainHtmlReport = auditHtmlCompliance(mainHtml, { targetLabel: "TrustMesh Ops Desk index.html" });
  assert.equal(mainHtmlReport.score, 100, `Main index.html failed checks: ${JSON.stringify(mainHtmlReport.fixes)}`);

  const peerHtml = fs.readFileSync(path.join(PEER_DIR, "index.html"), "utf8");
  const peerHtmlReport = auditHtmlCompliance(peerHtml, { targetLabel: "Peer Auditor index.html" });
  assert.equal(peerHtmlReport.score, 100, `Peer index.html failed checks: ${JSON.stringify(peerHtmlReport.fixes)}`);

  // Register and invoke peer site-actions cleanly through official ActionRegistry
  const peerRegistry = new ActionRegistry();
  const peerScope = { base: "http://127.0.0.1:8080/peer-auditor", network: "web_compliance_peer" };
  registerPeerActions({ register: (def) => peerRegistry.register(peerScope, def) });

  const peerRef = `${peerScope.base}/${encodeURIComponent(peerScope.network)}#audit_html_compliance`;
  const refusalPlan = peerRegistry.prepare({ kind: "action", action: peerRef, arguments: {} });
  const [refusalReceipt] = await peerRegistry.execute(refusalPlan, async () => true, "peer-refusal");
  assert.equal(refusalReceipt.status, "succeeded");
  assert.equal(refusalReceipt.result.ok, false);

  const validPlan = peerRegistry.prepare({ kind: "action", action: peerRef, arguments: { useSampleDefault: true } });
  const [validReceipt] = await peerRegistry.execute(validPlan, async () => true, "peer-sample");
  assert.equal(validReceipt.status, "succeeded");
  assert.equal(validReceipt.result.ok, true);
  assert.equal(validReceipt.result.totalChecks, 14);
});

test("5. All relative file references in main & peer manifests and bridge manifests resolve to existing files on disk", () => {
  const checkManifestFiles = (baseDir, manifestRel) => {
    const manifestPath = path.join(baseDir, manifestRel);
    assert.ok(fs.existsSync(manifestPath), `Missing manifest: ${manifestPath}`);
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));

    for (const net of manifest.networks || []) {
      if (net.hocon && !/^https?:\/\//i.test(net.hocon)) {
        const resolved = path.resolve(path.dirname(manifestPath), net.hocon);
        assert.ok(fs.existsSync(resolved), `Missing hocon file referenced in ${manifestRel}: ${net.hocon} -> ${resolved}`);
      }
    }
    if (manifest.actions?.module) {
      const modPath = path.resolve(path.dirname(manifestPath), manifest.actions.module);
      assert.ok(fs.existsSync(modPath), `Missing actions.module in ${manifestRel}: ${manifest.actions.module} -> ${modPath}`);
    }
    if (manifest.actions?.bridge) {
      const bridgePath = path.resolve(path.dirname(manifestPath), manifest.actions.bridge);
      assert.ok(fs.existsSync(bridgePath), `Missing actions.bridge in ${manifestRel}: ${manifest.actions.bridge} -> ${bridgePath}`);
    }
  };

  checkManifestFiles(ROOT, "agent-manifest.json");
  checkManifestFiles(ROOT, "bridge/agent-manifest.json");
  checkManifestFiles(PEER_DIR, "agent-manifest.json");
  checkManifestFiles(PEER_DIR, "bridge/agent-manifest.json");
});

test("6. Live HTTP end-to-end inspection verifies 100/100 conformance with CORS for both main site and peer site", async () => {
  const mime = {
    ".json": "application/json; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".svg": "image/svg+xml",
  };

  const server = http.createServer((req, res) => {
    const reqPath = decodeURIComponent((req.url || "/").split("?")[0]);
    const safeRel = reqPath.replace(/^\/+/, "");
    let fullPath = path.join(ROOT, safeRel);
    if (fs.existsSync(fullPath) && fs.statSync(fullPath).isDirectory()) {
      fullPath = path.join(fullPath, "index.html");
    }
    if (!fullPath.startsWith(ROOT) || !fs.existsSync(fullPath)) {
      res.writeHead(404, { "Access-Control-Allow-Origin": "*" });
      res.end("Not found");
      return;
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, {
      "Content-Type": mime[ext] || "application/octet-stream",
      "Access-Control-Allow-Origin": "*",
    });
    fs.createReadStream(fullPath).pipe(res);
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/`;

  try {
    const mainLive = await inspectLiveAgenticSite(baseUrl);
    assert.equal(mainLive.score, 100, `Live main site failed: ${JSON.stringify(mainLive.fixes)}`);
    assert.equal(mainLive.conformant, true);

    const peerLive = await inspectLiveAgenticSite(`${baseUrl}peer-auditor/`);
    assert.equal(peerLive.score, 100, `Live peer site failed: ${JSON.stringify(peerLive.fixes)}`);
    assert.equal(peerLive.conformant, true);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("7. Standalone reconciliation & raw JSON inspector edge cases", () => {
  const dupRecon = reconcileOrdersAndPayouts(
    [{ orderId: "O-1", customer: "Test", channel: "Stripe", expectedNet: 100 }],
    [
      { payoutId: "P-1", orderId: "O-1", channel: "Stripe", payoutAmount: 100 },
      { payoutId: "P-2", orderId: "O-1", channel: "Stripe", payoutAmount: 100 },
    ]
  );
  assert.equal(dupRecon.summary.duplicatePayoutCount, 1);
  assert.equal(dupRecon.summary.netVariance, 100);

  assert.throws(() => inspectRawJsonText("{bad json"), /Invalid JSON/i);
});

test("8. GitHub Pages .nojekyll, bridge origins, and subpath (/trustmesh-agentic-web/) live HTTP readiness", async () => {
  // .nojekyll must exist at repo root so GitHub Pages never strips .well-known/
  assert.ok(fs.existsSync(path.join(ROOT, ".nojekyll")), "Missing .nojekyll at repo root — GitHub Pages would strip .well-known/!");
  assert.ok(fs.existsSync(path.join(ROOT, ".well-known", "agent-manifest.json")));
  assert.ok(fs.existsSync(path.join(PEER_DIR, ".well-known", "agent-manifest.json")));

  // Bridge caller allowlists must include GitHub Pages origin and local dev origins
  for (const bridgeFile of ["bridge/bridge-actions.js", "peer-auditor/bridge/bridge-actions.js"]) {
    const src = fs.readFileSync(path.join(ROOT, bridgeFile), "utf8");
    assert.ok(src.includes("https://truongnguyen217011-ai.github.io"), `${bridgeFile} missing GitHub Pages origin`);
    assert.ok(src.includes("http://127.0.0.1:8080"), `${bridgeFile} missing 127.0.0.1:8080`);
    assert.ok(src.includes("http://localhost:8080"), `${bridgeFile} missing localhost:8080`);
  }

  // HTML files must not use root-relative /... asset paths that break under GitHub Pages subpaths
  for (const htmlFile of ["index.html", "peer-auditor/index.html", "bridge/action-bridge.html", "peer-auditor/bridge/action-bridge.html"]) {
    const html = fs.readFileSync(path.join(ROOT, htmlFile), "utf8");
    assert.equal(/\b(?:src|href)\s*=\s*["']\/(?!\/)/.test(html), false, `${htmlFile} contains a root-relative /... URL that breaks under subpaths`);
  }

  // Simulate GitHub Pages subpath hosting at /trustmesh-agentic-web/
  const subpathPrefix = "/trustmesh-agentic-web";
  const server = http.createServer((req, res) => {
    const reqPath = decodeURIComponent((req.url || "/").split("?")[0]);
    if (!reqPath.startsWith(`${subpathPrefix}/`) && reqPath !== subpathPrefix) {
      res.writeHead(404, { "Access-Control-Allow-Origin": "*" });
      res.end("Subpath 404");
      return;
    }
    const rel = reqPath.slice(subpathPrefix.length).replace(/^\/+/, "");
    let fullPath = path.join(ROOT, rel);
    if (fs.existsSync(fullPath) && fs.statSync(fullPath).isDirectory()) {
      fullPath = path.join(fullPath, "index.html");
    }
    if (!fullPath.startsWith(ROOT) || !fs.existsSync(fullPath)) {
      res.writeHead(404, { "Access-Control-Allow-Origin": "*" });
      res.end("Not found");
      return;
    }
    res.writeHead(200, { "Access-Control-Allow-Origin": "*" });
    fs.createReadStream(fullPath).pipe(res);
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const subpathBase = `http://127.0.0.1:${port}${subpathPrefix}/`;

  try {
    const mainSub = await inspectLiveAgenticSite(subpathBase);
    assert.equal(mainSub.score, 100, `Subpath main failed: ${JSON.stringify(mainSub.fixes)}`);
    assert.equal(mainSub.passedCount, 12);

    const peerSub = await inspectLiveAgenticSite(`${subpathBase}peer-auditor/`);
    assert.equal(peerSub.score, 100, `Subpath peer failed: ${JSON.stringify(peerSub.fixes)}`);
    assert.equal(peerSub.passedCount, 12);

    // Pasting /.well-known/agent-manifest.json or ?query#hash normalizes cleanly
    const wellKnownPasted = await inspectLiveAgenticSite(`${subpathBase}.well-known/agent-manifest.json?ref=judge#top`);
    assert.equal(wellKnownPasted.score, 100);
    assert.equal(wellKnownPasted.targetUrl, subpathBase);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("9. Security, XSS neutralization, CSV prototype-pollution guard, and BYOK non-leakage", async () => {
  // XSS payloads in untrusted remote manifest / report fields must be escaped
  const xssPayload = `<img src=x onerror="alert('xss')">'`;
  assert.equal(escapeHtml(xssPayload), "&lt;img src=x onerror=&quot;alert(&#39;xss&#39;)&quot;&gt;&#39;");

  const maliciousSpecHtml = renderSpecReportHtml({
    specProfile: xssPayload,
    targetUrl: `https://evil.example/${xssPayload}`,
    score: "100<script>alert(1)</script>",
    maxScore: 100,
    grade: `<script>alert(2)</script>`,
    conformant: false,
    summary: {
      brand: xssPayload,
      frontMan: `<svg onload=alert(3)>`,
      internalAgents: [xssPayload],
    },
    checks: [
      {
        status: `pass" onclick="alert(4)`,
        title: xssPayload,
        category: xssPayload,
        earned: "10<script>",
        weight: 10,
        message: xssPayload,
        fix: xssPayload,
      },
    ],
  });
  assert.equal(maliciousSpecHtml.includes("<script>"), false);
  assert.equal(maliciousSpecHtml.includes("<img "), false);
  assert.equal(maliciousSpecHtml.includes("<svg "), false);
  assert.equal(maliciousSpecHtml.includes(`onclick="alert`), false);
  assert.ok(maliciousSpecHtml.includes("check-fail"), "Tampered status must coerce to safe 'fail'");

  const maliciousPeerHtml = renderReportHtml({
    targetLabel: xssPayload,
    passedCount: 1,
    totalChecks: 14,
    score: 10,
    grade: xssPayload,
    auditedAt: new Date().toISOString(),
    categories: { [xssPayload]: { earned: 1, total: 10, percent: "50;background:url(javascript:alert(1))" } },
    findings: [{ status: `" onmouseover="alert(1)`, category: xssPayload, title: xssPayload, earned: 0, weight: 8, message: xssPayload, fix: xssPayload }],
  });
  assert.equal(maliciousPeerHtml.includes("<img "), false);
  assert.equal(maliciousPeerHtml.includes("onmouseover="), false);
  assert.equal(maliciousPeerHtml.includes("javascript:"), false);

  // CSV parser blocks prototype pollution and supports RFC-4180 quoted commas
  const csv = [
    `orderId,customer,__proto__,constructor,expectedNet`,
    `ORD-1,"Acme, Inc.",polluted,polluted,199.50`,
  ].join("\n");
  const parsedRows = parseCsvRecords(csv);
  assert.equal(parsedRows.length, 1);
  assert.equal(parsedRows[0].customer, "Acme, Inc.");
  assert.equal(parsedRows[0].expectedNet, 199.5);
  assert.equal(Object.hasOwn(parsedRows[0], "__proto__"), false);
  assert.equal(Object.hasOwn(parsedRows[0], "constructor"), false);
  assert.equal(({}).polluted, undefined);

  // Malformed / null order rows must not crash reconcileOrdersAndPayouts
  const safeRecon = reconcileOrdersAndPayouts(
    [null, {}, { orderId: "ORD-1", expectedNet: 50 }],
    [{ payoutId: "PO-1", orderId: "ORD-1", payoutAmount: 50 }]
  );
  assert.equal(safeRecon.summary.totalOrders, 1);
  assert.equal(safeRecon.summary.matchedCount, 1);
  assert.equal(safeRecon.summary.discrepancyCount, 0);

  // Reject unsafe javascript:/data: artifact schemes in remote manifests
  let fetchedUnsafe = false;
  const fakeFetch = async (url) => {
    if (!/^https?:\/\//i.test(url)) {
      fetchedUnsafe = true;
      throw new Error("Unsafe scheme reached fetch!");
    }
    if (url.endsWith("agent-manifest.json")) {
      return {
        ok: true,
        status: 200,
        headers: new Headers({ "access-control-allow-origin": "*" }),
        text: async () => JSON.stringify({
          brand: "Malicious Peer",
          networks: [{ name: "bad", front_man: "f", hocon: "javascript:alert(1)" }],
          actions: { version: 1, module: "data:text/javascript,alert(1)", bridge: "javascript:void(0)", agentTools: ["a"] },
        }),
      };
    }
    return { ok: false, status: 404, headers: new Headers(), text: async () => "" };
  };
  const unsafeReport = await inspectLiveAgenticSite("https://untrusted.example/", { fetchImpl: fakeFetch });
  assert.equal(fetchedUnsafe, false, "Validator must never pass non-http(s) URLs to fetch");
  assert.equal(unsafeReport.conformant, false);

  // Exported audit packet never leaks BYOK credentials and escapes Markdown pipe cells
  const packet = await buildSignedAuditPacket({
    state: {
      datasetLabel: "Local Test",
      reconciliation: {
        summary: { totalOrders: 1, totalPayouts: 0, matchedCount: 0, discrepancyCount: 1, missingPayoutCount: 1, amountMismatchCount: 0, duplicatePayoutCount: 0, orphanPayoutCount: 0, totalExpectedNet: 10, totalSettled: 0, netVariance: -10 },
        discrepancies: [{ type: "missing_payout", orderId: "ORD|1", payoutId: null, expectedNet: 10, actualPayout: 0, variance: -10, reason: "Pipe | break\nline" }],
      },
      lastInspection: null,
      lastPeerAudit: null,
    },
    auditorName: "Security QA",
  });
  assert.equal(packet.jsonContent.includes("byokKey"), false);
  assert.equal(packet.jsonContent.includes("otk_"), false);
  assert.ok(packet.markdownContent.includes("ORD\\|1"), "Markdown pipes must be escaped");
});

test("10. Live mounted nsDeploy DOM (implicit <label><input> + aria-labeled #ns-input) scores 100/100 on 14 compliance checks", () => {
  const simulatedNsDeployDom = `
    <div id="agent-app" data-nsdeploy-ui="">
      <label><span>API key <span aria-hidden="true">*</span></span><input id="ns-key" type="password" autocomplete="off" placeholder="Paste your API key" required aria-required="true"></label>
      <label>Setup name (optional) <input id="ns-profile-name" placeholder="Local model"></label>
      <label><span id="ns-model-label">Model (optional)</span> <input id="ns-model" placeholder="Uses this site's model"></label>
      <label>Provider URL (optional) <input id="ns-router" placeholder="Uses the configured default"></label>
      <input id="ns-input" class="ns-input" placeholder="Type a request…" aria-label="Ask TrustMesh Ops Desk multi-agent assistant" />
    </div>
  `;

  for (const relPath of ["index.html", "peer-auditor/index.html"]) {
    const rawHtml = fs.readFileSync(path.join(ROOT, relPath), "utf8");
    const mountedHtml = rawHtml.replace('<div id="agent-app">', simulatedNsDeployDom + '<div id="agent-app-orig">');
    const report = auditHtmlCompliance(mountedHtml, { targetLabel: `Mounted ${relPath}` });
    assert.equal(report.score, 100, `Mounted ${relPath} dropped below 100: ${JSON.stringify(report.fixes)}`);
    assert.equal(report.passedCount, 14);
  }

  // Ensure genuinely unlabeled input outside <label> still fails wcag_input_labels
  const badInputHtml = `<!doctype html><html lang="en"><head><title>Valid Page Title Here</title></head><body><main><h1>Hi</h1><input type="text" id="orphan"></main></body></html>`;
  const badRes = auditHtmlCompliance(badInputHtml);
  const labelCheck = badRes.findings.find((f) => f.id === "wcag_input_labels");
  assert.equal(labelCheck.status, "fail");
});
