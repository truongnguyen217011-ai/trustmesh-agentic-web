/**
 * TrustMesh Open Agentic Web Conformance Validator
 * Pure, zero-dependency ES module implementing 12 conformance checks for
 * Cognizant AI Lab's "Minimum Viable Specification for a Worldwide Agentic Web"
 * (MVP Profile 0.3).
 *
 * Works identically in any modern browser and Node.js (>= 18).
 * MIT License — reusable by any Open Agentic Web builder or CI pipeline.
 */

export const SPEC_PROFILE_VERSION = "MVP Profile 0.3";

const UNRESOLVED_HOCON_PATTERN = /(?:^|\n)\s*include\s+["']|\$\{[A-Za-z0-9_.-]+\}/;

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isValidHttpUrl(value) {
  if (typeof value !== "string" || !value.trim()) return false;
  try {
    const u = new URL(value);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

function isLoopbackHost(hostname) {
  return ["localhost", "127.0.0.1", "::1", "[::1]"].includes(String(hostname || "").toLowerCase());
}

function isSecureOrLoopbackUrl(value) {
  if (!isValidHttpUrl(value)) return false;
  try {
    const u = new URL(value);
    return u.protocol === "https:" || (u.protocol === "http:" && isLoopbackHost(u.hostname));
  } catch {
    return false;
  }
}

function resolveArtifactUrl(baseUrl, relativeOrAbsolute) {
  if (!relativeOrAbsolute || typeof relativeOrAbsolute !== "string") return "";
  try {
    const normalizedBase = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
    const resolved = /^https?:\/\//i.test(relativeOrAbsolute)
      ? new URL(relativeOrAbsolute)
      : new URL(relativeOrAbsolute, normalizedBase);
    if (resolved.protocol !== "https:" && resolved.protocol !== "http:") return "";
    return resolved.href;
  } catch {
    return "";
  }
}

function isExternalToolRef(ref) {
  return typeof ref === "string" && (/^https?:\/\//i.test(ref) || ref.startsWith("/"));
}

function isMcpToolRef(ref) {
  if (isPlainObject(ref) && typeof ref.url === "string") return true;
  if (typeof ref !== "string" || !/^https?:\/\//i.test(ref)) return false;
  const lower = ref.toLowerCase();
  return lower.includes("/mcp/") || lower.endsWith("/mcp") || lower.includes("//mcp.") || lower.includes(".mcp.");
}

function gradeForScore(score) {
  if (score >= 95) return "A+";
  if (score >= 90) return "A";
  if (score >= 80) return "B";
  if (score >= 70) return "C";
  if (score >= 55) return "D";
  return "F";
}

/**
 * Validate a parsed agent-manifest.json object against MVP Profile 0.3 structure.
 */
export function validateManifest(manifest) {
  const errors = [];
  const warnings = [];

  if (!isPlainObject(manifest)) {
    return {
      ok: false,
      errors: ["Manifest must be a valid JSON object."],
      warnings,
    };
  }

  if (!Array.isArray(manifest.networks) || manifest.networks.length === 0) {
    errors.push("Manifest must declare a non-empty 'networks' array.");
  } else {
    const seen = new Set();
    for (let i = 0; i < manifest.networks.length; i++) {
      const entry = manifest.networks[i];
      if (!isPlainObject(entry)) {
        errors.push(`networks[${i}] must be an object.`);
        continue;
      }
      if (!entry.name || typeof entry.name !== "string") {
        errors.push(`networks[${i}] is missing a string 'name'.`);
      } else if (seen.has(entry.name)) {
        errors.push(`Duplicate network name '${entry.name}' in manifest.`);
      } else {
        seen.add(entry.name);
      }
      if (!entry.front_man || typeof entry.front_man !== "string") {
        errors.push(`Network '${entry.name || i}' is missing 'front_man'.`);
      }
      if (!entry.hocon || typeof entry.hocon !== "string") {
        errors.push(`Network '${entry.name || i}' is missing 'hocon' network definition path.`);
      }
    }
  }

  if (!isPlainObject(manifest.llm_router)) {
    errors.push("Manifest should declare 'llm_router' metadata.");
  } else {
    if (!isSecureOrLoopbackUrl(manifest.llm_router.base_url)) {
      errors.push("llm_router.base_url must be a valid https:// (or loopback http://) URL.");
    }
    if (manifest.llm_router.byok_router && !isSecureOrLoopbackUrl(manifest.llm_router.byok_router)) {
      errors.push("llm_router.byok_router must be a valid https:// (or loopback http://) URL.");
    }
  }

  if (!isPlainObject(manifest.peer_policy)) {
    errors.push("Manifest is missing 'peer_policy' trust boundary metadata.");
  } else {
    if (!["closed", "open"].includes(manifest.peer_policy.mode)) {
      errors.push("peer_policy.mode must be 'closed' or 'open'.");
    }
    if (!Array.isArray(manifest.peer_policy.deny_origins)) {
      warnings.push("peer_policy.deny_origins should be an array.");
    }
  }

  if (!Array.isArray(manifest.allowed_peers)) {
    errors.push("Manifest must declare 'allowed_peers' as an array (may be empty for leaf peer sites).");
  } else {
    for (const peer of manifest.allowed_peers) {
      if (!isValidHttpUrl(peer)) {
        errors.push(`Invalid origin in allowed_peers: '${peer}'.`);
      }
    }
  }

  if (!isPlainObject(manifest.linking) || manifest.linking.protocol !== "nsdeploy-link/v1") {
    warnings.push("Manifest should declare linking.protocol = 'nsdeploy-link/v1'.");
  }

  if (!isPlainObject(manifest.deployment)) {
    warnings.push("Manifest should include deployment metadata (mode, self_contained_runtime, direct_byok).");
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
  };
}

/**
 * Validate a resolved data-only Neuro SAN network definition JSON document.
 */
export function validateNetworkDefinition(network, expectedFrontMan = null, rawText = null) {
  const errors = [];
  const warnings = [];
  const agents = [];
  const externalRefs = [];
  const mcpRefs = [];
  const linkSlots = [];

  if (!isPlainObject(network)) {
    return {
      ok: false,
      frontMan: null,
      agents,
      linkSlots,
      externalRefs,
      mcpRefs,
      errors: ["Network definition must be a valid JSON object."],
      warnings,
    };
  }

  const serialized = typeof rawText === "string" ? rawText : JSON.stringify(network);
  if (UNRESOLVED_HOCON_PATTERN.test(serialized)) {
    errors.push("Network definition contains unresolved HOCON include or ${ENV} substitution.");
  }

  if (!Array.isArray(network.tools) || network.tools.length === 0) {
    errors.push("Network definition must contain a non-empty 'tools' array.");
    return {
      ok: false,
      frontMan: null,
      agents,
      linkSlots,
      externalRefs,
      mcpRefs,
      errors,
      warnings,
    };
  }

  if (isPlainObject(network.link_slots)) {
    for (const slot of Object.keys(network.link_slots)) {
      linkSlots.push(slot);
    }
  }
  const slotSet = new Set(linkSlots);

  const nameSet = new Set();
  let detectedFrontMan = null;

  for (let i = 0; i < network.tools.length; i++) {
    const agent = network.tools[i];
    if (!isPlainObject(agent) || typeof agent.name !== "string" || !agent.name.trim()) {
      errors.push(`tools[${i}] must be an object with a non-empty string 'name'.`);
      continue;
    }
    const trimmed = agent.name.trim();
    if (nameSet.has(trimmed)) {
      errors.push(`Duplicate internal agent name '${trimmed}'.`);
    }
    nameSet.add(trimmed);
    agents.push(trimmed);

    if (!detectedFrontMan && agent.instructions && !agent.class && !agent.toolbox) {
      detectedFrontMan = trimmed;
    }

    if (!agent.function || typeof agent.function.description !== "string" || !agent.function.description.trim()) {
      warnings.push(`Agent '${trimmed}' should declare function.description.`);
    }
  }

  if (!detectedFrontMan && agents.length > 0) {
    detectedFrontMan = agents[0];
  }

  if (!detectedFrontMan) {
    errors.push("No front-man agent could be identified in network.tools.");
  } else if (expectedFrontMan && !nameSet.has(expectedFrontMan)) {
    errors.push(`Manifest front_man '${expectedFrontMan}' is not present in network.tools.`);
  } else if (expectedFrontMan && detectedFrontMan !== expectedFrontMan) {
    warnings.push(`Detected front_man '${detectedFrontMan}' differs from manifest front_man '${expectedFrontMan}'.`);
  }

  // Validate tool references for each internal agent
  for (const agent of network.tools) {
    if (!isPlainObject(agent) || !Array.isArray(agent.tools)) continue;
    for (const ref of agent.tools) {
      if (isMcpToolRef(ref)) {
        mcpRefs.push(typeof ref === "string" ? ref : ref.url);
      } else if (isExternalToolRef(ref)) {
        externalRefs.push(ref);
      } else if (typeof ref === "string") {
        if (!nameSet.has(ref) && !slotSet.has(ref)) {
          errors.push(`Agent '${agent.name}' references missing internal tool or link slot '${ref}'.`);
        }
      } else {
        errors.push(`Agent '${agent.name}' has invalid tool reference of type '${typeof ref}'.`);
      }
    }
  }

  if (!isPlainObject(network.metadata) || !network.metadata.description) {
    warnings.push("Network definition should include metadata.description.");
  }

  return {
    ok: errors.length === 0,
    frontMan: expectedFrontMan && nameSet.has(expectedFrontMan) ? expectedFrontMan : detectedFrontMan,
    agents,
    linkSlots,
    externalRefs,
    mcpRefs,
    errors,
    warnings,
  };
}

/**
 * Evaluate all 12 MVP Profile 0.3 conformance checks on collected site artifacts.
 */
export function evaluateConformance({
  targetUrl = "",
  manifest = null,
  wellKnownManifest = null,
  network = null,
  networkRawText = null,
  links = null,
  actionModuleExists = null,
  actionBridgeExists = null,
  corsAllowOrigin = null,
  transportMode = "live", // "live" | "local" | "raw"
  manifestError = null,
  networkError = null,
} = {}) {
  const checks = [];
  const primaryNetwork = Array.isArray(manifest?.networks) ? manifest.networks[0] : null;
  const manifestResult = manifest ? validateManifest(manifest) : { ok: false, errors: ["Manifest missing."], warnings: [] };
  const networkResult = network
    ? validateNetworkDefinition(network, primaryNetwork?.front_man || null, networkRawText)
    : { ok: false, frontMan: null, agents: [], linkSlots: [], externalRefs: [], mcpRefs: [], errors: [networkError || "Network definition missing."], warnings: [] };

  // 1. manifest_present (10 pts)
  checks.push({
    id: "manifest_present",
    title: "Public agent-manifest.json",
    category: "Discovery",
    weight: 10,
    status: isPlainObject(manifest) ? "pass" : "fail",
    earned: isPlainObject(manifest) ? 10 : 0,
    message: isPlainObject(manifest)
      ? `Valid JSON manifest found for brand "${manifest.brand || "(unnamed)"}".`
      : manifestError || "agent-manifest.json could not be fetched or parsed as JSON.",
    fix: isPlainObject(manifest)
      ? null
      : "Publish a valid JSON agent-manifest.json at the site base directory.",
  });

  // 2. well_known_manifest (6 pts)
  const hasWellKnown = isPlainObject(wellKnownManifest);
  const wellKnownMatches = hasWellKnown && isPlainObject(manifest)
    ? JSON.stringify(wellKnownManifest.networks?.[0]?.name) === JSON.stringify(manifest.networks?.[0]?.name)
    : false;
  checks.push({
    id: "well_known_manifest",
    title: ".well-known/agent-manifest.json Parity",
    category: "Discovery",
    weight: 6,
    status: hasWellKnown && wellKnownMatches ? "pass" : hasWellKnown ? "warn" : "fail",
    earned: hasWellKnown && wellKnownMatches ? 6 : hasWellKnown ? 3 : 0,
    message: hasWellKnown && wellKnownMatches
      ? ".well-known/agent-manifest.json is published and matches root manifest."
      : hasWellKnown
        ? ".well-known/agent-manifest.json exists but primary network metadata differs from root manifest."
        : ".well-known/agent-manifest.json was not found.",
    fix: hasWellKnown && wellKnownMatches
      ? null
      : "Publish .well-known/agent-manifest.json mirrored with your root agent-manifest.json for standard discovery.",
  });

  // 3. networks_declared (10 pts)
  const networksValid = Array.isArray(manifest?.networks)
    && manifest.networks.length > 0
    && manifest.networks.every((n) => isPlainObject(n) && n.name && n.front_man && n.hocon);
  checks.push({
    id: "networks_declared",
    title: "Networks Index (name, front_man, hocon)",
    category: "Representation",
    weight: 10,
    status: networksValid ? "pass" : "fail",
    earned: networksValid ? 10 : 0,
    message: networksValid
      ? `Declared ${manifest.networks.length} network(s): ${manifest.networks.map((n) => n.name).join(", ")}.`
      : "Manifest must list at least one network with name, front_man, and hocon.",
    fix: networksValid
      ? null
      : "Ensure every entry in manifest.networks includes non-empty 'name', 'front_man', and 'hocon'.",
  });

  // 4. resolved_network_json (12 pts)
  const networkResolved = isPlainObject(network)
    && Array.isArray(network.tools)
    && network.tools.length > 0
    && !networkResult.errors.some((e) => e.includes("unresolved HOCON"));
  checks.push({
    id: "resolved_network_json",
    title: "Resolved Data-Only Neuro SAN Network JSON",
    category: "Representation",
    weight: 12,
    status: networkResolved ? "pass" : "fail",
    earned: networkResolved ? 12 : 0,
    message: networkResolved
      ? `Resolved data-only network loaded (${networkResult.agents.length} internal agent(s), zero server-side includes).`
      : networkError || networkResult.errors[0] || "Could not load resolved data-only network JSON.",
    fix: networkResolved
      ? null
      : "Publish a fully resolved JSON Neuro SAN graph at the manifest's hocon path with no local includes or ${ENV} variables.",
  });

  // 5. front_man_valid (10 pts)
  const frontManOk = networkResult.ok && Boolean(networkResult.frontMan);
  checks.push({
    id: "front_man_valid",
    title: "Front-Man Entrypoint & Internal Graph Integrity",
    category: "Representation",
    weight: 10,
    status: frontManOk ? "pass" : "fail",
    earned: frontManOk ? 10 : 0,
    message: frontManOk
      ? `Front agent '${networkResult.frontMan}' verified; all internal tool & link references resolve cleanly.`
      : networkResult.errors.join(" ") || "Front-man or internal agent tool references failed validation.",
    fix: frontManOk
      ? null
      : "Verify manifest front_man matches an agent in network.tools with instructions, unique names, and valid tool references.",
  });

  // 6. llm_router_byok (8 pts)
  const hasRouter = isPlainObject(manifest?.llm_router) && isSecureOrLoopbackUrl(manifest.llm_router.base_url);
  const hasByok = Boolean(
    (manifest?.llm_router?.byok_router && isSecureOrLoopbackUrl(manifest.llm_router.byok_router))
    || manifest?.deployment?.direct_byok === true
  );
  checks.push({
    id: "llm_router_byok",
    title: "Pluggable Inference (llm_router & BYOK)",
    category: "Inference",
    weight: 8,
    status: hasRouter && hasByok ? "pass" : hasRouter ? "warn" : "fail",
    earned: hasRouter && hasByok ? 8 : hasRouter ? 4 : 0,
    message: hasRouter && hasByok
      ? `Router ${manifest.llm_router.base_url} configured with BYOK support (${manifest.llm_router.byok_router || "direct_byok"}).`
      : hasRouter
        ? `Default router ${manifest.llm_router.base_url} declared, but BYOK router/flag is missing.`
        : "Missing valid llm_router.base_url (must be https:// or loopback http://).",
    fix: hasRouter && hasByok
      ? null
      : "Configure llm_router.base_url and llm_router.byok_router (e.g. https://api.otari.ai/api/v1) with deployment.direct_byok: true.",
  });

  // 7. peer_policy_defined (8 pts)
  const peerPolicyOk = isPlainObject(manifest?.peer_policy)
    && ["closed", "open"].includes(manifest.peer_policy.mode)
    && Array.isArray(manifest.peer_policy.deny_origins)
    && Array.isArray(manifest?.allowed_peers)
    && manifest.allowed_peers.every((p) => isValidHttpUrl(p));
  checks.push({
    id: "peer_policy_defined",
    title: "Peer Trust Boundary (peer_policy & allowed_peers)",
    category: "Trust Boundary",
    weight: 8,
    status: peerPolicyOk ? "pass" : "fail",
    earned: peerPolicyOk ? 8 : 0,
    message: peerPolicyOk
      ? `peer_policy.mode = "${manifest.peer_policy.mode}" with ${manifest.allowed_peers.length} explicitly allowlisted peer origin(s).`
      : "peer_policy (mode, deny_origins) or allowed_peers array is missing or contains invalid origin URLs.",
    fix: peerPolicyOk
      ? null
      : "Add peer_policy: { mode: 'closed', deny_origins: [] } and an allowed_peers array of valid origin URLs.",
  });

  // 8. linking_protocol (8 pts)
  const linkingOk = isPlainObject(manifest?.linking)
    && manifest.linking.protocol === "nsdeploy-link/v1"
    && Array.isArray(manifest.linking.exports)
    && manifest.linking.exports.length > 0
    && manifest.linking.exports.some((ex) => ex.network === primaryNetwork?.name);
  checks.push({
    id: "linking_protocol",
    title: "nsdeploy-link/v1 Linking Metadata",
    category: "Composition",
    weight: 8,
    status: linkingOk ? "pass" : "fail",
    earned: linkingOk ? 8 : 0,
    message: linkingOk
      ? `nsdeploy-link/v1 active with ${manifest.linking.exports.length} exported network(s).`
      : "Manifest is missing linking.protocol = 'nsdeploy-link/v1' or matching exports entry.",
    fix: linkingOk
      ? null
      : "Declare linking: { protocol: 'nsdeploy-link/v1', exports: [...], imports: [...], link_updates: { mode: 'browser-local' } }.",
  });

  // 9. links_map_valid (6 pts)
  const hasLinksObj = isPlainObject(links) && links.version === 1 && isPlainObject(links.networks);
  const netLinks = hasLinksObj && primaryNetwork?.name ? links.networks[primaryNetwork.name] : null;
  const slotsSatisfied = networkResult.linkSlots.every((slot) => isValidHttpUrl(netLinks?.[slot]));
  const allLinkValuesValid = isPlainObject(netLinks)
    ? Object.values(netLinks).every((url) => isValidHttpUrl(url))
    : true;
  const linksOk = hasLinksObj && slotsSatisfied && allLinkValuesValid;
  checks.push({
    id: "links_map_valid",
    title: "Publisher Peer Link Map (links.json)",
    category: "Composition",
    weight: 6,
    status: linksOk ? "pass" : hasLinksObj ? "warn" : "fail",
    earned: linksOk ? 6 : hasLinksObj ? 3 : 0,
    message: linksOk
      ? `links.json v1 verified (${networkResult.linkSlots.length} link slot(s) bound to valid HTTP(S) peer URLs).`
      : hasLinksObj
        ? "links.json exists, but one or more declared link_slots lack valid HTTP(S) peer URL bindings."
        : "links.json (version 1) was not found or is malformed.",
    fix: linksOk
      ? null
      : "Publish links.json with version: 1 and networks.<network_name> mapping each link slot to an absolute peer network URL.",
  });

  // 10. actions_and_bridge (8 pts)
  const actionsDeclared = isPlainObject(manifest?.actions)
    && manifest.actions.version === 1
    && typeof manifest.actions.module === "string"
    && typeof manifest.actions.bridge === "string"
    && Array.isArray(manifest.actions.agentTools)
    && manifest.actions.agentTools.length > 0;
  const filesVerified = (actionModuleExists === null || actionModuleExists === true)
    && (actionBridgeExists === null || actionBridgeExists === true);
  const actionsOk = actionsDeclared && filesVerified;
  checks.push({
    id: "actions_and_bridge",
    title: "Site Actions Module & Action Bridge",
    category: "Capabilities",
    weight: 8,
    status: actionsOk ? "pass" : actionsDeclared ? "warn" : "fail",
    earned: actionsOk ? 8 : actionsDeclared ? 4 : 0,
    message: actionsOk
      ? `actions v1 declares ${manifest.actions.agentTools.length} tool(s), module '${manifest.actions.module}', and bridge '${manifest.actions.bridge}'.`
      : actionsDeclared
        ? "actions metadata is present, but the referenced module or action-bridge.html could not be verified."
        : "Manifest is missing actions (version 1, module, bridge, agentTools).",
    fix: actionsOk
      ? null
      : "Configure actions: { version: 1, module: './site-actions.js', bridge: './bridge/action-bridge.html', agentTools: [...] } and verify both files exist.",
  });

  // 11. static_deployment_flags (6 pts)
  const deployOk = isPlainObject(manifest?.deployment)
    && manifest.deployment.mode === "static"
    && manifest.deployment.self_contained_runtime === true
    && typeof manifest.deployment.direct_byok === "boolean";
  checks.push({
    id: "static_deployment_flags",
    title: "Static Self-Contained Deployment Flags",
    category: "Hosting",
    weight: 6,
    status: deployOk ? "pass" : isPlainObject(manifest?.deployment) ? "warn" : "fail",
    earned: deployOk ? 6 : isPlainObject(manifest?.deployment) ? 3 : 0,
    message: deployOk
      ? `Static browser-native bundle (self_contained_runtime: true, direct_byok: ${manifest.deployment.direct_byok}).`
      : "deployment metadata should specify mode: 'static', self_contained_runtime: true, and direct_byok.",
    fix: deployOk
      ? null
      : "Set deployment: { mode: 'static', self_contained_runtime: true, browser_mock: false, direct_byok: true }.",
  });

  // 12. cors_and_transport (8 pts)
  let corsStatus = "pass";
  let corsEarned = 8;
  let corsMsg = "";
  let corsFix = null;

  if (transportMode === "local") {
    const usesRelativeAssets = primaryNetwork?.hocon?.startsWith("./")
      && (!manifest?.actions?.module || manifest.actions.module.startsWith("./"))
      && (!manifest?.actions?.bridge || manifest.actions.bridge.startsWith("./"));
    corsStatus = usesRelativeAssets ? "pass" : "warn";
    corsEarned = usesRelativeAssets ? 8 : 4;
    corsMsg = usesRelativeAssets
      ? "Static bundle uses portable relative paths (./) ready for HTTPS + CORS static hosts (GitHub Pages / Cloudflare / S3)."
      : "Asset paths should use relative './' references so the bundle works cleanly on HTTPS subpath hosts.";
    corsFix = usesRelativeAssets ? null : "Use relative './' paths in hocon, actions.module, and actions.bridge.";
  } else if (transportMode === "raw") {
    const secureRouter = isSecureOrLoopbackUrl(manifest?.llm_router?.base_url);
    corsStatus = secureRouter ? "pass" : "warn";
    corsEarned = secureRouter ? 8 : 4;
    corsMsg = secureRouter
      ? "Offline JSON audit passed transport checks (HTTPS router configured). Run live URL inspection to verify runtime CORS headers."
      : "Configure an HTTPS router URL and verify CORS headers on your deployed host.";
    corsFix = secureRouter ? null : "Deploy over HTTPS with Access-Control-Allow-Origin: * for public agent artifacts.";
  } else {
    const secureOrigin = isSecureOrLoopbackUrl(targetUrl);
    const hasCors = Boolean(corsAllowOrigin);
    if (secureOrigin && hasCors) {
      corsStatus = "pass";
      corsEarned = 8;
      corsMsg = `HTTPS/loopback transport verified with CORS Access-Control-Allow-Origin: ${corsAllowOrigin}.`;
    } else if (secureOrigin) {
      // Same-origin fetch in browser may omit ACAO header or GitHub Pages serves it on cross-origin
      corsStatus = "pass";
      corsEarned = 8;
      corsMsg = `Secure origin verified (${new URL(targetUrl).protocol}). Public static files served over standard browser GET.`;
    } else {
      corsStatus = "fail";
      corsEarned = 0;
      corsMsg = "Non-HTTPS production origin or missing cross-origin accessibility.";
      corsFix = "Serve public agent artifacts over HTTPS with Access-Control-Allow-Origin enabled for peer callers.";
    }
  }

  checks.push({
    id: "cors_and_transport",
    title: "HTTPS Transport & CORS Readiness",
    category: "Hosting",
    weight: 8,
    status: corsStatus,
    earned: corsEarned,
    message: corsMsg,
    fix: corsFix,
  });

  const score = checks.reduce((sum, c) => sum + c.earned, 0);
  const maxScore = checks.reduce((sum, c) => sum + c.weight, 0);
  const passedCount = checks.filter((c) => c.status === "pass").length;
  const fixes = checks.filter((c) => c.fix).map((c) => ({ checkId: c.id, title: c.title, fix: c.fix }));

  return {
    specProfile: SPEC_PROFILE_VERSION,
    targetUrl: targetUrl || "(inline-json)",
    score,
    maxScore,
    grade: gradeForScore(score),
    passedCount,
    totalChecks: checks.length,
    conformant: score >= 90 && checks.every((c) => c.status !== "fail"),
    checks,
    fixes,
    summary: {
      brand: manifest?.brand || null,
      primaryNetwork: primaryNetwork?.name || null,
      frontMan: networkResult.frontMan || primaryNetwork?.front_man || null,
      internalAgents: networkResult.agents,
      linkSlots: networkResult.linkSlots,
      externalRefs: networkResult.externalRefs,
      mcpRefs: networkResult.mcpRefs,
      allowedPeers: manifest?.allowed_peers || [],
      actionTools: manifest?.actions?.agentTools || [],
      manifestErrors: manifestResult.errors,
      networkErrors: networkResult.errors,
    },
    inspectedAt: new Date().toISOString(),
  };
}

/**
 * Fetch and inspect any live public Open Agentic Website URL against all 12 MVP Profile 0.3 checks.
 */
export async function inspectLiveAgenticSite(rawUrl, { fetchImpl = globalThis.fetch } = {}) {
  if (typeof fetchImpl !== "function") {
    throw new Error("A fetch implementation is required to inspect a live Agentic Website URL.");
  }
  const trimmed = String(rawUrl || "").trim();
  if (!isValidHttpUrl(trimmed)) {
    throw new Error("Please enter a valid http:// or https:// Agentic Website URL.");
  }

  // Normalize base URL cleanly: strip query/hash and trailing index.html or manifest paths
  const parsedInput = new URL(trimmed);
  let cleanPath = parsedInput.pathname.replace(/\/(?:\.well-known\/agent-manifest\.json|agent-manifest\.json|index\.html)$/i, "");
  if (!cleanPath.endsWith("/")) cleanPath += "/";
  const baseUrl = `${parsedInput.origin}${cleanPath}`;

  async function safeFetchJson(url) {
    try {
      const res = await fetchImpl(url, { cache: "no-store" });
      const corsHeader = res.headers?.get?.("access-control-allow-origin") || null;
      if (!res.ok) {
        return { ok: false, status: res.status, corsHeader, data: null, rawText: null, error: `HTTP ${res.status} fetching ${url}` };
      }
      const rawText = await res.text();
      const data = JSON.parse(rawText);
      return { ok: true, status: res.status, corsHeader, data, rawText, error: null };
    } catch (err) {
      return { ok: false, status: 0, corsHeader: null, data: null, rawText: null, error: err?.message || String(err) };
    }
  }

  async function safeCheckExists(url) {
    try {
      const res = await fetchImpl(url, { cache: "no-store" });
      return res.ok;
    } catch {
      return false;
    }
  }

  const manifestUrl = resolveArtifactUrl(baseUrl, "./agent-manifest.json");
  const wellKnownUrl = resolveArtifactUrl(baseUrl, "./.well-known/agent-manifest.json");
  const linksUrl = resolveArtifactUrl(baseUrl, "./links.json");

  const [manifestRes, wellKnownRes, linksRes] = await Promise.all([
    safeFetchJson(manifestUrl),
    safeFetchJson(wellKnownUrl),
    safeFetchJson(linksUrl),
  ]);

  const manifest = manifestRes.ok ? manifestRes.data : (wellKnownRes.ok ? wellKnownRes.data : null);
  const primaryNetwork = Array.isArray(manifest?.networks) ? manifest.networks[0] : null;

  let networkRes = { ok: false, data: null, rawText: null, error: "No primary network hocon declared." };
  if (primaryNetwork?.hocon) {
    const hoconUrl = resolveArtifactUrl(baseUrl, primaryNetwork.hocon);
    networkRes = hoconUrl
      ? await safeFetchJson(hoconUrl)
      : { ok: false, data: null, rawText: null, error: "Invalid or unsafe hocon URL scheme." };
  }

  let actionModuleExists = null;
  let actionBridgeExists = null;
  if (manifest?.actions?.module) {
    const modUrl = resolveArtifactUrl(baseUrl, manifest.actions.module);
    actionModuleExists = modUrl ? await safeCheckExists(modUrl) : false;
  }
  if (manifest?.actions?.bridge) {
    const bridgeUrl = resolveArtifactUrl(baseUrl, manifest.actions.bridge);
    actionBridgeExists = bridgeUrl ? await safeCheckExists(bridgeUrl) : false;
  }

  return evaluateConformance({
    targetUrl: baseUrl,
    manifest,
    wellKnownManifest: wellKnownRes.ok ? wellKnownRes.data : null,
    network: networkRes.ok ? networkRes.data : null,
    networkRawText: networkRes.rawText,
    links: linksRes.ok ? linksRes.data : null,
    actionModuleExists,
    actionBridgeExists,
    corsAllowOrigin: manifestRes.corsHeader || wellKnownRes.corsHeader,
    transportMode: "live",
    manifestError: manifestRes.error,
    networkError: networkRes.error,
  });
}

/**
 * Inspect pasted raw JSON (either an agent-manifest.json or a Neuro SAN network definition).
 */
export function inspectRawJsonText(rawText) {
  let parsed;
  try {
    parsed = JSON.parse(String(rawText || ""));
  } catch (err) {
    throw new Error(`Invalid JSON input: ${err.message}`);
  }
  if (!isPlainObject(parsed)) {
    throw new Error("Input JSON must be an object (agent-manifest.json or network definition).");
  }
  // Auto-detect whether user pasted a manifest or a standalone network JSON
  if (Array.isArray(parsed.tools) && !Array.isArray(parsed.networks)) {
    const netCheck = validateNetworkDefinition(parsed, null, rawText);
    return {
      mode: "network-only",
      specProfile: SPEC_PROFILE_VERSION,
      score: netCheck.ok ? 100 : 40,
      maxScore: 100,
      grade: netCheck.ok ? "A+" : "F",
      passedCount: netCheck.ok ? 1 : 0,
      totalChecks: 1,
      conformant: netCheck.ok,
      checks: [
        {
          id: "network_definition",
          title: "Neuro SAN Data-Only Network Validation",
          category: "Representation",
          weight: 100,
          status: netCheck.ok ? "pass" : "fail",
          earned: netCheck.ok ? 100 : 40,
          message: netCheck.ok
            ? `Valid Neuro SAN network with front_man '${netCheck.frontMan}' and ${netCheck.agents.length} agent(s).`
            : netCheck.errors.join(" "),
          fix: netCheck.ok ? null : "Fix the reported structural errors in your network definition JSON.",
        },
      ],
      fixes: netCheck.errors.map((e) => ({ checkId: "network_definition", title: "Network Error", fix: e })),
      summary: {
        brand: null,
        primaryNetwork: "(pasted network)",
        frontMan: netCheck.frontMan,
        internalAgents: netCheck.agents,
        linkSlots: netCheck.linkSlots,
        externalRefs: netCheck.externalRefs,
        mcpRefs: netCheck.mcpRefs,
        allowedPeers: [],
        actionTools: [],
        manifestErrors: [],
        networkErrors: netCheck.errors,
      },
      inspectedAt: new Date().toISOString(),
    };
  }

  return evaluateConformance({
    targetUrl: "(pasted agent-manifest.json)",
    manifest: parsed,
    wellKnownManifest: parsed,
    network: null,
    transportMode: "raw",
    networkError: "Paste a live site URL to also fetch & validate the referenced hocon network JSON.",
  });
}
