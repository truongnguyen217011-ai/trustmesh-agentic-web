// Bridge-shared read-only actions for TrustMesh Ops Desk.
import { inspectLiveAgenticSite, SPEC_PROFILE_VERSION } from "../validator/agentic-spec-validator.js";

class TrustMeshBridgeActions {
  static CALLERS = [
    "https://truongnguyen217011-ai.github.io",
    "http://127.0.0.1:8080",
    "http://localhost:8080",
  ];

  static registerActions(actions) {
    actions.register({
      name: "inspect_agentic_website",
      description: "Inspect any public Open Agentic Website URL against Cognizant MVP Profile 0.3's 12 conformance checks.",
      effect: "read",
      availability: "bridge",
      callerOrigins: TrustMeshBridgeActions.CALLERS,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["target"],
        properties: {
          target: {
            type: "string",
            maxLength: 500,
            description: "Public http(s) URL of an Open Agentic Website.",
          },
        },
      },
      execute: async (args) => {
        const report = await inspectLiveAgenticSite(args.target);
        return { ok: true, specProfile: SPEC_PROFILE_VERSION, report };
      },
    });
  }
}

export const registerActions = TrustMeshBridgeActions.registerActions;
