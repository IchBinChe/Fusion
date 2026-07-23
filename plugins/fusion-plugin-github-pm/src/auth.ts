import { execFile } from "node:child_process";
import { resolveGithubPmSettings } from "./settings.js";

/*
FNXC:GithubPmAuth 2026-07-24-09:15:
Build order step 2: layered auth resolver + scope diagnostics. This file is the
ONLY place in the plugin that reads process.env.GITHUB_TOKEN and the ONLY place
that shells out to `gh` (project spec "Auth modeli"). Priority is patOverride
(plugin settings, wins outright -- it exists specifically to cover scopes gh/env
can't, e.g. Projects v2) -> GITHUB_TOKEN env -> `gh auth token`. No source found
resolves to "not_authenticated" rather than throwing, so callers (routes/tools,
step 7+) can render a normal empty/auth-required state instead of a 500.

Once a token is found, a single GET /user call verifies it and reads the
X-OAuth-Scopes response header for diagnostics -- never a second call (no repo
count/issue list probes; GitHub repos can carry 10k+ issues). Token value is
never logged/rendered/interpolated into a message anywhere in this file. To
keep that guarantee, the "ok" and "scopes_unavailable" states (the only ones
where /user actually accepted the token) are the only variants carrying the raw
token back to the caller -- "auth_error"/"network_error" surface `source` only,
so a resolved-but-invalid or resolved-but-unverified token can never propagate
into a UI error render by accident. If a caller later adds caching on top of
this resolution, the cache key must be a hash fingerprint of the token, never
the token itself, with an explicitly documented TTL (project spec
"Persistence") -- this file itself does not cache.
*/

export type GithubAuthSource = "pat_override" | "env" | "gh_cli";

export type GithubAuthResolution =
  | { status: "ok"; token: string; source: GithubAuthSource; scopes: string[] }
  | { status: "scopes_unavailable"; token: string; source: GithubAuthSource }
  | { status: "auth_error"; source: GithubAuthSource }
  | { status: "network_error"; source: GithubAuthSource }
  | { status: "not_authenticated" };

export interface CommandResult {
  stdout: string;
  stderr: string;
  exitCode: number | null;
}

/** Injected so tests never shell out to a real `gh` binary. */
export type CommandRunner = (command: string, args: string[]) => Promise<CommandResult>;

export interface GithubAuthDeps {
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
  runCommand?: CommandRunner;
}

const GITHUB_USER_ENDPOINT = "https://api.github.com/user";
const GH_AUTH_TOKEN_TIMEOUT_MS = 5_000;

function defaultRunCommand(command: string, args: string[]): Promise<CommandResult> {
  return new Promise((resolve) => {
    execFile(command, args, { encoding: "utf-8", timeout: GH_AUTH_TOKEN_TIMEOUT_MS }, (error, stdout, stderr) => {
      if (error) {
        resolve({ stdout: "", stderr: stderr ?? "", exitCode: typeof error.code === "number" ? error.code : 1 });
        return;
      }
      resolve({ stdout, stderr, exitCode: 0 });
    });
  });
}

interface ResolvedToken {
  token: string;
  source: GithubAuthSource;
}

async function resolveToken(settings: Record<string, unknown>, deps: GithubAuthDeps): Promise<ResolvedToken | undefined> {
  const { patOverride } = resolveGithubPmSettings(settings);
  if (patOverride) return { token: patOverride, source: "pat_override" };

  const env = deps.env ?? process.env;
  const envToken = env.GITHUB_TOKEN?.trim();
  if (envToken) return { token: envToken, source: "env" };

  const runCommand = deps.runCommand ?? defaultRunCommand;
  const result = await runCommand("gh", ["auth", "token"]);
  const ghToken = result.exitCode === 0 ? result.stdout.trim() : "";
  if (ghToken) return { token: ghToken, source: "gh_cli" };

  return undefined;
}

async function diagnoseToken(token: string, source: GithubAuthSource, deps: GithubAuthDeps): Promise<GithubAuthResolution> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  let response: Response;
  try {
    response = await fetchImpl(GITHUB_USER_ENDPOINT, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
      },
    });
  } catch {
    return { status: "network_error", source };
  }

  if (response.status === 401 || response.status === 403) {
    return { status: "auth_error", source };
  }
  if (!response.ok) {
    return { status: "network_error", source };
  }

  const scopesHeader = response.headers.get("x-oauth-scopes");
  if (scopesHeader === null) {
    return { status: "scopes_unavailable", token, source };
  }
  const scopes = scopesHeader.split(",").map((scope) => scope.trim()).filter(Boolean);
  return { status: "ok", token, source, scopes };
}

/**
 * Single entry point for GitHub auth in this plugin. Resolves a token from
 * patOverride -> GITHUB_TOKEN -> `gh auth token` (first match wins) and
 * verifies it with one GET /user call. Never throws.
 */
export async function resolveGitHubAuth(settings: Record<string, unknown>, deps: GithubAuthDeps = {}): Promise<GithubAuthResolution> {
  const resolved = await resolveToken(settings, deps);
  if (!resolved) return { status: "not_authenticated" };
  return diagnoseToken(resolved.token, resolved.source, deps);
}
