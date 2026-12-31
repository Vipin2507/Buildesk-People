import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { request, signedOutState } from "../lib/api";
import { hasPermission } from "../lib/access";
import { sessionEmployee } from "../lib/session";
import type { AppState, Employee, Permission, Result } from "../types";
import * as m from "./mutations";
import type { ToastTone } from "./mutations";

export const STORAGE_KEY = "buildesk-people-v1";

export interface Toast {
  id: string;
  message: string;
  tone: ToastTone;
}

interface StoreValue {
  state: AppState;
  user: Employee | null;
  can: (permission: Permission) => boolean;
  busy: string | null;
  toasts: Toast[];
  dismissToast: (id: string) => void;
  actions: {
    signIn: (email: string, password: string) => Promise<{ ok: true } | { ok: false; message: string; setup?: boolean; invited?: boolean }>;
    createPassword: (email: string, password: string, confirm: string) => Promise<Result>;
    changePassword: (currentPassword: string, password: string, confirm: string) => Promise<Result>;
    signOut: () => Promise<void>;
    acceptInvitation: (email: string) => Promise<Result>;
    saveAccount: (input: Parameters<typeof m.saveAccount>[1]) => Promise<Result>;
    resendInvitation: (id: string) => Promise<Result>;
    suspendAccount: (id: string) => Promise<Result>;
    reactivateAccount: (id: string) => Promise<Result>;
    deactivateAccount: (id: string) => Promise<Result>;
    deleteAccount: (id: string) => Promise<Result>;
    clockIn: (mode: Parameters<typeof m.clockIn>[1], location: Parameters<typeof m.clockIn>[2]) => Promise<Result>;
    clockOut: (location: Parameters<typeof m.clockOut>[1]) => Promise<Result>;
    lookupPlace: (recordId: string, which: "in" | "out") => Promise<string | null>;
    submitRegularization: (input: Parameters<typeof m.submitRegularization>[1]) => Promise<Result>;
    decideRegularization: (id: string, decision: "approved" | "rejected", comment: string, times?: { requestedIn: string; requestedOut: string }) => Promise<Result>;
    adminSetAttendance: (input: Parameters<typeof m.adminSetAttendance>[1]) => Promise<Result>;
    submitLeave: (input: Parameters<typeof m.submitLeave>[1]) => Promise<Result>;
    decideLeave: (id: string, decision: "approved" | "rejected", comment: string) => Promise<Result>;
    grantCompOff: (input: Parameters<typeof m.grantCompOff>[1]) => Promise<Result>;
    saveHoliday: (input: Parameters<typeof m.saveHoliday>[1]) => Promise<Result>;
    deleteHoliday: (id: string) => Promise<Result>;
    saveEvent: (input: Parameters<typeof m.saveEvent>[1]) => Promise<Result>;
    deleteEvent: (id: string) => Promise<Result>;
    submitExpense: (input: Parameters<typeof m.submitExpense>[1]) => Promise<Result>;
    decideExpense: (id: string, decision: "approved" | "rejected", comment: string) => Promise<Result>;
    markExpensePaid: (id: string) => Promise<Result>;
    saveInsurance: (input: Parameters<typeof m.saveInsurance>[1]) => Promise<Result>;
    createTicket: (input: Parameters<typeof m.createTicket>[1]) => Promise<Result>;
    addTicketComment: (id: string, body: string) => Promise<Result>;
    updateTicket: (id: string, patch: Parameters<typeof m.updateTicket>[2]) => Promise<Result>;
    reopenTicket: (id: string) => Promise<Result>;
    approveHrMeeting: (id: string, input?: Parameters<typeof m.approveHrMeeting>[2]) => Promise<Result>;
    rescheduleHrMeeting: (id: string, input: Parameters<typeof m.rescheduleHrMeeting>[2]) => Promise<Result>;
    rejectHrMeeting: (id: string, response: string) => Promise<Result>;
    cancelHrMeeting: (id: string, reason: string) => Promise<Result>;
    retryHrMeetingSync: (id: string) => Promise<Result>;
    requestHrMeetingChange: (id: string, note: string) => Promise<Result>;
    saveMicrosoft365: (patch: Parameters<typeof m.saveMicrosoft365>[1]) => Promise<Result>;
    testMicrosoft365: () => Promise<{ ok: boolean; message: string }>;
    saveAsset: (input: Parameters<typeof m.saveAsset>[1]) => Promise<Result>;
    saveDocument: (input: Parameters<typeof m.saveDocument>[1]) => Promise<Result>;
    savePolicy: (input: Parameters<typeof m.savePolicy>[1]) => Promise<Result>;
    submitPolicyForReview: (id: string) => Promise<Result>;
    publishPolicy: (id: string) => Promise<Result>;
    archivePolicy: (id: string) => Promise<Result>;
    restorePolicy: (id: string) => Promise<Result>;
    deletePolicy: (id: string, confirmTitle: string) => Promise<Result>;
    setPolicyAcknowledgementRequired: (id: string, required: boolean) => Promise<Result>;
    acknowledgePolicy: (id: string) => Promise<Result>;
    importHrPoliciesFolder: () => Promise<{ ok: boolean; message: string; report?: Array<{ fileName: string; ok: boolean; message: string; skippedDuplicate?: boolean }> }>;
    backfillPolicyExtractions: () => Promise<{ ok: boolean; message: string }>;
    uploadPolicyFile: (policyId: string, file: File) => Promise<Result>;
    downloadPolicyFile: (policyId: string, versionId?: string) => Promise<void>;
    assignAsset: (id: string, employeeId: string) => Promise<Result>;
    acknowledgeAsset: (id: string) => Promise<Result>;
    transitionAsset: (id: string, action: "return" | "repair" | "retire" | "transfer", comment: string, transferTo?: string) => Promise<Result>;
    saveEmployee: (draft: m.EmployeeDraft) => Promise<Result>;
    deleteEmployee: (id: string, confirmName: string) => Promise<Result>;
    updateCompensation: (id: string, gross: number) => Promise<Result>;
    updateProfile: (draft: m.ProfileDraft) => Promise<Result>;
    savePhoto: (employeeId: string, file: Blob) => Promise<Result>;
    removePhoto: (employeeId: string) => Promise<Result>;
    createPayrollRun: (year: number, monthIndex: number) => Promise<Result>;
    refreshPayroll: (runId: string) => Promise<Result>;
    calculatePayroll: (runId: string) => Promise<Result>;
    verifyPayroll: (runId: string, note?: string) => Promise<Result>;
    updatePayrollLine: (runId: string, employeeId: string, adjustment: number, reason: string, patch?: m.PayrollLinePatch) => Promise<Result>;
    importPayrollLines: (runId: string, lines: import("../types").PayrollLine[], fileName: string, warningCount: number) => Promise<Result>;
    advancePayroll: (runId: string, status: "in_review" | "finalized" | "paid", payment?: { reference?: string; note?: string }) => Promise<Result>;
    generatePayslip: (runId: string, employeeId: string) => Promise<Result>;
    generatePayslipBatch: (runId: string) => Promise<Result>;
    publishPayslip: (slipId: string) => Promise<Result>;
    markNotification: (id: string) => Promise<void>;
    markAllNotifications: () => Promise<void>;
    updateSettings: (patch: Parameters<typeof m.updateSettings>[1]) => Promise<Result>;
    updateLeaveType: (input: Parameters<typeof m.updateLeaveType>[1]) => Promise<Result>;
    addLeaveType: (input: Parameters<typeof m.addLeaveType>[1]) => Promise<Result>;
    setLeaveTypeActive: (id: string, active: boolean) => Promise<Result>;
    addDepartment: (name: string) => Promise<Result>;
    deleteDepartment: (id: string) => Promise<Result>;
    restoreDepartment: (id: string) => Promise<Result>;
    addLocation: (input: Parameters<typeof m.addLocation>[1]) => Promise<Result>;
    deleteLocation: (id: string) => Promise<Result>;
    restoreLocation: (id: string) => Promise<Result>;
    addCategory: (kind: "expense" | "ticket", name: string) => Promise<Result>;
    removeCategory: (kind: "expense" | "ticket", name: string) => Promise<Result>;
    saveMasterValue: (kind: import("../types").MasterKind, input: { id?: string; name: string; code?: string; description?: string }) => Promise<Result>;
    setMasterActive: (kind: import("../types").MasterKind, id: string, active: boolean) => Promise<Result>;
    deleteMasterValue: (kind: import("../types").MasterKind, id: string) => Promise<Result>;
    setPermission: (role: Parameters<typeof m.setPermission>[1], permission: Permission, enabled: boolean) => Promise<Result>;
    resetPermissions: () => Promise<Result>;
    saveAutomationSettings: (settings: import("../types/automation").AutomationSettings, waha: import("../types/automation").WahaConfig, endpoints: import("../types/automation").AutomationEndpoint[]) => Promise<Result>;
    saveAutomationRule: (draft: Parameters<typeof m.saveAutomationRule>[1]) => Promise<Result>;
    deleteAutomationRule: (id: string) => Promise<Result>;
    setAutomationRuleActive: (id: string, isActive: boolean) => Promise<Result>;
    clearAutomationLogs: () => Promise<Result>;
    checkAutomationHealth: (channel: "whatsapp" | "email") => Promise<{ ok: boolean; message: string }>;
    testAutomationSend: (input: {
      channel?: "whatsapp" | "email";
      ruleId?: string;
      message?: string;
      email?: string;
      phone?: string;
    }) => Promise<{ ok: boolean; message: string }>;
    runAttendanceReminder: (kind: "login" | "logout", force?: boolean) => Promise<{ ok: boolean; message: string }>;
  };
}

