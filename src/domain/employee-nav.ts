/** Tabs an admin can show or hide for the employee role in the main app shell. */

export const EMPLOYEE_NAV_OPTIONS = [
  { key: "people", path: "/people", label: "People" },
  { key: "attendance", path: "/attendance", label: "Attendance" },
  { key: "leave", path: "/leave", label: "Leave" },
  { key: "payroll", path: "/payroll", label: "Payroll" },
  { key: "expenses", path: "/expenses", label: "Expenses" },
  { key: "tickets", path: "/tickets", label: "Tickets" },
  { key: "assets", path: "/assets", label: "Assets" },
  { key: "policies", path: "/policies", label: "HR Policies" },
  { key: "reports", path: "/reports", label: "Reports" },
] as const;

export type EmployeeNavKey = (typeof EMPLOYEE_NAV_OPTIONS)[number]["key"];

export const DEFAULT_EMPLOYEE_VISIBLE_TABS: EmployeeNavKey[] = EMPLOYEE_NAV_OPTIONS.map((item) => item.key);

export function normalizeEmployeeVisibleTabs(value: unknown): EmployeeNavKey[] {
  const allowed = new Set<string>(EMPLOYEE_NAV_OPTIONS.map((item) => item.key));
  if (!Array.isArray(value)) return [...DEFAULT_EMPLOYEE_VISIBLE_TABS];
  const next = value.map(String).filter((key): key is EmployeeNavKey => allowed.has(key));
  return next.length ? [...new Set(next)] : [...DEFAULT_EMPLOYEE_VISIBLE_TABS];
}

export function employeeCanSeePath(visible: EmployeeNavKey[] | undefined, pathname: string): boolean {
  if (pathname === "/" || pathname.startsWith("/profile") || pathname.startsWith("/notifications") || pathname.startsWith("/signin")) {
    return true;
  }
  const tabs = normalizeEmployeeVisibleTabs(visible);
  const match = EMPLOYEE_NAV_OPTIONS.find((item) => pathname === item.path || pathname.startsWith(`${item.path}/`));
  if (!match) return true;
  return tabs.includes(match.key);
}

export function pathToEmployeeNavKey(pathname: string): EmployeeNavKey | null {
  const match = EMPLOYEE_NAV_OPTIONS.find((item) => pathname === item.path || pathname.startsWith(`${item.path}/`));
  return match?.key ?? null;
}
