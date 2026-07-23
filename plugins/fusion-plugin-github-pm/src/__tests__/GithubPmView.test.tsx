import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { GithubPmView } from "../GithubPmView.js";

afterEach(() => {
  cleanup();
});

describe("GithubPmView", () => {
  it("renders the tabbed shell placeholder with all four columns", () => {
    render(<GithubPmView context={{ projectId: "proj-1" } as any} />);
    expect(screen.getByRole("heading", { name: "GitHub PM" })).toBeInTheDocument();
    expect(screen.getByText("No repository selected")).toBeInTheDocument();
    for (const label of ["Issues", "Discussions", "Projects", "Labels & Milestones"]) {
      expect(screen.getByRole("tab", { name: label })).toBeInTheDocument();
    }
  });

  it("defaults to the Issues tab and switches panels on click without leaving a blank shell", async () => {
    render(<GithubPmView context={{ projectId: "proj-1" } as any} />);
    expect(screen.getByRole("tab", { name: "Issues" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel", { name: "Issues" })).toBeVisible();

    await userEvent.click(screen.getByRole("tab", { name: "Discussions" }));

    expect(screen.getByRole("tab", { name: "Discussions" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Issues" })).toHaveAttribute("aria-selected", "false");
    expect(screen.getByRole("tabpanel", { name: "Discussions" })).toBeVisible();
  });

  it("renders without a context prop", () => {
    render(<GithubPmView />);
    expect(screen.getByRole("heading", { name: "GitHub PM" })).toBeInTheDocument();
  });
});
