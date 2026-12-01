# TrustMesh — Open Agentic Operations & Spec Inspector Web

![TrustMesh Cover](./og-cover.png)

> **Entry for the Open Agentic Web Challenge (Cognizant AI Lab × MIT NANDA × Mozilla Otari × AWS)**
> A 100% static-hosted, browser-local **Dual Open Agentic Website Ecosystem** conforming to **Worldwide Agentic Web MVP Profile 0.3** — plus a **Reusable Open-Source MVP Profile 0.3 Spec Validator (ESM + Node.js CLI)** for the entire community.

### Live Open Agentic Websites (0 Bytes Uploaded · Works on GitHub Pages)
- **Main Caller Agentic Website (`TrustMesh Ops Desk`):** https://truongnguyen217011-ai.github.io/trustmesh-agentic-web/
- **Live Peer Agentic Website (`Web Compliance Peer`):** https://truongnguyen217011-ai.github.io/trustmesh-agentic-web/peer-auditor/
- **Public Manifests:**
  - Caller: `https://truongnguyen217011-ai.github.io/trustmesh-agentic-web/.well-known/agent-manifest.json`
  - Peer: `https://truongnguyen217011-ai.github.io/trustmesh-agentic-web/peer-auditor/.well-known/agent-manifest.json`

---

## Architecture & MVP Profile 0.3 Conformance

![TrustMesh Architecture](./architecture-diagram.png)

1. **Dual-Site Browser-Local Composition:**
   - **Caller Site (`TrustMesh Ops Desk`)** publishes a resolved 4-agent Neuro SAN data-only graph (`trustmesh_ops.network.json`) with `trustmesh_coordinator` (front agent) + `reconciliation_specialist` + `spec_conformance_specialist` + `peer_delegation_specialist`.
   - **Peer Site (`/peer-auditor/`)** publishes an independent 2-agent Neuro SAN graph (`web_compliance_peer.network.json`) exposing 14 deterministic SEO, WCAG 2.1, OpenGraph, and Security checks.
   - **Trust Boundary Enforcement:** Cross-site calls via `links.json` (`nsdeploy-link/v1`) enforce `peer_policy: closed`, explicit visitor origin consent, `sly_data: []` deny-by-default isolation, and router-only BYOK keys (Mozilla Otari / OpenAI / Gemini / OpenRouter).
2. **Three-Tier Typed Site Actions (`site-actions.js`):**
   - `read`: `get_workspace_state`, `inspect_agentic_website`
   - `write`: `load_demo_financial_case`, `run_financial_reconciliation` (cent-exact Orders vs. Payouts reconciliation)
   - `irreversible`: `export_signed_audit_packet` (user-owned confirmation dialog + SHA-256 signed JSON/Markdown compliance bundle)
3. **Instant Zero-Key Guided Demos + Full BYOK Chat:**
   - Judges and visitors can test every capability immediately with **1-Click Guided Demos** (no API key required) OR plug in their own **Mozilla Otari / OpenAI / Gemini / OpenRouter** key inside the embedded `nsDeploy` reference browser runtime.

---

## Reusable Community Tool: MVP Profile 0.3 Conformance Validator

Any Open Agentic Web builder can audit their local directory or live HTTPS URL in 1 second:

```bash
# Validate a local Agentic Website folder
node validator/cli.mjs .
node validator/cli.mjs ./peer-auditor

# Validate any live Open Agentic Website URL over HTTPS/CORS
node validator/cli.mjs https://truongnguyen217011-ai.github.io/trustmesh-agentic-web/

# Run full conformance, security, subpath & runtime verification suite (10/10 PASS)
node --test tests/conformance.test.mjs
```

You can also import `validator/agentic-spec-validator.js` directly as a zero-dependency ES module in your browser or Node.js CI workflow.
