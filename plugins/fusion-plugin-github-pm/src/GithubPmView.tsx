import { useState } from "react";
import type { PluginDashboardViewContext } from "@fusion/dashboard/app/plugins/types";
import "./GithubPmView.css";

/*
FNXC:GithubPm 2026-07-24-00:00:
Proje spec'i dort sutunu ("Issues", "Discussions", "Projects v2 boards",
"Labels & milestones") birinci sinif kapsam sayiyor -- tek birini bitirip
digerlerini gri sekmeyle gecistirmek misyon ihlali. Step 1 kapsami yalnizca
bu sekmeli shell'in yer tutucusunu kurmak; repo-context header ve gercek
panel icerikleri sonraki adimlarda (5: repo picker, 7-10: sutunlar) gelir.
*/
type GithubPmTabId = "issues" | "discussions" | "projects" | "labels-milestones";

interface GithubPmTab {
  id: GithubPmTabId;
  label: string;
}

const TABS: GithubPmTab[] = [
  { id: "issues", label: "Issues" },
  { id: "discussions", label: "Discussions" },
  { id: "projects", label: "Projects" },
  { id: "labels-milestones", label: "Labels & Milestones" },
];

export function GithubPmView({ context: _context }: { context?: PluginDashboardViewContext }) {
  const [activeTab, setActiveTab] = useState<GithubPmTabId>("issues");

  return (
    <section className="github-pm-view" aria-labelledby="github-pm-heading">
      <header className="github-pm-view__header">
        <div>
          <p className="github-pm-view__eyebrow">Bundled plugin</p>
          <h1 id="github-pm-heading" className="github-pm-view__title">GitHub PM</h1>
          <p className="github-pm-view__subtitle">Manage issues, discussions, Projects v2 boards, and labels/milestones without leaving Fusion.</p>
        </div>
        <span className="github-pm-view__repo-badge" aria-live="polite">No repository selected</span>
      </header>

      <nav className="github-pm-view__tabs" role="tablist" aria-label="GitHub PM sections">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`github-pm-tab-${tab.id}`}
            aria-selected={activeTab === tab.id}
            aria-controls={`github-pm-panel-${tab.id}`}
            className={`github-pm-view__tab${activeTab === tab.id ? " github-pm-view__tab--active" : ""}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {TABS.map((tab) => (
        <div
          key={tab.id}
          id={`github-pm-panel-${tab.id}`}
          role="tabpanel"
          aria-labelledby={`github-pm-tab-${tab.id}`}
          hidden={activeTab !== tab.id}
          className="card github-pm-view__panel"
        >
          <p className="github-pm-view__empty">{tab.label} is not wired up yet. Pick a repository once the repo picker lands to start managing {tab.label.toLowerCase()}.</p>
        </div>
      ))}
    </section>
  );
}

export default GithubPmView;
