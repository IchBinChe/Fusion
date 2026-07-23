import { describe, expect, it } from "vitest";
import manifest from "../../manifest.json";
import plugin from "../index.js";

const expectedSettingKeys = ["defaultRepo", "selectedRepo", "patOverride", "confirmWrites"] as const;

describe("github-pm plugin manifest", () => {
  it("exports expected plugin id", () => {
    expect(plugin.manifest.id).toBe("fusion-plugin-github-pm");
  });

  it("keeps runtime manifest metadata aligned with manifest.json", () => {
    expect(plugin.manifest.id).toBe(manifest.id);
    expect(plugin.manifest.name).toBe(manifest.name);
    expect(plugin.manifest.version).toBe(manifest.version);
    expect(plugin.manifest.description).toBe(manifest.description);
    expect(plugin.manifest.author).toBe(manifest.author);
    expect(plugin.manifest.fusionVersion).toBe(manifest.fusionVersion);
  });

  it("keeps runtime settings schema aligned with manifest.json settings schema", () => {
    expect(plugin.manifest.settingsSchema).toEqual(manifest.settingsSchema);
  });

  it("includes the full step-1 settings schema", () => {
    expect(plugin.manifest.settingsSchema).toBeDefined();
    for (const key of expectedSettingKeys) {
      expect(plugin.manifest.settingsSchema).toHaveProperty(key);
    }
  });

  it("registers the dashboard view placeholder", () => {
    expect(plugin.dashboardViews).toEqual([
      {
        viewId: "github-pm",
        label: "GitHub PM",
        componentPath: "./dashboard-view",
        icon: "Github",
        placement: "primary",
        order: 40,
        description: "Browse and manage GitHub issues, discussions, Projects v2 boards, and labels/milestones.",
      },
    ]);
    expect(manifest.dashboardViews).toEqual(plugin.dashboardViews);
  });

  it("declares no routes or tools yet (step 1 is scaffold-only)", () => {
    expect(plugin.routes).toEqual([]);
    expect(plugin.tools).toEqual([]);
  });
});
