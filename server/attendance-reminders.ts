import { appendAutomationLog, matchingRules, normalizeAutomationConfig } from "../src/domain/automation.ts";
import { hhmm, minutesOf, nowIso, officeParts, subtractMinutesHhmm, uid } from "../src/domain/dates.ts";
import { isNonWorking } from "../src/domain/leave.ts";
import { fullName } from "../src/lib/format.ts";
import type { AppState, Employee } from "../src/types.ts";
import type { AutomationLog, AutomationTrigger } from "../src/types/automation.ts";
import { dispatchAutomation } from "./automation.ts";
import { attendanceClockUrl } from "./public-url.ts";
import { readWorkspace, writeWorkspace } from "./db.ts";
import { legacySingleTenantAllowed, listWorkspaces, workspaceAccessBlocked } from "./platform/db.ts";
import { runWithTenantAsync } from "./tenant/context.ts";
import { contextForWorkspaceId } from "./tenant/resolve.ts";
import { existsSync } from "node:fs";
import { legacyDbPath } from "./tenant/store.ts";

const DEFAULT_OFFSET = 15;
let timer: ReturnType<typeof setInterval> | null = null;
let running = false;

function officeNow(): { date: string; time: string } {
  const parts = officeParts();
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
  };
}

function activeTeam(state: AppState): Employee[] {
  return state.employees.filter((person) => person.status === "active" || person.status === "on_notice");
}

function attendanceDay(value: string | null | undefined): string {
  return (value ?? "").slice(0, 10);
}

/** Same punch the clock UI uses: a real HH:MM on that office date. */
export function attendancePunch(state: AppState, employeeId: string, date: string): { clockedIn: boolean; clockedOut: boolean } {
  const day = attendanceDay(date);
  const rows = state.attendance.filter((row) => row.employeeId === employeeId && attendanceDay(row.date) === day);
  const clockedIn = rows.some((row) => Boolean(hhmm(row.clockIn)));
  const clockedOut = rows.some((row) => Boolean(hhmm(row.clockOut)));
  return { clockedIn, clockedOut };
}

function reminderSkipReason(
  state: AppState,
  person: Employee,
  date: string,
  kind: ReminderKind,
): string | null {
  if (isNonWorking(date, person.locationId, state.settings, state.holidays)) return "weekly off or holiday";
  const punch = attendancePunch(state, person.id, date);
  if (kind === "login") return punch.clockedIn ? "already clocked in" : null;
  if (!punch.clockedIn) return "not clocked in";
  if (punch.clockedOut) return "already clocked out";
  return null;
}

function formatSkipTally(tally: Record<string, number>): string {
  const parts = Object.entries(tally)
    .filter(([, count]) => count > 0)
    .map(([reason, count]) => `${reason} ${count}`);
  return parts.length ? ` (${parts.join(", ")})` : "";
}

function reminderOffset(state: AppState, trigger: AutomationTrigger): number {
  const config = normalizeAutomationConfig(state.automation);
  const rules = config.rules.filter((rule) => rule.isActive && rule.trigger === trigger);
  const offsets = rules
    .map((rule) => rule.offsetMinutes)
    .filter((value): value is number => typeof value === "number" && Number.isFinite(value) && value > 0);
  return offsets[0] ?? DEFAULT_OFFSET;
}

function withReminderMark(
  state: AppState,
  patch: { loginOn?: string; logoutOn?: string },
): AppState {
  const automation = normalizeAutomationConfig(state.automation);
  return {
    ...state,
    automation: {
      ...automation,
      settings: {
        ...automation.settings,
        attendanceReminderSent: {
          ...automation.settings.attendanceReminderSent,
          ...patch,
        },
      },
    },
  };
}

function writeReminderLog(state: AppState, trigger: AutomationTrigger, message: string, status: AutomationLog["status"] = "failed"): AppState {
  let base = state;
  try {
    base = readWorkspace();
  } catch {
    base = state;
  }
  const next = {
    ...base,
    automation: appendAutomationLog(normalizeAutomationConfig(base.automation), noteLog(trigger, message, status)),
    currentUserId: null,
  };
  writeWorkspace(next);
  return next;
}

