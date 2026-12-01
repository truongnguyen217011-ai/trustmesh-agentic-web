// Registers TrustMesh Ops Desk's 5 schema-validated site actions with the nsDeploy runtime.
// Matches agent-manifest.json -> actions.agentTools:
//   get_workspace_state (read)
//   load_demo_financial_case (write)
//   run_financial_reconciliation (write)
//   inspect_agentic_website (read)
//   export_signed_audit_packet (irreversible — requires explicit visitor confirmation!)

import { workspace, DEMO_FINANCIAL_CASES } from "./app.js";

export class TrustMeshSiteActions {
  static registerActions(actions) {
    actions.register(TrustMeshSiteActions.getWorkspaceStateAction());
    actions.register(TrustMeshSiteActions.loadDemoFinancialCaseAction());
    actions.register(TrustMeshSiteActions.runFinancialReconciliationAction());
    actions.register(TrustMeshSiteActions.inspectAgenticWebsiteAction());
    actions.register(TrustMeshSiteActions.exportSignedAuditPacketAction());
  }

  static getWorkspaceStateAction() {
    return {
      name: "get_workspace_state",
      description: "Read the current TrustMesh Ops Desk state: loaded Orders vs Payouts dataset counts, latest reconciliation scorecard and exceptions, last inspected Agentic Website conformance report, peer connection status, and current workspace version.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => ({ ok: true, ...workspace.getState() }),
    };
  }

  static loadDemoFinancialCaseAction() {
    return {
      name: "load_demo_financial_case",
      description: "Load a realistic dirty e-commerce Orders vs Payouts settlement dataset locally into the TrustMesh UI workbench (zero server upload). Choose 'ecommerce_q4_dirty' (default) or 'saas_stripe_clean_edge'.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          caseId: {
            type: "string",
            enum: Object.keys(DEMO_FINANCIAL_CASES),
            description: "Demo dataset identifier.",
          },
        },
      },
      execute: (args = {}) => workspace.loadDemoFinancialCase(args.caseId || "ecommerce_q4_dirty"),
    };
  }

  static runFinancialReconciliationAction() {
    return {
      name: "run_financial_reconciliation",
      description: "Execute 100% browser-local financial reconciliation on the currently loaded Orders vs Payouts dataset, flagging missing payouts, exact amount mismatches, duplicate payouts, and orphan payouts, and updating the live UI scorecard.",
      effect: "write",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => workspace.runFinancialReconciliation(),
    };
  }

  static inspectAgenticWebsiteAction() {
    return {
      name: "inspect_agentic_website",
      description: "Audit any public Open Agentic Website URL (or 'self', 'peer', or pasted rawJson) against all 12 Cognizant MVP Profile 0.3 conformance checks and return a 0-100 score, grade, and prioritized fix list.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          target: {
            type: "string",
            maxLength: 500,
            description: "Public http(s) URL of an Open Agentic Website, 'self' for this site, or 'peer' for TrustMesh Web Compliance Peer.",
          },
          rawJson: {
            type: "string",
            maxLength: 200000,
            description: "Optional raw JSON text of an agent-manifest.json or Neuro SAN network definition to validate offline.",
          },
        },
      },
      execute: (args = {}) => workspace.inspectAgenticWebsite({
        target: args.target || "self",
        rawJson: args.rawJson || "",
      }),
    };
  }

  static exportSignedAuditPacketAction() {
    return {
      name: "export_signed_audit_packet",
      description: "Irreversible trust-boundary action: after explicit visitor confirmation, generate and download a SHA-256 signed JSON and/or Markdown compliance audit packet covering current financial reconciliation, spec conformance, and peer audit findings. Call website_get_workspace_state first to read expectedVersion.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["auditorName", "format", "expectedVersion"],
        properties: {
          auditorName: {
            type: "string",
            minLength: 1,
            maxLength: 80,
            description: "Name of the auditor or operator signing the compliance export.",
          },
          format: {
            type: "string",
            enum: ["json", "markdown", "both"],
            description: "Bundle format to generate and download.",
          },
          notes: {
            type: "string",
            maxLength: 300,
            description: "Optional audit notes attached to the signed packet.",
          },
          expectedVersion: {
            type: "integer",
            minimum: 1,
            description: "Current workspace version returned by website_get_workspace_state.",
          },
        },
      },
      execute: (args = {}) => workspace.exportSignedAuditPacket(args),
    };
  }
}

export const registerActions = TrustMeshSiteActions.registerActions;
