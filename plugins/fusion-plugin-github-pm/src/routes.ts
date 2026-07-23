import type { PluginRouteDefinition } from "@fusion/plugin-sdk";

/*
FNXC:GithubPm 2026-07-24-00:00:
Step 1 scope is scaffold-only -- auth resolver (step 2) and the GitHub API
client (step 3) land before any route has a handler to call. Kept as an empty,
typed export so later steps append to one file per project convention
(proje spec'i "Routes" bolumu) instead of introducing a second routes module.
*/
export const githubPmRoutes: PluginRouteDefinition[] = [];
