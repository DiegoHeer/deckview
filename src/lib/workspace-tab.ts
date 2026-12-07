export type WorkspaceTab = "mine" | "shared";

export function firstTab(mineCount: number, sharedCount: number): WorkspaceTab {
  return mineCount === 0 && sharedCount > 0 ? "shared" : "mine";
}
