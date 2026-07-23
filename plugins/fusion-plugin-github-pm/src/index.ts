import { definePlugin } from "@fusion/plugin-sdk";
import type { FusionPlugin } from "@fusion/plugin-sdk";
import { githubPmSettingsSchema, GITHUB_PM_PLUGIN_ID } from "./settings.js";
import { githubPmRoutes } from "./routes.js";
import { githubPmTools } from "./tools.js";

const dashboardViews = [
  {
    viewId: "github-pm",
    label: "GitHub PM",
    componentPath: "./dashboard-view",
    icon: "Github",
    placement: "primary" as const,
    order: 40,
    description: "Browse and manage GitHub issues, discussions, Projects v2 boards, and labels/milestones.",
  },
];

/*
FNXC:GithubPm 2026-07-24-09:15:
Build order step 1: plugin scaffold only. Every GitHub PM surface (issues,
discussions, Projects v2, labels/milestones) is first-class scope per the
project spec -- no column gets deep-linked to github.com. This entry exposes
plugin-owned settings/routes/tools/dashboard-view metadata plus, as of step 2,
`resolveGitHubAuth` (src/auth.ts) for layered token resolution + scope
diagnostics. Routes/tools do not call it yet -- the GitHub API client (step 3)
is what wires auth into an actual request path.
*/
const plugin: FusionPlugin = definePlugin({
  manifest: {
    id: GITHUB_PM_PLUGIN_ID,
    name: "GitHub PM",
    version: "0.1.0",
    description: "Manage GitHub issues, discussions, Projects v2 boards, and labels/milestones for any repo, entirely from the Fusion dashboard.",
    author: "Fusion",
    fusionVersion: ">=0.1.0",
    settingsSchema: githubPmSettingsSchema,
  },
  state: "installed",
  hooks: {},
  routes: githubPmRoutes,
  tools: githubPmTools,
  dashboardViews,
});

export default plugin;
export { githubPmSettingsSchema, resolveGithubPmSettings, hasPatOverride, GITHUB_PM_PLUGIN_ID } from "./settings.js";
export { githubPmRoutes } from "./routes.js";
export { githubPmTools } from "./tools.js";
export { resolveGitHubAuth } from "./auth.js";
export type { GithubAuthResolution, GithubAuthSource, GithubAuthDeps, CommandRunner, CommandResult } from "./auth.js";