const StoreContext = createContext<StoreValue | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(() => signedOutState([]));
  const [ready, setReady] = useState(false);
  const [offline, setOffline] = useState("");
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const dismissToast = (id: string) => setToasts((current) => current.filter((item) => item.id !== id));

  const pushToast = (message: string, tone: ToastTone = "success") => {
    const id = `toast_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    setToasts((current) => [...current, { id, message, tone }].slice(-4));
    window.setTimeout(() => dismissToast(id), 4600);
  };

  const adopt = (next: AppState | null | undefined) => {
    if (!next) return;
    stateRef.current = next;
    setState(next);
  };

  useEffect(() => {
    let cancelled = false;
    localStorage.removeItem("buildesk-people-demo-v1");
    localStorage.removeItem(STORAGE_KEY);
    request("/api/bootstrap").then(({ status, payload }) => {
      if (cancelled) return;
      if (status !== 200) {
        setOffline(payload.message ?? "The Buildesk People server is not responding.");
        setReady(true);
        return;
      }
      if (payload.authenticated && payload.state) adopt(payload.state);
      else adopt(signedOutState(payload.accounts ?? []));
      setReady(true);
    }).catch(() => {
      if (!cancelled) {
        setOffline("The Buildesk People server is not responding.");
        setReady(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const signedIn = Boolean(state.currentUserId);
  useEffect(() => {
    if (!signedIn) return;
    let timer: number | undefined;
    let inFlight = false;
    const refresh = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const { status, payload } = await request("/api/bootstrap");
        if (status !== 200) return;
        if (payload.authenticated && payload.state) adopt(payload.state);
        else adopt(signedOutState(payload.accounts ?? []));
      } catch {
        // Next change event, focus, or poll retries.
      } finally {
        inFlight = false;
      }
    };
    const schedule = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(refresh, 400);
    };
    const events = typeof EventSource === "undefined" ? null : new EventSource("/api/events", { withCredentials: true });
    events?.addEventListener("change", schedule);
    const onVisible = () => {
      if (document.visibilityState === "visible") schedule();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("buildesk:resume", schedule);
    const poll = window.setInterval(() => {
      if (document.visibilityState === "visible") schedule();
    }, 60000);
    return () => {
      events?.close();
      window.clearTimeout(timer);
      window.clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("buildesk:resume", schedule);
    };
  }, [signedIn]);

  const run = async (action: string, input?: unknown): Promise<Result> => {
    try {
      const { status, payload } = await request("/api/actions", { action, input: input ?? {} });
      if (payload.toast) pushToast(payload.toast, payload.tone ?? (payload.result?.ok ? "success" : "error"));
      if (status === 401) {
        adopt(signedOutState(stateRef.current.accounts));
        return { ok: false, message: payload.message ?? "Sign in to continue." };
      }
      if (payload.state) adopt(payload.state);
      if (payload.result) return payload.result;
      return { ok: false, message: payload.message ?? "The server could not complete that request." };
    } catch {
      const message = "The Buildesk People server is not responding.";
      pushToast(message, "error");
      return { ok: false, message };
    }
  };

  const user = sessionEmployee(state);

  const actions: StoreValue["actions"] = {
    signIn: async (email, password) => {
      const { payload } = await request("/api/auth/signin", { email, password });
      if (payload.state) {
        adopt(payload.state);
        pushToast(`Signed in as ${payload.state.accounts.find((item) => item.id === payload.state?.currentUserId)?.displayName ?? email}.`, "info");
        return { ok: true };
      }
      return { ok: false, message: payload.message ?? "Sign-in failed.", setup: payload.setup, invited: payload.invited };
    },
    createPassword: async (email, password, confirm) => {
      const { payload } = await request("/api/auth/setup", { email, password, confirm });
      if (payload.state) {
        adopt(payload.state);
        pushToast("Password saved. You are signed in.", "success");
        return { ok: true };
      }
      return { ok: false, message: payload.message ?? "The password could not be saved." };
    },
    changePassword: async (currentPassword, password, confirm) => {
      const { status, payload } = await request("/api/auth/password", { currentPassword, password, confirm });
      if (payload.state) adopt(payload.state);
      if (status === 200 && payload.ok) {
        if (payload.toast) pushToast(payload.toast, "success");
        return { ok: true };
      }
      return { ok: false, message: payload.message ?? "The password could not be changed." };
    },
    signOut: async () => {
      await request("/api/auth/signout", {});
      adopt(signedOutState([]));
      const { payload } = await request("/api/bootstrap");
      if (!payload.authenticated) adopt(signedOutState(payload.accounts ?? []));
    },
    acceptInvitation: async (email) => {
      const { payload } = await request("/api/auth/accept", { email });
      if (payload.state) {
        adopt(payload.state);
        pushToast("Invitation accepted. You are signed in.", "success");
        return { ok: true };
      }
      const message = payload.message ?? "This invitation is no longer pending.";
      pushToast(message, "error");
      return { ok: false, message };
    },
    saveAccount: (input) => run("saveAccount", input),
    resendInvitation: (id) => run("resendInvitation", { id }),
    suspendAccount: (id) => run("suspendAccount", { id }),
    reactivateAccount: (id) => run("reactivateAccount", { id }),
    deactivateAccount: (id) => run("deactivateAccount", { id }),
    deleteAccount: (id) => run("deleteAccount", { id }),
    clockIn: (mode, location) => run("clockIn", { mode, location }),
    clockOut: (location) => run("clockOut", { location }),
    lookupPlace: async (recordId, which) => {
      const { payload } = await request("/api/attendance/place", { recordId, which });
      if (payload.state) adopt(payload.state);
      return typeof payload.placeLabel === "string" && payload.placeLabel.trim() ? payload.placeLabel : null;
    },
    submitRegularization: (input) => run("submitRegularization", input),
    decideRegularization: (id, decision, comment, times) => run("decideRegularization", { id, decision, comment, times }),
    adminSetAttendance: (input) => run("adminSetAttendance", input),
    submitLeave: (input) => run("submitLeave", input),
    decideLeave: (id, decision, comment) => run("decideLeave", { id, decision, comment }),
    grantCompOff: (input) => run("grantCompOff", input),
    saveHoliday: (input) => run("saveHoliday", input),
    deleteHoliday: (id) => run("deleteHoliday", { id }),
    saveEvent: (input) => run("saveEvent", input),
    deleteEvent: (id) => run("deleteEvent", { id }),
    submitExpense: (input) => run("submitExpense", input),
    decideExpense: (id, decision, comment) => run("decideExpense", { id, decision, comment }),
    markExpensePaid: (id) => run("markExpensePaid", { id }),
    saveInsurance: (input) => run("saveInsurance", input),
    createTicket: (input) => run("createTicket", input),
    approveHrMeeting: (id, input) => run("approveHrMeeting", { id, ...(input ?? {}) }),
    rescheduleHrMeeting: (id, input) => run("rescheduleHrMeeting", { id, ...input }),
    rejectHrMeeting: (id, response) => run("rejectHrMeeting", { id, response }),
    cancelHrMeeting: (id, reason) => run("cancelHrMeeting", { id, reason }),
    retryHrMeetingSync: (id) => run("retryHrMeetingSync", { id }),
    requestHrMeetingChange: (id, note) => run("requestHrMeetingChange", { id, note }),
    saveMicrosoft365: (patch) => run("saveMicrosoft365", patch),
    testMicrosoft365: async () => {
      const { payload } = await request("/api/microsoft365/test", {});
      const data = payload as { ok?: boolean; message?: string; state?: AppState };
      if (data.state) setState(data.state);
      return { ok: Boolean(data.ok), message: data.message || (data.ok ? "Connected." : "Connection failed.") };
    },
    addTicketComment: (id, body) => run("addTicketComment", { id, body }),
    updateTicket: (id, patch) => run("updateTicket", { id, patch }),
    reopenTicket: (id) => run("reopenTicket", { id }),
    saveAsset: (input) => run("saveAsset", input),
    saveDocument: (input) => run("saveDocument", input),
    savePolicy: (input) => run("savePolicy", input),
    submitPolicyForReview: (id) => run("submitPolicyForReview", { id }),
    publishPolicy: (id) => run("publishPolicy", { id }),
    archivePolicy: (id) => run("archivePolicy", { id }),
    restorePolicy: (id) => run("restorePolicy", { id }),
    deletePolicy: (id, confirmTitle) => run("deletePolicy", { id, confirmTitle }),
    setPolicyAcknowledgementRequired: (id, required) => run("setPolicyAcknowledgementRequired", { id, required }),
    acknowledgePolicy: (id) => run("acknowledgePolicy", { id }),
    importHrPoliciesFolder: async () => {
      const { payload } = await request("/api/policies/import-folder", {});
      const data = payload as {
        ok?: boolean;
        message?: string;
        state?: AppState;
        report?: Array<{ fileName: string; ok: boolean; message: string; skippedDuplicate?: boolean }>;
      };
      if (data.state) setState(data.state);
      pushToast(data.message || (data.ok ? "Import finished." : "Import failed."), data.ok ? "success" : "error");
      return { ok: Boolean(data.ok), message: data.message || "", report: data.report };
    },
    backfillPolicyExtractions: async () => {
      const { payload } = await request("/api/policies/backfill-extract", {});
      const data = payload as { ok?: boolean; message?: string; state?: AppState };
      if (data.state) setState(data.state);
      pushToast(data.message || "Extraction refresh finished.", data.ok ? "success" : "error");
      return { ok: Boolean(data.ok), message: data.message || "" };
    },
    uploadPolicyFile: async (policyId, file) => {
      const response = await fetch(`/api/policies/${encodeURIComponent(policyId)}/file`, {
        method: "POST",
        credentials: "include",
        headers: {
          "content-type": file.type || "application/octet-stream",
          "x-file-name": file.name,
        },
        body: file,
      });
      const payload = (await response.json().catch(() => ({}))) as { ok?: boolean; message?: string; state?: AppState | null; toast?: string };
      if (payload.state) setState(payload.state);
      if (response.ok && payload.ok) {
        pushToast(payload.toast ?? "Document uploaded.", "success");
        return { ok: true };
      }
      const message = payload.message ?? "The document could not be uploaded.";
      pushToast(message, "error");
      return { ok: false, message };
    },
    downloadPolicyFile: async (policyId, versionId) => {
      const path = versionId
        ? `/api/policies/${encodeURIComponent(policyId)}/file/${encodeURIComponent(versionId)}`
        : `/api/policies/${encodeURIComponent(policyId)}/file`;
      const response = await fetch(path, { credentials: "include" });
      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as { message?: string };
        pushToast(payload.message ?? "Download failed.", "error");
        return;
      }
      const blob = await response.blob();
      const disposition = response.headers.get("content-disposition") || "";
      const match = /filename="([^"]+)"/.exec(disposition);
      const name = match?.[1] || "policy-document";
      const { downloadBlob } = await import("../lib/download");
      downloadBlob(name, blob);
    },
    assignAsset: (id, employeeId) => run("assignAsset", { id, employeeId }),
    acknowledgeAsset: (id) => run("acknowledgeAsset", { id }),
    transitionAsset: (id, action, comment, transferTo) => run("transitionAsset", { id, action, comment, transferTo }),
    saveEmployee: (draft) => run("saveEmployee", draft),
    deleteEmployee: (id, confirmName) => run("deleteEmployee", { id, confirmName }),
    updateCompensation: (id, gross) => run("updateCompensation", { id, gross }),
    updateProfile: (draft) => run("updateProfile", draft),
    savePhoto: async (employeeId, file) => {
      const response = await fetch(`/api/people/${encodeURIComponent(employeeId)}/photo`, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "image/jpeg" },
        body: file,
      });
      const payload = (await response.json().catch(() => ({}))) as { ok?: boolean; message?: string; state?: AppState | null; toast?: string };
      if (payload.state) adopt(payload.state);
      if (response.ok && payload.ok) {
        pushToast(payload.toast ?? "Profile photo saved.", "success");
        return { ok: true };
      }
      const message = payload.message ?? "The photo could not be saved. Try again.";
      pushToast(message, "error");
      return { ok: false, message };
    },
    removePhoto: async (employeeId) => {
      const response = await fetch(`/api/people/${encodeURIComponent(employeeId)}/photo`, { method: "DELETE", credentials: "include" });
      const payload = (await response.json().catch(() => ({}))) as { ok?: boolean; message?: string; state?: AppState | null; toast?: string };
      if (payload.state) adopt(payload.state);
      if (response.ok && payload.ok) {
        pushToast(payload.toast ?? "Profile photo removed.", "success");
        return { ok: true };
      }
      const message = payload.message ?? "The photo could not be removed.";
      pushToast(message, "error");
      return { ok: false, message };
    },
    createPayrollRun: (year, monthIndex) => run("createPayrollRun", { year, monthIndex }),
    refreshPayroll: async (runId) => {
      setBusy("payroll");
      const result = await run("refreshPayrollRun", { runId });
      setBusy(null);
      return result;
    },
    calculatePayroll: async (runId) => {
      setBusy("payroll");
      const result = await run("calculatePayrollRun", { runId });
      setBusy(null);
      return result;
    },
    verifyPayroll: (runId, note = "") => run("verifyPayrollRun", { runId, note }),
    updatePayrollLine: (runId, employeeId, adjustment, reason, patch) => run("updatePayrollLine", { runId, employeeId, adjustment, reason, patch }),
    importPayrollLines: (runId, lines, fileName, warningCount) => run("importPayrollLines", { runId, lines, fileName, warningCount }),
    advancePayroll: (runId, status, payment) => run("advancePayroll", { runId, status, payment }),
    generatePayslip: async (runId, employeeId) => {
      setBusy("payroll");
      try {
        const { generatePayslipPdf } = await import("../lib/payslip-api");
        const outcome = await generatePayslipPdf(runId, employeeId);
        if (outcome.state) adopt(outcome.state);
        if (outcome.toast) pushToast(outcome.toast, outcome.tone ?? (outcome.result.ok ? "success" : "error"));
        return outcome.result as Result;
      } finally {
        setBusy(null);
      }
    },
    generatePayslipBatch: async (runId) => {
      setBusy("payroll");
      try {
        const { generatePayslipBatch } = await import("../lib/payslip-api");
        const outcome = await generatePayslipBatch(runId);
        if (outcome.state) adopt(outcome.state);
        if (outcome.toast) pushToast(outcome.toast, outcome.tone ?? (outcome.result.ok ? "success" : "error"));
        return outcome.result as Result;
      } finally {
        setBusy(null);
      }
    },
    publishPayslip: (slipId) => run("publishPayslip", { slipId }),
    markNotification: async (id) => { await run("markNotification", { id }); },
    markAllNotifications: async () => { await run("markAllNotifications"); },
    updateSettings: (patch) => run("updateSettings", patch),
    updateLeaveType: (input) => run("updateLeaveType", input),
    addLeaveType: (input) => run("addLeaveType", input),
    setLeaveTypeActive: (id, active) => run("setLeaveTypeActive", { id, active }),
    addDepartment: (name) => run("addDepartment", { name }),
    deleteDepartment: (id) => run("deleteDepartment", { id }),
    restoreDepartment: (id) => run("restoreDepartment", { id }),
    addLocation: (input) => run("addLocation", input),
    deleteLocation: (id) => run("deleteLocation", { id }),
    restoreLocation: (id) => run("restoreLocation", { id }),
    addCategory: (kind, name) => run("addCategory", { kind, name }),
    removeCategory: (kind, name) => run("removeCategory", { kind, name }),
    saveMasterValue: (kind, input) => run("saveMasterValue", { kind, ...input }),
    setMasterActive: (kind, id, active) => run("setMasterActive", { kind, id, active }),
    deleteMasterValue: (kind, id) => run("deleteMasterValue", { kind, id }),
    setPermission: (role, permission, enabled) => run("setPermission", { role, permission, enabled }),
    resetPermissions: () => run("resetPermissions"),
    saveAutomationSettings: (settings, waha, endpoints) => run("saveAutomationSettings", { settings, waha, endpoints }),
    saveAutomationRule: (draft) => run("saveAutomationRule", draft),
    deleteAutomationRule: (id) => run("deleteAutomationRule", { id }),
    setAutomationRuleActive: (id, isActive) => run("setAutomationRuleActive", { id, isActive }),
    clearAutomationLogs: () => run("clearAutomationLogs"),
    checkAutomationHealth: async (channel) => {
      const { status, payload } = await request("/api/automation/health", { channel });
      if (payload.state) adopt(payload.state);
      const message = payload.message ?? (status === 200 ? "Health check finished." : "Health check failed.");
      pushToast(message, payload.ok ? "success" : "error");
      return { ok: Boolean(payload.ok), message };
    },
    testAutomationSend: async (input) => {
      const { status, payload } = await request("/api/automation/test", input);
      if (payload.state) adopt(payload.state);
      const message = payload.message ?? (status === 200 ? "Test finished." : "Test failed.");
      pushToast(message, payload.ok ? "success" : "error");
      return { ok: Boolean(payload.ok), message };
    },
    runAttendanceReminder: async (kind, force = true) => {
      const { payload } = await request("/api/automation/attendance-reminder", { kind, force });
      if (payload.state) adopt(payload.state);
      const message = payload.message ?? (payload.ok ? "Reminder finished." : "Reminder did not send.");
      pushToast(message, payload.ok ? "success" : "error");
      return { ok: Boolean(payload.ok), message };
    },
  };

  const value: StoreValue = {
    state,
    user,
    can: (permission) => hasPermission(state, user, permission),
    busy,
    toasts,
    dismissToast,
    actions,
  };

  if (!ready) {
    return <main className="signin-main"><h1>Loading Buildesk People…</h1><p>Connecting to the workspace server.</p></main>;
  }
  if (offline) {
    return <main className="signin-main"><h1>Server unavailable</h1><p>{offline}</p><p>Start the API and the app together with <code>npm run dev</code>.</p></main>;
  }
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useApp(): StoreValue {
  const value = useContext(StoreContext);
  if (!value) throw new Error("useApp must be used inside StoreProvider");
  return value;
}
