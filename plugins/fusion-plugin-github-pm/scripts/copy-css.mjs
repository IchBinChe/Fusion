import { cpSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));

/*
FNXC:GithubPmIssues 2026-07-24-03:35:
FUSI-012 refactors this from a single hardcoded src/dest pair into a FILE LIST so this task's
IssuesPanel.css addition and FUSI-013's later detail-view CSS addition compose cleanly
regardless of merge order -- each task just appends its filename to CSS_FILES.
*/
const CSS_FILES = ["GitHubPmView.css", "IssuesPanel.css"];

for (const fileName of CSS_FILES) {
  const src = join(root, "src", fileName);
  const dest = join(root, "dist", fileName);
  if (existsSync(src)) {
    mkdirSync(dirname(dest), { recursive: true });
    cpSync(src, dest);
  }
}
