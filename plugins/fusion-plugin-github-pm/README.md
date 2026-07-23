# @fusion-plugin-examples/github-pm

Manage GitHub issues, discussions, Projects v2 boards, and labels/milestones for any repository entirely from the Fusion dashboard — no deep-links to github.com.

Build order step 1 (this state): plugin scaffold only — package/manifest/settings schema and a placeholder tabbed dashboard-view shell (Issues / Discussions / Projects / Labels & Milestones). No auth resolver, GitHub client, routes, or tools yet.

## Settings

- `defaultRepo` (string) — repository preselected when a project has no repo of its own chosen yet.
- `selectedRepo` (string) — repository currently active for this project's GitHub PM view.
- `patOverride` (password) — optional PAT used only when `gh`/`GITHUB_TOKEN` scopes are insufficient (for example Projects v2). Never rendered or logged.
- `confirmWrites` (boolean, default `true`) — require explicit confirmation before any GitHub mutation.