function noteLog(
  trigger: AutomationTrigger,
  message: string,
  status: AutomationLog["status"] = "failed",
): AutomationLog {
  return {
    id: uid("alog"),
    channel: "whatsapp",
    trigger,
    status,
    requestPayload: { source: "attendance-reminder-scheduler", note: message },
    errorMessage: status === "failed" ? message : undefined,
    responseSummary: status === "success" ? message : undefined,
    attemptedAt: nowIso(),
    retryCount: 0,
  };
}

/** True once the reminder minute is reached and before the punch boundary (catch-up friendly). */
function inReminderWindow(nowHhmm: string, remindAt: string, boundaryHhmm: string): boolean {
  const now = minutesOf(nowHhmm);
  const remind = minutesOf(remindAt);
  const boundary = minutesOf(boundaryHhmm);
  if (remind <= boundary) return now >= remind && now < boundary;
  // Overnight wrap (unlikely for office hours): allow from remind through midnight, then until boundary.
  return now >= remind || now < boundary;
}

/** One rule per channel so a duplicated login/logout rule cannot WhatsApp (or email) twice. */
function uniqueChannelRules(state: AppState, trigger: AutomationTrigger) {
  const rules = matchingRules(normalizeAutomationConfig(state.automation), trigger);
  const seen = new Set<string>();
  return rules.filter((rule) => {
    if (seen.has(rule.channel)) return false;
    seen.add(rule.channel);
    return true;
  });
}

async function sendBatch(
  state: AppState,
  trigger: AutomationTrigger,
  varsBase: Record<string, string>,
  kind: ReminderKind,
): Promise<{ state: AppState; attempted: number; skipped: number; skipTally: Record<string, number> }> {
  const rules = uniqueChannelRules(state, trigger);
  if (rules.length === 0) return { state, attempted: 0, skipped: 0, skipTally: {} };
  const onlyRuleIds = rules.map((rule) => rule.id);

  let working = state;
  let attempted = 0;
  let skipped = 0;
  const skipTally: Record<string, number> = {};
  for (const person of activeTeam(working)) {
    // Re-read so a punch saved after the batch started is visible to the skip check.
    try {
      working = {
        ...readWorkspace(),
        automation: working.automation,
      };
    } catch {
      // Keep the in-memory snapshot if the tenant reload is unavailable.
    }
    const reason = reminderSkipReason(working, person, varsBase.date, kind);
    if (reason) {
      skipped += 1;
      skipTally[reason] = (skipTally[reason] ?? 0) + 1;
      continue;
    }
    attempted += 1;
    working = await dispatchAutomation(working, {
      trigger,
      onlyRuleIds,
      vars: {
        ...varsBase,
        employeeName: fullName(person),
        mobile: person.phone ?? "",
      },
      to: {
        employeeId: person.id,
        email: person.email,
        phone: person.phone,
      },
    });
  }
  return { state: working, attempted, skipped, skipTally };
}

export type ReminderKind = "login" | "logout";

