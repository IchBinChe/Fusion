import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PluginContext } from "@fusion/plugin-sdk";
import {
  githubPmAddDiscussionCommentTool,
  githubPmCommentIssueTool,
  githubPmCreateDiscussionTool,
  githubPmCreateIssueTool,
  githubPmCreateLabelTool,
  githubPmCreateMilestoneTool,
  githubPmDeleteLabelTool,
  githubPmDeleteMilestoneTool,
  githubPmEditIssueTool,
  githubPmMarkDiscussionAnswerTool,
  githubPmSetIssueStateTool,
  githubPmSetMilestoneStateTool,
  githubPmStatusTool,
  githubPmTools,
  githubPmUpdateLabelTool,
  githubPmUpdateMilestoneTool,
} from "../tools.js";
import { SELECTED_REPO_SETTING_ID } from "../repo-config.js";

// FNXC:GithubPmIssues 2026-07-24-05:20: same deterministic gh-CLI suppression as issue-write-routes.test.ts.
vi.mock("@fusion/core", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@fusion/core")>();
  return { ...actual, isGhAvailable: () => false, isGhAuthenticated: () => false, runGhAsync: vi.fn() };
});

const originalGithubToken = process.env.GITHUB_TOKEN;

beforeEach(() => {
  delete process.env.GITHUB_TOKEN;
});

