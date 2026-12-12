import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it, vi } from "vitest";

import { getAppState, mutateAppState } from "@/lib/state";
import { syncWorldCupData } from "@/lib/world-cup-sync";

vi.mock("@/lib/state", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/state")>()),
  getAppState: vi.fn(),
  mutateAppState: vi.fn(),
}));

describe("sync schedules", () => {
  it.each([
    "2026-06-09T23:59:59Z",
    "2026-07-21T06:00:01Z",
    "2027-06-15T04:11:00Z",
  ])("skips unattended sync outside the 2026 tournament at %s", async (timestamp) => {
    const fetcher = vi.fn<typeof fetch>();
    const result = await syncWorldCupData({ now: new Date(timestamp), fetcher });

    expect(result.status).toBe("skipped");
    expect(fetcher).not.toHaveBeenCalled();
    expect(getAppState).not.toHaveBeenCalled();
    expect(mutateAppState).not.toHaveBeenCalled();
  });

  it("keeps GitHub sync manual and limits Vercel calls to June and July", () => {
    const root = process.cwd();
    const workflow = readFileSync(path.join(root, ".github", "workflows", "sync-world-cup.yml"), "utf8");
    const vercel = JSON.parse(readFileSync(path.join(root, "vercel.json"), "utf8")) as {
      crons: Array<{ schedule: string }>;
      git: { deploymentEnabled: Record<string, boolean> };
    };

    expect(workflow).not.toContain("schedule:");
    expect(workflow).toContain("workflow_dispatch:");
    expect(workflow).toMatch(/force:\s+description:[^\n]+\s+required: false\s+type: boolean\s+default: false/);
    expect(vercel.crons).toEqual([{ path: "/api/sync/world-cup", schedule: "11 4 * 6,7 *" }]);
    expect(vercel.git.deploymentEnabled).toEqual({ "**": false, main: true });
  });
});