export async function runAttendanceReminder(
  kind: ReminderKind,
  options: { force?: boolean } = {},
): Promise<{ ok: boolean; message: string }> {
  let state = readWorkspace();
  const config = normalizeAutomationConfig(state.automation);
  const trigger: AutomationTrigger = kind === "login" ? "attendance-login-reminder" : "attendance-logout-reminder";
  const { date, time } = officeNow();
  const workStart = state.settings.workStart;
  const workEnd = state.settings.workEnd?.trim() || "";
  const offset = reminderOffset(state, trigger);
  const remindAt = kind === "login"
    ? (workStart && /^\d{2}:\d{2}$/.test(workStart) ? subtractMinutesHhmm(workStart, offset) : null)
    : (workEnd && /^\d{2}:\d{2}$/.test(workEnd) ? subtractMinutesHhmm(workEnd, offset) : null);
  const boundary = kind === "login" ? workStart : workEnd;
  const sent = config.settings.attendanceReminderSent ?? {};
  const already = kind === "login" ? sent.loginOn === date : sent.logoutOn === date;

  if (!config.settings.automationsEnabled && !options.force) {
    writeReminderLog(state, trigger, "Attendance reminder skipped: global automation switch is Off.");
    return { ok: false, message: "Turn on the global automation switch (Automation → Channels) first." };
  }

  const rules = options.force
    ? config.rules.filter((rule) => rule.isActive && rule.trigger === trigger)
    : matchingRules(config, trigger);
  if (rules.length === 0) {
    writeReminderLog(state, trigger, "Attendance reminder skipped: no active matching rule.");
    return { ok: false, message: `No active ${kind} reminder rule. Enable it under Automation → Rules.` };
  }

  if (!remindAt || !boundary || !/^\d{2}:\d{2}$/.test(boundary)) {
    writeReminderLog(state, trigger, `Attendance reminder skipped: configure work ${kind === "login" ? "start" : "end"} in Settings.`);
    return { ok: false, message: kind === "login" ? "Set workday start in Settings → Work & attendance." : "Set workday end in Settings → Work & attendance." };
  }

  if (!options.force && already) {
    return { ok: false, message: `The ${kind} reminder already ran for ${date}.` };
  }
  if (!options.force && !inReminderWindow(time, remindAt, boundary)) {
    return {
      ok: false,
      message: `Not in the ${kind} reminder window. Reminder time is ${remindAt} (work ${kind === "login" ? "start" : "end"} ${boundary}, −${offset} min). Office clock now ${time}.`,
    };
  }

  // Claim the daily slot before sending so overlapping ticks / processes cannot double-fire.
  if (!options.force) {
    try {
      state = readWorkspace();
    } catch {
      // Keep the snapshot already loaded for this run.
    }
    const claimed = withReminderMark(state, kind === "login" ? { loginOn: date } : { logoutOn: date });
    writeWorkspace({ ...claimed, currentUserId: null });
    state = claimed;
  }

  let live = state;
  try {
    live = readWorkspace();
  } catch {
    live = state;
  }
  const enabledConfig = normalizeAutomationConfig(live.automation);
  const result = await sendBatch(
    {
      ...live,
      automation: {
        ...enabledConfig,
        settings: {
          ...enabledConfig.settings,
          automationsEnabled: true,
          attendanceReminderSent: {
            ...enabledConfig.settings.attendanceReminderSent,
            ...(kind === "login" ? { loginOn: date } : { logoutOn: date }),
          },
        },
      },
    },
    trigger,
    {
      date,
      companyName: live.settings.orgName,
      workStart,
      workEnd,
      reminderTime: remindAt,
      clockInUrl: attendanceClockUrl(),
      clockOutUrl: attendanceClockUrl(),
    },
    kind,
  );

  let latest = result.state;
  try {
    latest = readWorkspace();
  } catch {
    latest = result.state;
  }
  const skipDetail = formatSkipTally(result.skipTally);
  const summary = `${kind === "login" ? "Login" : "Logout"} reminder batch finished for ${date} at ${time}. Attempted ${result.attempted}, skipped ${result.skipped}${skipDetail}.`;
  // A finished batch with nobody left to message is a completed run, not a delivery failure.
  const batchOk = result.attempted > 0 || result.skipped > 0;
  let next = withReminderMark(
    {
      ...latest,
      automation: result.state.automation ?? latest.automation,
    },
    kind === "login" ? { loginOn: date } : { logoutOn: date },
  );
  next = {
    ...next,
    automation: appendAutomationLog(
      normalizeAutomationConfig(next.automation),
      noteLog(trigger, summary, batchOk ? "success" : "failed"),
    ),
  };
  writeWorkspace({ ...next, currentUserId: null });

  if (result.attempted === 0) {
    return {
      ok: batchOk,
      message: batchOk
        ? `No ${kind} reminders needed. Skipped ${result.skipped}${skipDetail}.`
        : "No active team members to remind.",
    };
  }
  return { ok: true, message: `${kind === "login" ? "Login" : "Logout"} reminder sent to ${result.attempted} people (${result.skipped} skipped${skipDetail}).` };
}

