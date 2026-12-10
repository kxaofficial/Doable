// ---- Events for cross-component communication ----
export const DASHBOARD_EVENTS = {
  NAVIGATE_FILTER: "dashboard:navigate-filter",
  NAVIGATE_FOLDER: "dashboard:navigate-folder",
  SEARCH_FOCUS: "dashboard:search-focus",
  FOLDERS_CHANGED: "dashboard:folders-changed",
  PROJECTS_CHANGED: "dashboard:projects-changed",
  MOVE_PROJECT_TO_FOLDER: "dashboard:move-project-to-folder",
  IMPORT_GITHUB: "dashboard:import-github",
  WORKSPACE_CHANGED: "dashboard:workspace-changed",
} as const;

export const PROJECT_DRAG_TYPE = "application/x-doable-project";

// Set by the sidebar's Search item when it has to route to /dashboard first:
// the SEARCH_FOCUS listener only exists on the dashboard page, so the event
// fired before navigation would be lost. The dashboard checks this flag on
// mount and focuses its search field.
export const SEARCH_FOCUS_PENDING_KEY = "doable:search-focus-pending";

export type DashboardFilter = "all" | "starred" | "created-by-me" | "shared";

export function emitDashboardEvent(event: string, detail?: unknown) {
  window.dispatchEvent(new CustomEvent(event, { detail }));
}
