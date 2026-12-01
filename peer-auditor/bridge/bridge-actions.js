// Bridge actions shared by TrustMesh Web Compliance Peer with authorized caller origins.
import { auditHtmlCompliance, PEER_AUDITOR_INFO, SAMPLE_NONCONFORMANT_HTML } from "../compliance-engine.js";

class PeerBridgeActions {
  static CALLERS = [
    "https://truongnguyen217011-ai.github.io",
    "http://127.0.0.1:8080",
    "http://localhost:8080",
  ];

  static registerActions(actions) {
    actions.register({
      name: "audit_html_compliance",
      description: "Audit HTML markup for SEO, WCAG 2.1, OpenGraph, and client-side security compliance via the peer action bridge.",
      effect: "read",
      availability: "bridge",
      callerOrigins: PeerBridgeActions.CALLERS,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          html: {
            type: "string",
            maxLength: 200000,
            description: "HTML source to audit.",
          },
          targetLabel: {
            type: "string",
            maxLength: 160,
            description: "Label for the audited page.",
          },
          useSampleDefault: {
            type: "boolean",
            description: "Audit the peer's built-in sample HTML when true.",
          },
        },
      },
      execute: (args = {}) => {
        const html = typeof args.html === "string" && args.html.trim()
          ? args.html
          : (args.useSampleDefault ? SAMPLE_NONCONFORMANT_HTML : "");
        if (!html) {
          return { ok: false, reason: "Provide 'html' or set useSampleDefault: true.", field: "html" };
        }
        return auditHtmlCompliance(html, { targetLabel: args.targetLabel || "Caller-Submitted HTML" });
      },
    });

    actions.register({
      name: "get_peer_auditor_info",
      description: "Return TrustMesh Web Compliance Peer capabilities and trust boundary guarantees.",
      effect: "read",
      availability: "bridge",
      callerOrigins: PeerBridgeActions.CALLERS,
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => ({ ok: true, ...PEER_AUDITOR_INFO }),
    });
  }
}

export const registerActions = PeerBridgeActions.registerActions;