async function tickOneTenant(): Promise<void> {
  const state = readWorkspace();
  const config = normalizeAutomationConfig(state.automation);
  if (!config.settings.automationsEnabled) return;

  const { date, time } = officeNow();
  const workStart = state.settings.workStart;
  const workEnd = state.settings.workEnd?.trim() || "";
  const loginOffset = reminderOffset(state, "attendance-login-reminder");
  const logoutOffset = reminderOffset(state, "attendance-logout-reminder");
  const loginAt = workStart && /^\d{2}:\d{2}$/.test(workStart) ? subtractMinutesHhmm(workStart, loginOffset) : null;
  const logoutAt = workEnd && /^\d{2}:\d{2}$/.test(workEnd) ? subtractMinutesHhmm(workEnd, logoutOffset) : null;
  const sent = config.settings.attendanceReminderSent ?? {};

  if (loginAt && workStart && inReminderWindow(time, loginAt, workStart) && sent.loginOn !== date) {
    await runAttendanceReminder("login");
  }
  if (logoutAt && workEnd && inReminderWindow(time, logoutAt, workEnd) && sent.logoutOn !== date) {
    await runAttendanceReminder("logout");
  }
}

function schedulerWorkspaceIds(): string[] {
  const ids = listWorkspaces()
    .filter((item) => item.provisioningStatus === "ready" && !workspaceAccessBlocked(item))
    .map((item) => item.id);
  // Never run legacy alongside provisioned tenants — that double-sends when data was copied/adopted.
  if (ids.length > 0) return ids;
  if (legacySingleTenantAllowed() && existsSync(legacyDbPath())) return ["legacy"];
  return [];
}

export async function tickAttendanceReminders(): Promise<void> {
  if (running) return;
  running = true;
  try {
    for (const workspaceId of schedulerWorkspaceIds()) {
      const ctx = contextForWorkspaceId(workspaceId, workspaceId === "legacy");
      if (!ctx) continue;
      try {
        await runWithTenantAsync(ctx, () => tickOneTenant());
      } catch {
        // Per-tenant failures must not stop other workspaces.
      }
    }
  } catch {
    // Reminder failures must never crash the API process.
  } finally {
    running = false;
  }
}

export function startAttendanceReminderScheduler(): void {
  if (timer) return;
  void tickAttendanceReminders();
  timer = setInterval(() => {
    void tickAttendanceReminders();
  }, 30_000);
  if (typeof timer === "object" && timer && "unref" in timer && typeof timer.unref === "function") {
    timer.unref();
  }
}

export function reminderSchedulePreview(state: AppState): {
  loginAt: string | null;
  logoutAt: string | null;
  workStart: string;
  workEnd: string;
  offsetMinutes: number;
  officeTime: string;
  officeDate: string;
  automationsEnabled: boolean;
} {
  const workStart = state.settings.workStart;
  const workEnd = state.settings.workEnd?.trim() || "";
  const offsetMinutes = reminderOffset(state, "attendance-login-reminder");
  const now = officeNow();
  return {
    workStart,
    workEnd,
    offsetMinutes,
    loginAt: workStart && /^\d{2}:\d{2}$/.test(workStart) ? subtractMinutesHhmm(workStart, offsetMinutes) : null,
    logoutAt: workEnd && /^\d{2}:\d{2}$/.test(workEnd) ? subtractMinutesHhmm(workEnd, offsetMinutes) : null,
    officeTime: now.time,
    officeDate: now.date,
    automationsEnabled: normalizeAutomationConfig(state.automation).settings.automationsEnabled,
  };
}
