import { isGhAuthenticated, isGhAvailable, runGhAsync } from "@fusion/core";
import { hasPersonalAccessToken, resolveGitHubPmSettings } from "./settings.js";

/*
FNXC:GithubPmAuth 2026-07-24-00:00:
FUSI-002 mission: "Auth chain: detect gh CLI login -> fall back to GITHUB_TOKEN env
-> allow PAT override from plugin settings." Taken literally that reads gh-CLI-first,
but the same mission paragraph explains the PAT exists precisely so a user can grant
EXTRA scopes (e.g. `project` for Projects v2) beyond whatever an ambient gh CLI/env
token has. An override that is silently outranked by auto-detected sources cannot do
that job. Per the task's explicit "Mission" and "Step 1" clarification, the actually
implemented precedence is:
  1. PAT plugin setting (when non-empty) -- explicit user override, highest precedence
  2. GITHUB_TOKEN environment variable
  3. gh CLI (available AND authenticated) -- read via `gh auth token`
  4. none configured -- return `authenticated: false`, never throw
This plugin must never grow a separate GitHub OAuth/login flow: these three sources
(plus their absence) are the only ways a token is ever obtained. The resolver below
is the SINGLE token-read entry point for the whole plugin -- routes, tools, and the
FUSI-003 GitHub client all import `resolveGitHubAuth`/`resolveGitHubToken` from here
rather than reading `process.env.GITHUB_TOKEN` or shelling out to `gh` a second time.
*/

export type GitHubAuthSource = "pat" | "env" | "gh-cli" | "none";

export interface GitHubAuthResult {
  authenticated: boolean;
  source: GitHubAuthSource;
  /** The resolved token value. Never log, echo, or persist this field. */
  token?: string;
}

export interface ResolveGitHubAuthOptions {
  /** Override for tests: defaults to `process.env`. */
  env?: Record<string, string | undefined>;
  /** Override for tests: defaults to the real `@fusion/core` gh-cli helpers. */
  gh?: {
    isGhAvailable: () => boolean;
    isGhAuthenticated: () => boolean;
    runGhAsync: (args: string[], opts?: { timeoutMs?: number }) => Promise<string>;
  };
}

const defaultGh = { isGhAvailable, isGhAuthenticated, runGhAsync };

/**
 * Resolve a usable GitHub token following the plugin's layered auth chain.
 * Never throws for the "nothing configured" case -- callers get a structured
 * `{ authenticated: false, source: "none" }` result instead of an exception.
 */
export async function resolveGitHubAuth(
  settings: Record<string, unknown>,
  options: ResolveGitHubAuthOptions = {},
): Promise<GitHubAuthResult> {
  const env = options.env ?? process.env;
  const gh = options.gh ?? defaultGh;

  // 1. PAT plugin setting -- explicit override, highest precedence.
  if (hasPersonalAccessToken(settings)) {
    const { personalAccessToken } = resolveGitHubPmSettings(settings);
    if (personalAccessToken) {
      return { authenticated: true, source: "pat", token: personalAccessToken };
    }
  }

  // 2. GITHUB_TOKEN environment variable.
  const envToken = env.GITHUB_TOKEN?.trim();
  if (envToken) {
    return { authenticated: true, source: "env", token: envToken };
  }

  // 3. gh CLI -- must be both installed and authenticated before reading a token.
  try {
    if (gh.isGhAvailable() && gh.isGhAuthenticated()) {
      const rawToken = await gh.runGhAsync(["auth", "token"], { timeoutMs: 10_000 });
      const ghToken = rawToken.trim();
      if (ghToken) {
        return { authenticated: true, source: "gh-cli", token: ghToken };
      }
    }
  } catch {
    // gh CLI probing is best-effort; any failure here just falls through to "none".
  }

  // 4. Nothing configured -- never throw to the caller.
  return { authenticated: false, source: "none" };
}

/** Convenience helper for callers (e.g. the FUSI-003 GitHub client) that only need the token string. */
export async function resolveGitHubToken(
  settings: Record<string, unknown>,
  options?: ResolveGitHubAuthOptions,
): Promise<string | undefined> {
  const result = await resolveGitHubAuth(settings, options);
  return result.token;
}