afterEach(() => {
  if (originalGithubToken === undefined) delete process.env.GITHUB_TOKEN;
  else process.env.GITHUB_TOKEN = originalGithubToken;
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function ctx(settings: Record<string, unknown> = {}): PluginContext {
  return {
    pluginId: "fusion-plugin-github-pm",
    settings,
    logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    emitEvent: vi.fn(),
    taskStore: {},
  } as unknown as PluginContext;
}

describe("github-pm plugin tools", () => {
  it("registers the status tool plus the FUSI-014 write tools, the KB-002 label tools, and the KB-003 milestone tools", () => {
    expect(githubPmTools.map((tool) => tool.name)).toEqual([
      "github_pm_status",
      "github_pm_create_issue",
      "github_pm_edit_issue",
      "github_pm_comment_issue",
      "github_pm_set_issue_state",
      "github_pm_create_label",
      "github_pm_update_label",
      "github_pm_delete_label",
      "github_pm_create_milestone",
      "github_pm_update_milestone",
      "github_pm_set_milestone_state",
      "github_pm_delete_milestone",
      "github_pm_add_discussion_comment",
      "github_pm_create_discussion",
      "github_pm_mark_discussion_answer",
    ]);
  });

  it("reports not configured with no settings", async () => {
    const result = await githubPmStatusTool.execute({}, ctx({}));
    expect(result.isError).toBeFalsy();
    expect(result.content[0].text).toContain("not configured");
    expect(result.details).toMatchObject({ configured: false });
  });

  it("reports configured without leaking the PAT value", async () => {
    const result = await githubPmStatusTool.execute({}, ctx({ personalAccessToken: "ghp_super_secret", defaultRepo: "acme/widgets" }));
    expect(result.content[0].text).toContain("configured");
    expect(result.content[0].text).not.toContain("ghp_super_secret");
    expect(JSON.stringify(result.details)).not.toContain("ghp_super_secret");
    expect(result.details).toMatchObject({ configured: true, defaultRepo: "acme/widgets" });
  });
});

/*
FNXC:GithubPmIssues 2026-07-24-05:20:
FUSI-014 write-tool tests: each performs its mutation against a mocked fetch and returns a
non-error result; an auth/permission error yields isError:true with a readable, token-free
message.
*/
describe("github-pm write tools (FUSI-014)", () => {
  // FUSI-017: confirmWrites explicitly OFF below to assert the exact FUSI-014 unconfirmed
  // behavior is preserved byte-for-byte when the gate is disabled.
  it("github_pm_create_issue performs the mutation and returns a non-error result (confirmWrites OFF)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ number: 9, title: "New", state: "open", html_url: "https://x" })));
    const result = await githubPmCreateIssueTool.execute({ repo: "acme/widgets", title: "New" }, ctx({ personalAccessToken: "ghp_token", confirmWrites: false }));
    expect(result.isError).toBeFalsy();
    expect(result.content[0].text).toContain("#9");
    vi.unstubAllGlobals();
  });

  it("github_pm_create_issue 400s (isError) on a missing title", async () => {
    const result = await githubPmCreateIssueTool.execute({ repo: "acme/widgets" }, ctx({ personalAccessToken: "ghp_token" }));
    expect(result.isError).toBe(true);
  });

  it("github_pm_edit_issue resolves the selected repo when omitted and returns the updated issue (confirmWrites OFF)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ number: 5, title: "Edited", state: "open", html_url: "https://x" })));
    const result = await githubPmEditIssueTool.execute({ number: 5, title: "Edited" }, ctx({ [SELECTED_REPO_SETTING_ID]: "acme/widgets", personalAccessToken: "ghp_token", confirmWrites: false }));
    expect(result.isError).toBeFalsy();
    expect(result.content[0].text).toContain("Edited");
    vi.unstubAllGlobals();
  });

  it("github_pm_comment_issue posts a comment (confirmWrites OFF)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ id: 1, user: { login: "octocat" }, body: "Hi" })));
    const result = await githubPmCommentIssueTool.execute({ repo: "acme/widgets", number: 5, body: "Hi" }, ctx({ personalAccessToken: "ghp_token", confirmWrites: false }));
    expect(result.isError).toBeFalsy();
    expect(result.content[0].text).toContain("Commented");
    vi.unstubAllGlobals();
  });

  it("github_pm_set_issue_state closes with a reason (confirmWrites OFF)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ number: 5, title: "X", state: "closed", html_url: "https://x" })));
    const result = await githubPmSetIssueStateTool.execute({ repo: "acme/widgets", number: 5, state: "closed", stateReason: "completed" }, ctx({ personalAccessToken: "ghp_token", confirmWrites: false }));
    expect(result.isError).toBeFalsy();
    expect(result.content[0].text).toContain("closed");
    vi.unstubAllGlobals();
  });

  it("an unauthenticated repo/token yields isError:true with an actionable message (confirmWrites OFF)", async () => {
    const result = await githubPmCreateIssueTool.execute({ repo: "acme/widgets", title: "X" }, ctx({ confirmWrites: false }));
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("not authenticated");
  });

  it("a mocked 403 permission error yields isError:true without leaking the token (confirmWrites OFF)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ message: "Resource not accessible by integration secret-tok" }, 403)));
    const result = await githubPmCreateIssueTool.execute({ repo: "acme/widgets", title: "X" }, ctx({ personalAccessToken: "secret-tok", confirmWrites: false }));
    expect(result.isError).toBe(true);
    expect(result.content[0].text).not.toContain("secret-tok");
    vi.unstubAllGlobals();
  });

  /*
  FNXC:GithubPmWriteGate 2026-07-24-06:20:
  FUSI-017: confirmWrites ON gates every one of the 4 write tools. Missing `confirmed` blocks
  with isError:true and ZERO fetch calls; confirmed:true lets the write proceed identically
  to the OFF-path tests above.
  */
  it("github_pm_create_issue: confirmWrites ON + missing confirmed → isError, zero fetch calls", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const result = await githubPmCreateIssueTool.execute({ repo: "acme/widgets", title: "New" }, ctx({ personalAccessToken: "ghp_token" }));
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("requires confirmation");
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("github_pm_create_issue: confirmWrites ON + confirmed:true → the write proceeds", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ number: 9, title: "New", state: "open", html_url: "https://x" })));
    const result = await githubPmCreateIssueTool.execute({ repo: "acme/widgets", title: "New", confirmed: true }, ctx({ personalAccessToken: "ghp_token" }));
    expect(result.isError).toBeFalsy();
    expect(result.content[0].text).toContain("#9");
    vi.unstubAllGlobals();
  });

  it("github_pm_edit_issue: confirmWrites ON + missing confirmed → isError, zero fetch calls", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const result = await githubPmEditIssueTool.execute({ number: 5, title: "Edited" }, ctx({ [SELECTED_REPO_SETTING_ID]: "acme/widgets", personalAccessToken: "ghp_token" }));
    expect(result.isError).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("github_pm_edit_issue: confirmWrites ON + confirmed:true → the write proceeds", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ number: 5, title: "Edited", state: "open", html_url: "https://x" })));
    const result = await githubPmEditIssueTool.execute({ number: 5, title: "Edited", confirmed: true }, ctx({ [SELECTED_REPO_SETTING_ID]: "acme/widgets", personalAccessToken: "ghp_token" }));
    expect(result.isError).toBeFalsy();
    expect(result.content[0].text).toContain("Edited");
    vi.unstubAllGlobals();
  });

  it("github_pm_comment_issue: confirmWrites ON + missing confirmed → isError, zero fetch calls", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const result = await githubPmCommentIssueTool.execute({ repo: "acme/widgets", number: 5, body: "Hi" }, ctx({ personalAccessToken: "ghp_token" }));
    expect(result.isError).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("github_pm_comment_issue: confirmWrites ON + confirmed:true → the write proceeds", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ id: 1, user: { login: "octocat" }, body: "Hi" })));
    const result = await githubPmCommentIssueTool.execute({ repo: "acme/widgets", number: 5, body: "Hi", confirmed: true }, ctx({ personalAccessToken: "ghp_token" }));
    expect(result.isError).toBeFalsy();
    expect(result.content[0].text).toContain("Commented");
    vi.unstubAllGlobals();
  });

  it("github_pm_set_issue_state: confirmWrites ON + missing confirmed → isError, zero fetch calls", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const result = await githubPmSetIssueStateTool.execute({ repo: "acme/widgets", number: 5, state: "closed", stateReason: "completed" }, ctx({ personalAccessToken: "ghp_token" }));
    expect(result.isError).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("github_pm_set_issue_state: confirmWrites ON + confirmed:true → the write proceeds", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ number: 5, title: "X", state: "closed", html_url: "https://x" })));
    const result = await githubPmSetIssueStateTool.execute({ repo: "acme/widgets", number: 5, state: "closed", stateReason: "completed", confirmed: true }, ctx({ personalAccessToken: "ghp_token" }));
    expect(result.isError).toBeFalsy();
    expect(result.content[0].text).toContain("closed");
    vi.unstubAllGlobals();
  });

  it("confirmWrites ON + confirmed:true never leaks the token, even on a mocked auth failure", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ message: "Resource not accessible by integration secret-tok" }, 403)));
    const result = await githubPmCreateIssueTool.execute({ repo: "acme/widgets", title: "X", confirmed: true }, ctx({ personalAccessToken: "secret-tok" }));
    expect(result.isError).toBe(true);
    expect(result.content[0].text).not.toContain("secret-tok");
    vi.unstubAllGlobals();
  });
});

