import type { PluginDashboardViewContext } from "@fusion/dashboard/app/plugins/types";
import { createElement } from "react";
import { GithubPmView } from "./GithubPmView.js";

export function GithubPmDashboardView({ context }: { context?: PluginDashboardViewContext }) {
  return createElement(GithubPmView, { context });
}

export default GithubPmDashboardView;
export { GithubPmView };
