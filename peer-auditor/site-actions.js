// Registers TrustMesh Web Compliance Peer's site actions with the nsDeploy runtime.
import { auditHtmlCompliance, PEER_AUDITOR_INFO, SAMPLE_NONCONFORMANT_HTML } from "./compliance-engine.js";

export class PeerSiteActions {
  static registerActions(actions) {
    actions.register(PeerSiteActions.auditHtmlAction());
    actions.register(PeerSiteActions.getInfoAction());
  }

  static auditHtmlAction() {
    return {
      name: "audit_html_compliance",
      description: "Run deterministic SEO, WCAG 2.1 accessibility, OpenGraph, and Security compliance checks on an HTML string (or sample page if useSampleDefault is true). Read-only and 100% browser-local.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          html: {
            type: "string",
            maxLength: 200000,
            description: "Raw HTML markup to audit.",
          },
          targetLabel: {
            type: "string",
            maxLength: 160,
            description: "Human-readable label or URL for the HTML document.",
          },
          useSampleDefault: {
            type: "boolean",
            description: "If true and no html string is provided, audit the peer's built-in non-conformant demo HTML.",
          },
        },
      },
      execute: PeerSiteActions.auditHtml,
    };
  }

  static auditHtml(args = {}) {
    const html = typeof args.html === "string" && args.html.trim()
      ? args.html
      : (args.useSampleDefault ? SAMPLE_NONCONFORMANT_HTML : "");
    if (!html) {
      return {
        ok: false,
        reason: "Provide a non-empty 'html' string or set useSampleDefault: true.",
        field: "html",
      };
    }
    const label = args.targetLabel || (args.useSampleDefault ? "Built-in Non-Conformant Sample HTML" : "Caller-Supplied HTML");
    const report = auditHtmlCompliance(html, { targetLabel: label });
    if (typeof window !== "undefined" && typeof window.__trustmeshPeerRenderReport === "function") {
      window.__trustmeshPeerRenderReport(report);
    }
    return report;
  }

  static getInfoAction() {
    return {
      name: "get_peer_auditor_info",
      description: "Return TrustMesh Web Compliance Peer metadata, supported audit categories, and trust boundary guarantees.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => ({ ok: true, ...PEER_AUDITOR_INFO }),
    };
  }
}

export const registerActions = PeerSiteActions.registerActions;