/*
FNXC:GithubPmLabels 2026-07-24-10:40:
KB-002 label tool tests: each performs its mutation against a mocked fetch and returns a
non-error result; invalid args, an unconfirmed write (gate ON), and an auth/permission error
all yield isError:true with a readable, token-free message.
*/
describe("github-pm label tools (KB-002)", () => {
  it("github_pm_create_label performs the mutation and returns a non-error result (confirmWrites OFF)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ name: "bug", color: "d73a4a", description: "desc" })));
    const result = await githubPmCreateLabelTool.execute({ repo: "acme/widgets", name: "bug", color: "#D73A4A", description: "desc" }, ctx({ personalAccessToken: "ghp_token", confirmWrites: false }));
    expect(result.isError).toBeFalsy();
    expect(result.content[0].text).toContain("bug");
    vi.unstubAllGlobals();
  });

  it("github_pm_create_label is isError on a missing name/color", async () => {
    const result = await githubPmCreateLabelTool.execute({ repo: "acme/widgets", name: "bug" }, ctx({ personalAccessToken: "ghp_token" }));
    expect(result.isError).toBe(true);
  });

  it("github_pm_create_label is isError on an invalid color, with zero fetch calls", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const result = await githubPmCreateLabelTool.execute({ repo: "acme/widgets", name: "bug", color: "not-a-color", confirmed: true }, ctx({ personalAccessToken: "ghp_token" }));
    expect(result.isError).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("github_pm_create_label: confirmWrites ON + missing confirmed → isError, zero fetch calls", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const result = await githubPmCreateLabelTool.execute({ repo: "acme/widgets", name: "bug", color: "d73a4a" }, ctx({ personalAccessToken: "ghp_token" }));
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("requires confirmation");
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("github_pm_create_label: confirmWrites ON + confirmed:true → the write proceeds", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ name: "bug", color: "d73a4a", description: null })));
    const result = await githubPmCreateLabelTool.execute({ repo: "acme/widgets", name: "bug", color: "d73a4a", confirmed: true }, ctx({ personalAccessToken: "ghp_token" }));
    expect(result.isError).toBeFalsy();
    vi.unstubAllGlobals();
  });

  it("github_pm_update_label sends new_name on rename and resolves the selected repo when omitted (confirmWrites OFF)", async () => {
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      expect(JSON.parse(String(init?.body))).toEqual({ new_name: "bug-report" });
      return jsonResponse({ name: "bug-report", color: "d73a4a", description: null });
    });
    vi.stubGlobal("fetch", fetchMock);
    const result = await githubPmUpdateLabelTool.execute({ name: "bug", newName: "bug-report" }, ctx({ [SELECTED_REPO_SETTING_ID]: "acme/widgets", personalAccessToken: "ghp_token", confirmWrites: false }));
    expect(result.isError).toBeFalsy();
    expect(result.content[0].text).toContain("bug-report");
    vi.unstubAllGlobals();
  });

  it("github_pm_update_label is isError when no field is supplied", async () => {
    const result = await githubPmUpdateLabelTool.execute({ name: "bug" }, ctx({ personalAccessToken: "ghp_token" }));
    expect(result.isError).toBe(true);
  });

  it("github_pm_update_label: confirmWrites ON + missing confirmed → isError, zero fetch calls", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const result = await githubPmUpdateLabelTool.execute({ name: "bug", color: "d73a4a" }, ctx({ personalAccessToken: "ghp_token" }));
    expect(result.isError).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("github_pm_update_label: confirmWrites ON + confirmed:true → the write proceeds", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ name: "bug", color: "0075ca", description: null })));
    const result = await githubPmUpdateLabelTool.execute({ repo: "acme/widgets", name: "bug", color: "0075ca", confirmed: true }, ctx({ personalAccessToken: "ghp_token" }));
    expect(result.isError).toBeFalsy();
    vi.unstubAllGlobals();
  });

  it("github_pm_delete_label deletes and reports success (confirmWrites OFF)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 204 })));
    const result = await githubPmDeleteLabelTool.execute({ repo: "acme/widgets", name: "bug" }, ctx({ personalAccessToken: "ghp_token", confirmWrites: false }));
    expect(result.isError).toBeFalsy();
    expect(result.content[0].text).toContain("Deleted");
    vi.unstubAllGlobals();
  });

  it("github_pm_delete_label is isError on a missing name", async () => {
    const result = await githubPmDeleteLabelTool.execute({ repo: "acme/widgets" }, ctx({ personalAccessToken: "ghp_token" }));
    expect(result.isError).toBe(true);
  });

  it("github_pm_delete_label: confirmWrites ON + missing confirmed → isError, zero fetch calls", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const result = await githubPmDeleteLabelTool.execute({ repo: "acme/widgets", name: "bug" }, ctx({ personalAccessToken: "ghp_token" }));
    expect(result.isError).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("github_pm_delete_label: confirmWrites ON + confirmed:true → the write proceeds", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 204 })));
    const result = await githubPmDeleteLabelTool.execute({ repo: "acme/widgets", name: "bug", confirmed: true }, ctx({ personalAccessToken: "ghp_token" }));
    expect(result.isError).toBeFalsy();
    vi.unstubAllGlobals();
  });

  it("a mocked 403 permission error on a label tool yields isError:true without leaking the token", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ message: "Resource not accessible by integration secret-tok" }, 403)));
    const result = await githubPmCreateLabelTool.execute({ repo: "acme/widgets", name: "bug", color: "d73a4a" }, ctx({ personalAccessToken: "secret-tok", confirmWrites: false }));
    expect(result.isError).toBe(true);
    expect(result.content[0].text).not.toContain("secret-tok");
    vi.unstubAllGlobals();
  });
});

