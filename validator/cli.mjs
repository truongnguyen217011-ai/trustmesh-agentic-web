#!/usr/bin/env node
/**
 * TrustMesh Open Agentic Web Conformance CLI
 * Audit any local Agentic Website directory or live HTTPS URL against
 * Cognizant MVP Profile 0.3 (12 conformance checks).
 *
 * Usage:
 *   node validator/cli.mjs .
 *   node validator/cli.mjs ./peer-auditor
 *   node validator/cli.mjs https://truongnguyen217011-ai.github.io/trustmesh-agentic-web/
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { evaluateConformance, inspectLiveAgenticSite } from "./agentic-spec-validator.js";

function readJsonSafe(filePath) {
  if (!fs.existsSync(filePath)) {
    return { exists: false, data: null, rawText: null, error: `Missing file: ${filePath}` };
  }
  try {
    const rawText = fs.readFileSync(filePath, "utf8");
    return { exists: true, data: JSON.parse(rawText), rawText, error: null };
  } catch (err) {
    return { exists: true, data: null, rawText: null, error: `Invalid JSON in ${filePath}: ${err.message}` };
  }
}

export function auditLocalDirectory(dirPath) {
  const absDir = path.resolve(dirPath);
  const manifestRes = readJsonSafe(path.join(absDir, "agent-manifest.json"));
  const wellKnownRes = readJsonSafe(path.join(absDir, ".well-known", "agent-manifest.json"));
  const linksRes = readJsonSafe(path.join(absDir, "links.json"));

  const manifest = manifestRes.data || wellKnownRes.data;
  const primaryNetwork = Array.isArray(manifest?.networks) ? manifest.networks[0] : null;

  let networkRes = { exists: false, data: null, rawText: null, error: "No primary network hocon declared." };
  if (primaryNetwork?.hocon && !/^https?:\/\//i.test(primaryNetwork.hocon)) {
    networkRes = readJsonSafe(path.resolve(absDir, primaryNetwork.hocon));
  }

  const actionModuleExists = manifest?.actions?.module
    ? fs.existsSync(path.resolve(absDir, manifest.actions.module))
    : null;
  const actionBridgeExists = manifest?.actions?.bridge
    ? fs.existsSync(path.resolve(absDir, manifest.actions.bridge))
    : null;

  return evaluateConformance({
    targetUrl: absDir,
    manifest,
    wellKnownManifest: wellKnownRes.data,
    network: networkRes.data,
    networkRawText: networkRes.rawText,
    links: linksRes.data,
    actionModuleExists,
    actionBridgeExists,
    transportMode: "local",
    manifestError: manifestRes.error,
    networkError: networkRes.error,
  });
}

function printReport(report) {
  console.log(`\nTrustMesh Open Agentic Web Validator (${report.specProfile})`);
  console.log(`Target : ${report.targetUrl}`);
  console.log(`Score  : ${report.score}/${report.maxScore} (Grade ${report.grade}) — ${report.passedCount}/${report.totalChecks} passed`);
  console.log("─".repeat(76));
  for (const check of report.checks) {
    const icon = check.status === "pass" ? "PASS" : check.status === "warn" ? "WARN" : "FAIL";
    console.log(`[${icon}] (${String(check.earned).padStart(2, " ")}/${String(check.weight).padStart(2, " ")}) ${check.title}`);
    console.log(`       ${check.message}`);
    if (check.fix) {
      console.log(`       Fix: ${check.fix}`);
    }
  }
  console.log("─".repeat(76));
  console.log(report.conformant ? "RESULT: CONFORMANT (MVP Profile 0.3)\n" : "RESULT: NON-CONFORMANT — apply fixes above\n");
}

const isDirectCli = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectCli) {
  const target = process.argv[2] || ".";
  const jsonFlag = process.argv.includes("--json");
  try {
    const report = /^https?:\/\//i.test(target)
      ? await inspectLiveAgenticSite(target)
      : auditLocalDirectory(target);
    if (jsonFlag) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      printReport(report);
    }
    process.exit(report.conformant ? 0 : 1);
  } catch (err) {
    console.error(`Validator error: ${err.message}`);
    process.exit(2);
  }
}
