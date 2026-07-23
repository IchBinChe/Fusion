import { describe, expect, it } from "vitest";
import { GITHUB_PM_PLUGIN_ID, hasPatOverride, resolveGithubPmSettings } from "../settings.js";

describe("resolveGithubPmSettings", () => {
  it("defaults confirmWrites to true (fail-closed write gate) on empty settings", () => {
    expect(resolveGithubPmSettings({})).toEqual({
      defaultRepo: undefined,
      selectedRepo: undefined,
      patOverride: undefined,
      confirmWrites: true,
    });
  });

  it("trims string fields and only disables confirmWrites when explicitly false", () => {
    const resolved = resolveGithubPmSettings({
      defaultRepo: "  octocat/hello-world  ",
      selectedRepo: "octocat/spoon-knife",
      patOverride: " ghp_example ",
      confirmWrites: false,
    });
    expect(resolved).toEqual({
      defaultRepo: "octocat/hello-world",
      selectedRepo: "octocat/spoon-knife",
      patOverride: "ghp_example",
      confirmWrites: false,
    });
  });

  it("never throws on malformed/corrupt input and falls back to safe defaults", () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const malformed = { defaultRepo: 42, confirmWrites: "false", patOverride: null } as any;
    expect(() => resolveGithubPmSettings(malformed)).not.toThrow();
    const resolved = resolveGithubPmSettings(malformed);
    expect(resolved.defaultRepo).toBeUndefined();
    expect(resolved.patOverride).toBeUndefined();
    // Only a literal boolean `false` disables the write gate; a truthy non-boolean string does not.
    expect(resolved.confirmWrites).toBe(true);
  });

  it("hasPatOverride reflects whether a trimmed PAT override is configured", () => {
    expect(hasPatOverride({})).toBe(false);
    expect(hasPatOverride({ patOverride: "   " })).toBe(false);
    expect(hasPatOverride({ patOverride: "ghp_example" })).toBe(true);
  });

  it("exposes a stable plugin id used by routes/settings wiring", () => {
    expect(GITHUB_PM_PLUGIN_ID).toBe("fusion-plugin-github-pm");
  });
});
