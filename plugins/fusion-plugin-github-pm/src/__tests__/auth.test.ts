import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveGitHubAuth, type CommandResult, type GithubAuthResolution } from "../auth.js";

function okUserResponse(scopesHeader: string | null): Response {
  return {
    ok: true,
    status: 200,
    headers: { get: (name: string) => (name.toLowerCase() === "x-oauth-scopes" ? scopesHeader : null) },
  } as unknown as Response;
}

function statusResponse(status: number): Response {
  return { ok: false, status, headers: { get: () => null } } as unknown as Response;
}

function ghResult(stdout: string, exitCode: number | null = 0): CommandResult {
  return { stdout, stderr: "", exitCode };
}

describe("resolveGitHubAuth", () => {
  const consoleSpies = [
    vi.spyOn(console, "log").mockImplementation(() => {}),
    vi.spyOn(console, "info").mockImplementation(() => {}),
    vi.spyOn(console, "warn").mockImplementation(() => {}),
    vi.spyOn(console, "error").mockImplementation(() => {}),
  ];

  afterEach(() => {
    for (const spy of consoleSpies) spy.mockClear();
  });

  it("PAT override wins over env and gh, even when both are also present", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(okUserResponse("repo, read:org"));
    const runCommand = vi.fn().mockResolvedValue(ghResult("gh-token"));
    const resolution = await resolveGitHubAuth(
      { patOverride: "pat-token" },
      { env: { GITHUB_TOKEN: "env-token" }, fetchImpl, runCommand },
    );
    expect(resolution).toEqual({ status: "ok", token: "pat-token", source: "pat_override", scopes: ["repo", "read:org"] });
    expect(runCommand).not.toHaveBeenCalled();
    expect(fetchImpl).toHaveBeenCalledWith(
      "https://api.github.com/user",
      expect.objectContaining({ headers: expect.objectContaining({ Authorization: "Bearer pat-token" }) }),
    );
  });

  it("falls back to GITHUB_TOKEN env when no PAT override is configured", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(okUserResponse("repo"));
    const runCommand = vi.fn().mockResolvedValue(ghResult("gh-token"));
    const resolution = await resolveGitHubAuth({}, { env: { GITHUB_TOKEN: " env-token " }, fetchImpl, runCommand });
    expect(resolution).toEqual({ status: "ok", token: "env-token", source: "env", scopes: ["repo"] });
    expect(runCommand).not.toHaveBeenCalled();
  });

  it("falls back to `gh auth token` when neither PAT override nor GITHUB_TOKEN are set", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(okUserResponse("repo"));
    const runCommand = vi.fn().mockResolvedValue(ghResult("gh-cli-token\n"));
    const resolution = await resolveGitHubAuth({}, { env: {}, fetchImpl, runCommand });
    expect(resolution).toEqual({ status: "ok", token: "gh-cli-token", source: "gh_cli", scopes: ["repo"] });
    expect(runCommand).toHaveBeenCalledWith("gh", ["auth", "token"]);
  });

  it("resolves to not_authenticated when no source produces a token", async () => {
    const fetchImpl = vi.fn();
    const runCommand = vi.fn().mockResolvedValue(ghResult("", 1));
    const resolution = await resolveGitHubAuth({}, { env: {}, fetchImpl, runCommand });
    expect(resolution).toEqual({ status: "not_authenticated" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("resolves to not_authenticated when gh is not installed (command runner reports a failure exit)", async () => {
    const runCommand = vi.fn().mockResolvedValue({ stdout: "", stderr: "command not found: gh", exitCode: 127 } satisfies CommandResult);
    const resolution = await resolveGitHubAuth({}, { env: {}, runCommand });
    expect(resolution).toEqual({ status: "not_authenticated" });
  });

  it("reports auth_error for a broken/rejected token without returning the token itself", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(statusResponse(401));
    const resolution = await resolveGitHubAuth({ patOverride: "bad-token" }, { fetchImpl });
    expect(resolution).toEqual({ status: "auth_error", source: "pat_override" });
    expect("token" in resolution).toBe(false);
  });

  it("reports auth_error for a 403 response", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(statusResponse(403));
    const resolution = await resolveGitHubAuth({ patOverride: "bad-token" }, { fetchImpl });
    expect(resolution.status).toBe("auth_error");
  });

  it("reports network_error when the /user call throws, without returning the token", async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new TypeError("fetch failed"));
    const resolution = await resolveGitHubAuth({ patOverride: "unverifiable-token" }, { fetchImpl });
    expect(resolution).toEqual({ status: "network_error", source: "pat_override" });
    expect("token" in resolution).toBe(false);
  });

  it("reports network_error for an unexpected non-auth failure status (e.g. 500)", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(statusResponse(500));
    const resolution = await resolveGitHubAuth({ patOverride: "some-token" }, { fetchImpl });
    expect(resolution).toEqual({ status: "network_error", source: "pat_override" });
  });

  it("reports scopes_unavailable when /user succeeds but the X-OAuth-Scopes header is absent (e.g. fine-grained PAT)", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(okUserResponse(null));
    const resolution = await resolveGitHubAuth({ patOverride: "fine-grained-token" }, { fetchImpl });
    expect(resolution).toEqual({ status: "scopes_unavailable", token: "fine-grained-token", source: "pat_override" });
  });

  it("makes exactly one GET /user call and never an extra repo/issue-listing probe", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(okUserResponse("repo"));
    await resolveGitHubAuth({ patOverride: "pat-token" }, { fetchImpl });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("never lets a resolved token reach console output or a failure-state returned object, across every scenario", async () => {
    const secretToken = "super-secret-token-value";
    const scenarios: Array<() => Promise<GithubAuthResolution>> = [
      () => resolveGitHubAuth({ patOverride: secretToken }, { fetchImpl: vi.fn().mockResolvedValue(statusResponse(401)) }),
      () => resolveGitHubAuth({ patOverride: secretToken }, { fetchImpl: vi.fn().mockRejectedValue(new Error("boom")) }),
      () => resolveGitHubAuth({ patOverride: secretToken }, { fetchImpl: vi.fn().mockResolvedValue(okUserResponse("repo")) }),
      () => resolveGitHubAuth({}, { env: { GITHUB_TOKEN: secretToken }, fetchImpl: vi.fn().mockResolvedValue(okUserResponse(null)) }),
      () => resolveGitHubAuth({}, { env: {}, runCommand: vi.fn().mockResolvedValue(ghResult("", 1)) }),
    ];

    const results: GithubAuthResolution[] = [];
    for (const run of scenarios) results.push(await run());

    for (const call of [...consoleSpies.flatMap((spy) => spy.mock.calls)]) {
      expect(JSON.stringify(call)).not.toContain(secretToken);
    }
    for (const result of results) {
      if (result.status === "auth_error" || result.status === "network_error" || result.status === "not_authenticated") {
        expect(JSON.stringify(result)).not.toContain(secretToken);
      }
    }
  });
});