/*
FNXC:GithubPmMilestones 2026-07-25-01:10:
KB-003 milestone-tool tests: confirmation-gate + success/round-trip coverage mirroring the
issue write-tool tests above.
*/
describe("github-pm milestone tools (KB-003)", () => {
  it("github_pm_create_milestone performs the mutation and returns a non-error result (confirmWrites OFF)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ number: 3, title: "v3", state: "open", open_issues: 0, closed_issues: 0 })));
    const result = await githubPmCreateMilestoneTool.execute({ repo: "acme/widgets", title: "v3" }, ctx({ personalAccessToken: "ghp_token", confirmWrites: false }));
    expect(result.isError).toBeFalsy();
    expect(result.content[0].text).toContain("#3");
    vi.unstubAllGlobals();
  });

  it("github_pm_create_milestone 400s (isError) on a missing title", async () => {
    const result = await githubPmCreateMilestoneTool.execute({ repo: "acme/widgets" }, ctx({ personalAccessToken: "ghp_token" }));
    expect(result.isError).toBe(true);
  });

  it("github_pm_create_milestone: confirmWrites ON + missing confirmed → isError, zero fetch calls", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const result = await githubPmCreateMilestoneTool.execute({ repo: "acme/widgets", title: "v3" }, ctx({ personalAccessToken: "ghp_token" }));
    expect(result.isError).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("github_pm_create_milestone: confirmWrites ON + confirmed:true → the write proceeds", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ number: 3, title: "v3", state: "open", open_issues: 0, closed_issues: 0 })));
    const result = await githubPmCreateMilestoneTool.execute({ repo: "acme/widgets", title: "v3", confirmed: true }, ctx({ personalAccessToken: "ghp_token" }));
    expect(result.isError).toBeFalsy();
    vi.unstubAllGlobals();
  });

  it("github_pm_update_milestone can clear the due date (confirmWrites OFF)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ number: 3, title: "v3", state: "open", open_issues: 0, closed_issues: 0, due_on: null })));
    const result = await githubPmUpdateMilestoneTool.execute({ number: 3, dueOn: null }, ctx({ [SELECTED_REPO_SETTING_ID]: "acme/widgets", personalAccessToken: "ghp_token", confirmWrites: false }));
    expect(result.isError).toBeFalsy();
    vi.unstubAllGlobals();
  });

  it("github_pm_update_milestone 400s (isError) when no field is supplied", async () => {
    const result = await githubPmUpdateMilestoneTool.execute({ number: 3 }, ctx({ personalAccessToken: "ghp_token" }));
    expect(result.isError).toBe(true);
  });

  it("github_pm_update_milestone: confirmWrites ON + missing confirmed → isError, zero fetch calls", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const result = await githubPmUpdateMilestoneTool.execute({ number: 3, title: "v3" }, ctx({ [SELECTED_REPO_SETTING_ID]: "acme/widgets", personalAccessToken: "ghp_token" }));
    expect(result.isError).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("github_pm_set_milestone_state closes a milestone (confirmWrites OFF)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ number: 3, title: "v3", state: "closed", open_issues: 0, closed_issues: 2 })));
    const result = await githubPmSetMilestoneStateTool.execute({ repo: "acme/widgets", number: 3, state: "closed" }, ctx({ personalAccessToken: "ghp_token", confirmWrites: false }));
    expect(result.isError).toBeFalsy();
    expect(result.content[0].text).toContain("closed");
    vi.unstubAllGlobals();
  });

  it("github_pm_set_milestone_state: confirmWrites ON + missing confirmed → isError, zero fetch calls", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const result = await githubPmSetMilestoneStateTool.execute({ repo: "acme/widgets", number: 3, state: "closed" }, ctx({ personalAccessToken: "ghp_token" }));
    expect(result.isError).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("github_pm_set_milestone_state: confirmWrites ON + confirmed:true → the write proceeds", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ number: 3, title: "v3", state: "closed", open_issues: 0, closed_issues: 2 })));
    const result = await githubPmSetMilestoneStateTool.execute({ repo: "acme/widgets", number: 3, state: "closed", confirmed: true }, ctx({ personalAccessToken: "ghp_token" }));
    expect(result.isError).toBeFalsy();
    vi.unstubAllGlobals();
  });

  it("github_pm_delete_milestone tolerates a 204 with no body (confirmWrites OFF)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 204 })));
    const result = await githubPmDeleteMilestoneTool.execute({ repo: "acme/widgets", number: 3 }, ctx({ personalAccessToken: "ghp_token", confirmWrites: false }));
    expect(result.isError).toBeFalsy();
    expect(result.content[0].text).toContain("Deleted");
    vi.unstubAllGlobals();
  });

  it("github_pm_delete_milestone: confirmWrites ON + missing confirmed → isError, zero fetch calls", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const result = await githubPmDeleteMilestoneTool.execute({ repo: "acme/widgets", number: 3 }, ctx({ personalAccessToken: "ghp_token" }));
    expect(result.isError).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("github_pm_delete_milestone: confirmWrites ON + confirmed:true → the write proceeds", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 204 })));
    const result = await githubPmDeleteMilestoneTool.execute({ repo: "acme/widgets", number: 3, confirmed: true }, ctx({ personalAccessToken: "ghp_token" }));
    expect(result.isError).toBeFalsy();
    vi.unstubAllGlobals();
  });

  it("a mocked 403 permission error yields isError:true without leaking the token", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ message: "Resource not accessible by integration secret-tok" }, 403)));
    const result = await githubPmCreateMilestoneTool.execute({ repo: "acme/widgets", title: "v3", confirmed: true }, ctx({ personalAccessToken: "secret-tok" }));
    expect(result.isError).toBe(true);
    expect(result.content[0].text).not.toContain("secret-tok");
    vi.unstubAllGlobals();
  });
});

