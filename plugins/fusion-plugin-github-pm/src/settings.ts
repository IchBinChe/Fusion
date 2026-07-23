import type { PluginSettingSchema } from "@fusion/plugin-sdk";

export const GITHUB_PM_PLUGIN_ID = "fusion-plugin-github-pm";

/*
FNXC:GithubPm 2026-07-24-00:00:
Step 1 (scaffold) settings surface: repo selection (default + current) and the
PAT override field that step 2's layered auth resolver (gh CLI -> GITHUB_TOKEN
-> this PAT) will read, plus the write-confirmation gate the mutation routes/tools
must honor once they exist (step 7+). Keep this schema and manifest.json's
settingsSchema in lockstep -- src/__tests__/manifest.test.ts enforces it.
*/
export const githubPmSettingsSchema: Record<string, PluginSettingSchema> = {
  defaultRepo: {
    type: "string",
    label: "Default repository (owner/repo)",
    description: "Repository preselected when a project has no repo of its own chosen yet.",
    group: "Repository",
  },
  selectedRepo: {
    type: "string",
    label: "Selected repository (owner/repo)",
    description: "Repository currently active for this project's GitHub PM view.",
    group: "Repository",
  },
  patOverride: {
    type: "password",
    label: "GitHub PAT override",
    description: "Optional personal access token used only when gh/GITHUB_TOKEN scopes are insufficient (for example Projects v2). Never rendered or logged.",
    group: "Authentication",
  },
  confirmWrites: {
    type: "boolean",
    label: "Confirm before writing to GitHub",
    description: "Require explicit confirmation before creating, editing, or closing GitHub issues, discussions, board items, labels, or milestones.",
    defaultValue: true,
    group: "Safety",
  },
};

export interface GithubPmPluginSettings {
  defaultRepo?: string;
  selectedRepo?: string;
  patOverride?: string;
  confirmWrites: boolean;
}

function optionalTrimmed(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

/*
FNXC:GithubPm 2026-07-24-00:00:
Bozuk/eksik settings girdisi asla throw etmemeli -- persistence konvansiyonu
(proje spec'i "Persistence" bolumu) bozuk parse'in guvenli bos varsayilana
dusmesini gerektiriyor. confirmWrites fail-closed: yalnizca acikca `false`
yazilmissa kapanir, aksi halde acik kalir (varsayilan ON).
*/
export function resolveGithubPmSettings(settings: Record<string, unknown>): GithubPmPluginSettings {
  return {
    defaultRepo: optionalTrimmed(settings.defaultRepo),
    selectedRepo: optionalTrimmed(settings.selectedRepo),
    patOverride: optionalTrimmed(settings.patOverride),
    confirmWrites: settings.confirmWrites !== false,
  };
}

export function hasPatOverride(settings: Record<string, unknown>): boolean {
  return Boolean(resolveGithubPmSettings(settings).patOverride);
}