/*
FNXC:GithubPmDiscussions 2026-07-25-14:30:
KB-006 agent-tool tests: top-level vs reply parent-linkage, and the missing-repo/auth error
paths, mirroring the FUSI-014/KB-002/KB-003 write-tool test shape exactly.
*/
describe("github_pm_add_discussion_comment (KB-006)", () => {
  it("400s (isError) on a missing discussionId or empty body", async () => {
    const result = await githubPmAddDiscussionCommentTool.execute({ discussionId: "D_1" }, ctx({ personalAccessToken: "ghp_token", confirmWrites: false }));
    expect(result.isError).toBe(true);
  });

  it("posts a top-level comment (no replyToId sent) and reports a null replyToId", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({
      data: { addDiscussionComment: { comment: { id: "DC_9", body: "hello", upvoteCount: 0, author: { login: "octocat" }, createdAt: "2026-01-01T00:00:00Z", replyTo: null } } },
    }));
    vi.stubGlobal("fetch", fetchImpl);
    const result = await githubPmAddDiscussionCommentTool.execute(
      { repo: "acme/widgets", discussionId: "D_1", body: "hello", confirmed: true },
      ctx({ personalAccessToken: "ghp_token" }),
    );
    expect(result.isError).toBeFalsy();
    expect(result.details).toMatchObject({ comment: { replyToId: null } });
    const sentVariables = JSON.parse(String((fetchImpl.mock.calls[0][1] as RequestInit).body)).variables;
    expect(Object.prototype.hasOwnProperty.call(sentVariables.input, "replyToId")).toBe(false);
    vi.unstubAllGlobals();
  });

  it("posts a reply with the exact parent replyToId and reports the matching returned id (parent-linkage invariant)", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({
      data: { addDiscussionComment: { comment: { id: "DC_10", body: "a reply", upvoteCount: 0, author: { login: "octocat" }, createdAt: "2026-01-01T00:00:00Z", replyTo: { id: "DC_1" } } } },
    }));
    vi.stubGlobal("fetch", fetchImpl);
    const result = await githubPmAddDiscussionCommentTool.execute(
      { repo: "acme/widgets", discussionId: "D_1", body: "a reply", replyToId: "DC_1", confirmed: true },
      ctx({ personalAccessToken: "ghp_token" }),
    );
    expect(result.isError).toBeFalsy();
    expect(result.content[0].text).toContain("DC_1");
    expect(result.details).toMatchObject({ comment: { replyToId: "DC_1" } });
    const sentVariables = JSON.parse(String((fetchImpl.mock.calls[0][1] as RequestInit).body)).variables;
    expect(sentVariables.input.replyToId).toBe("DC_1");
    vi.unstubAllGlobals();
  });

  it("missing repo/selection yields isError:true with an actionable message", async () => {
    const result = await githubPmAddDiscussionCommentTool.execute({ discussionId: "D_1", body: "hi", confirmed: true }, ctx({}));
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("No repository was specified");
  });

  it("unauthenticated yields isError:true with an actionable message", async () => {
    const result = await githubPmAddDiscussionCommentTool.execute({ repo: "acme/widgets", discussionId: "D_1", body: "hi", confirmed: true }, ctx({}));
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("not authenticated");
  });

  it("blocks an unconfirmed write with confirmWrites ON, performing ZERO auth/client calls", async () => {
    const fetchImpl = vi.fn();
    vi.stubGlobal("fetch", fetchImpl);
    const result = await githubPmAddDiscussionCommentTool.execute({ repo: "acme/widgets", discussionId: "D_1", body: "hi" }, ctx({ personalAccessToken: "ghp_token", confirmWrites: true }));
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("confirmation");
    expect(fetchImpl).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

/*
FNXC:GithubPmDiscussions 2026-07-25-17:45:
KB-007 agent-tool tests: create-discussion + mark/unmark-answer, mirroring the KB-006
add-discussion-comment tool test shape exactly.
*/
describe("github_pm_create_discussion (KB-007)", () => {
  it("isError on a missing categoryId or title", async () => {
    const result = await githubPmCreateDiscussionTool.execute({ title: "T" }, ctx({ personalAccessToken: "ghp_token", confirmWrites: false }));
    expect(result.isError).toBe(true);
  });

  it("creates a discussion and reports the authoritative created object", async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ data: { repository: { id: "R_1" } } }))
      .mockResolvedValueOnce(jsonResponse({
        data: { createDiscussion: { discussion: { id: "D_9", number: 42, url: "https://github.com/acme/widgets/discussions/42", title: "New discussion", category: { id: "C1", name: "Q&A" } } } },
      }));
    vi.stubGlobal("fetch", fetchImpl);
    const result = await githubPmCreateDiscussionTool.execute(
      { repo: "acme/widgets", categoryId: "C1", title: "New discussion", confirmed: true },
      ctx({ personalAccessToken: "ghp_token" }),
    );
    expect(result.isError).toBeFalsy();
    expect(result.details).toMatchObject({ discussion: { number: 42, categoryId: "C1", categoryName: "Q&A" } });
    vi.unstubAllGlobals();
  });

  it("missing repo/selection yields isError:true with an actionable message", async () => {
    const result = await githubPmCreateDiscussionTool.execute({ categoryId: "C1", title: "T", confirmed: true }, ctx({}));
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("No repository was specified");
  });

  it("unauthenticated yields isError:true with an actionable message", async () => {
    const result = await githubPmCreateDiscussionTool.execute({ repo: "acme/widgets", categoryId: "C1", title: "T", confirmed: true }, ctx({}));
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("not authenticated");
  });

  it("blocks an unconfirmed write with confirmWrites ON, performing ZERO auth/client calls", async () => {
    const fetchImpl = vi.fn();
    vi.stubGlobal("fetch", fetchImpl);
    const result = await githubPmCreateDiscussionTool.execute({ repo: "acme/widgets", categoryId: "C1", title: "T" }, ctx({ personalAccessToken: "ghp_token", confirmWrites: true }));
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("confirmation");
    expect(fetchImpl).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

describe("github_pm_mark_discussion_answer (KB-007)", () => {
  it("isError on a missing commentId", async () => {
    const result = await githubPmMarkDiscussionAnswerTool.execute({}, ctx({ personalAccessToken: "ghp_token", confirmWrites: false }));
    expect(result.isError).toBe(true);
  });

  it("marks a comment as the answer by default (no unmark) and reports the refreshed discussion", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({
      data: { markDiscussionCommentAsAnswer: { discussion: { id: "D_1", isAnswered: true, answer: { id: "DC_1" } } } },
    }));
    vi.stubGlobal("fetch", fetchImpl);
    const result = await githubPmMarkDiscussionAnswerTool.execute(
      { repo: "acme/widgets", commentId: "DC_1", confirmed: true },
      ctx({ personalAccessToken: "ghp_token" }),
    );
    expect(result.isError).toBeFalsy();
    expect(result.details).toMatchObject({ discussion: { discussionId: "D_1", isAnswered: true, answerCommentId: "DC_1" } });
    vi.unstubAllGlobals();
  });

  it("unmarks a comment as the answer when unmark:true and reports isAnswered:false/answerCommentId:null", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({
      data: { unmarkDiscussionCommentAsAnswer: { discussion: { id: "D_1", isAnswered: false, answer: null } } },
    }));
    vi.stubGlobal("fetch", fetchImpl);
    const result = await githubPmMarkDiscussionAnswerTool.execute(
      { repo: "acme/widgets", commentId: "DC_1", unmark: true, confirmed: true },
      ctx({ personalAccessToken: "ghp_token" }),
    );
    expect(result.isError).toBeFalsy();
    expect(result.details).toMatchObject({ discussion: { discussionId: "D_1", isAnswered: false, answerCommentId: null } });
    vi.unstubAllGlobals();
  });

  it("missing repo/selection yields isError:true with an actionable message", async () => {
    const result = await githubPmMarkDiscussionAnswerTool.execute({ commentId: "DC_1", confirmed: true }, ctx({}));
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("No repository was specified");
  });

  it("unauthenticated yields isError:true with an actionable message", async () => {
    const result = await githubPmMarkDiscussionAnswerTool.execute({ repo: "acme/widgets", commentId: "DC_1", confirmed: true }, ctx({}));
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("not authenticated");
  });

  it("blocks an unconfirmed write with confirmWrites ON, performing ZERO auth/client calls", async () => {
    const fetchImpl = vi.fn();
    vi.stubGlobal("fetch", fetchImpl);
    const result = await githubPmMarkDiscussionAnswerTool.execute({ repo: "acme/widgets", commentId: "DC_1" }, ctx({ personalAccessToken: "ghp_token", confirmWrites: true }));
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("confirmation");
    expect(fetchImpl).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
