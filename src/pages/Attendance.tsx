import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AlertTriangle, CalendarDays, Check, ChevronLeft, ChevronRight, Clock, Download, List, Palmtree, Pencil, Search, X } from "lucide-react";
import { ClockCard } from "../components/clock";
import { LocationView } from "../components/location-view";
import { Banner, Button, cx, DataTable, DatePicker, DecisionDialog, EmptyState, Field, Modal, PageHeader, Pager, PersonLink, StatusBadge, Tabs, Timeline, TimePicker, usePage } from "../components/ui";
import { dayFlags, recordOn, type DayFlags } from "../domain/attendance";
import { punchLocationText } from "../domain/location";
import { addDays, hhmm, todayIso, weekday } from "../domain/dates";
import { canEditEmployeeAttendance, canReview } from "../lib/access";
import { downloadCsv } from "../lib/download";
import { formatDate, formatDateTime, formatDuration, formatTime, fullName, labelFor, monthLabel } from "../lib/format";
import { photoSrc } from "../lib/photo";
import { useTab } from "../lib/useTab";
import { useApp } from "../store/store";
import type { AttendanceRecord, Employee, RegularizationRequest, WorkMode } from "../types";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function Attendance() {
  const { user, can } = useApp();
  const tabs = [
    { id: "mine", label: "My attendance" },
    { id: "corrections", label: "Corrections" },
    ...(can("attendance.team") ? [{ id: "team", label: "Team" }] : []),
    ...(can("attendance.company") ? [{ id: "company", label: "Company" }] : []),
  ];
  const [tab, setTab] = useTab(tabs.map((item) => item.id), "mine");
  if (!user) return null;
  return (
    <div>
      <PageHeader title="Attendance" subtitle="Record today, then review history, corrections, and the people you are allowed to see." />
      {can("attendance.self") && <ClockCard bar />}
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {tab === "mine" && <Mine />}
      {tab === "corrections" && <Corrections />}
      {tab === "team" && can("attendance.team") && <DayBoard mode="team" />}
      {tab === "company" && can("attendance.company") && <DayBoard mode="company" />}
    </div>
  );
}

function Mine() {
  const { state, user } = useApp();
  const [params, setParams] = useSearchParams();
  const [from, setFrom] = useState(addDays(todayIso(), -30));
  const [to, setTo] = useState(todayIso());
  const [status, setStatus] = useState("all");
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<AttendanceRecord | null>(null);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const requested = params.get("correct") === "1" || window.location.hash === "#correction";
    if (!requested) return;
    setOpen(true);
    if (params.get("correct") === "1") {
      const next = new URLSearchParams(params);
      next.delete("correct");
      setParams(next, { replace: true });
    }
    if (window.location.hash === "#correction") {
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
    }
  }, [params, setParams]);
  const rangeInvalid = !from || !to || from > to;
  const rows = !user || rangeInvalid
    ? []
    : state.attendance
        .filter((item) => item.employeeId === user.id && item.date >= from && item.date <= to && (status === "all" || item.status === status))
        .sort((a, b) => b.date.localeCompare(a.date));
  const page = usePage(rows, 8, `${from}|${to}|${status}`);
  if (!user) return null;
  return (
    <div>
      <section className="panel">
        <div className="panel-head">
          <h2>Attendance history</h2>
          <Button onClick={() => { setNotice(""); setOpen(true); }}>Request correction</Button>
        </div>
        <p className="muted">Corrections open in a separate request so they don't sit next to today's clock-in.</p>
        {notice && <Banner tone="success">{notice}</Banner>}
        {rangeInvalid && <Banner tone="error">Choose a start date that is on or before the end date.</Banner>}
        <div className="filters">
          <label className="field">From<DatePicker value={from} onChange={setFrom} /></label>
          <label className="field">To<DatePicker value={to} onChange={setTo} min={from || undefined} /></label>
          <label className="field">Status
            <select value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="all">All</option>
              <option value="present">Present</option>
              <option value="late">Late</option>
              <option value="absent">Absent</option>
              <option value="leave">On leave</option>
              <option value="incomplete">Missed punch</option>
              <option value="holiday">Holiday</option>
            </select>
          </label>
        </div>
        <DataTable
          className="cards-on-mobile"
          caption="My attendance history"
          rows={page.slice}
          rowKey={(row) => row.id}
          emptyTitle={rangeInvalid ? "Dates need adjusting" : "No attendance in this range"}
          emptyBody={rangeInvalid ? "Set the start date on or before the end date." : "Change the dates or clock in to start today's record."}
          columns={[
            { key: "date", header: "Date", render: (row) => formatDate(row.date) },
            { key: "status", header: "Status", render: (row) => <Mark value={row.status} /> },
            { key: "where", header: "Work location", render: (row) => row.workMode ? labelFor(row.workMode) : "—" },
            { key: "in", header: "Clock in", render: (row) => formatTime(row.clockIn) },
            { key: "out", header: "Clock out", render: (row) => formatTime(row.clockOut) },
            { key: "hours", header: "Hours", render: (row) => formatDuration(row.clockIn, row.clockOut) },
            { key: "device", header: "Device location", render: (row) => punchLocationText(row) },
            { key: "exception", header: "Exception", render: (row) => exceptionMark(row) },
            { key: "correction", header: "Correction", render: (row) => correctionMark(state.regularizations, row.employeeId, row.date) },
            { key: "details", header: "Details", render: (row) => <Button size="sm" variant="secondary" onClick={() => setSelected(row)}>View</Button> },
          ]}
        />
        <Pager page={page.page} count={page.count} total={page.total} onPage={page.setPage} />
      </section>
      <CorrectionDialog open={open} onClose={() => setOpen(false)} onSubmitted={() => setNotice("Correction submitted. Track the status and reviewer comments under Corrections.")} />
      <RecordDialog record={selected} onClose={() => setSelected(null)} />
    </div>
  );
}

function CorrectionDialog({ open, onClose, onSubmitted }: { open: boolean; onClose: () => void; onSubmitted: () => void }) {
  const { state, user, actions } = useApp();
  const [step, setStep] = useState<"edit" | "review">("edit");
  const [date, setDate] = useState(addDays(todayIso(), -1));
  const [requestedIn, setIn] = useState(state.settings.workStart);
  const [requestedOut, setOut] = useState("");
  const [reason, setReason] = useState("");
  const [attachmentName, setAttachment] = useState("");
  const [error, setError] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  useEffect(() => {
    if (open) setStep("edit");
  }, [open]);
  if (!user) return null;
  const existing = recordOn(state, user.id, date);
  const validate = () => {
    const next: Record<string, string> = {};
    if (!date) next.date = "Choose the date to correct.";
    else if (date > todayIso()) next.date = "You can only correct a date that has already started.";
    else if (state.regularizations.some((item) => item.employeeId === user.id && item.date === date && item.status === "pending")) {
      next.date = "You already have a pending correction for this date.";
    }
    if (!requestedIn) next.in = "Enter a clock-in time.";
    if (!requestedOut) next.out = "Enter a clock-out time.";
    if (requestedIn && requestedOut && requestedOut <= requestedIn) next.out = "Clock-out must be after clock-in.";
    if (reason.trim().length < 8) next.reason = "Add a short reason (at least 8 characters).";
    setFields(next);
    setError(Object.keys(next).length ? "Fix the highlighted fields before continuing." : "");
    return Object.keys(next).length === 0;
  };
  const submit = async () => {
    setPending(true);
    const result = await actions.submitRegularization({ date, requestedIn, requestedOut, reason, attachmentName });
    setPending(false);
    if (!result.ok) {
      setStep("edit");
      setError(result.message);
      return;
    }
    setReason("");
    setAttachment("");
    setOut("");
    setError("");
    setFields({});
    onSubmitted();
    onClose();
  };
  return (
    <Modal open={open} title={step === "edit" ? "Request a correction" : "Review correction"} onClose={onClose}>
      <p className="muted">If this is approved, that day's attendance is updated. The request, including the original punches, stays in the audit trail.</p>
      {error && <Banner tone="error">{error}</Banner>}
      {step === "edit" ? (
        <>
          <Field label="Date" error={fields.date}>
            <DatePicker value={date} onChange={setDate} aria-invalid={Boolean(fields.date)} />
          </Field>
          <div className="form-grid">
            <Field label="Requested clock-in" error={fields.in}>
              <TimePicker value={requestedIn} onChange={setIn} aria-invalid={Boolean(fields.in)} />
            </Field>
            <Field label="Requested clock-out" error={fields.out}>
              <TimePicker value={requestedOut} onChange={setOut} sameAs={requestedIn} aria-invalid={Boolean(fields.out)} />
            </Field>
          </div>
          <Field label="Reason" error={fields.reason}>
            <textarea value={reason} onChange={(event) => setReason(event.target.value)} />
          </Field>
          <Field label="Attachment (optional)" hint="The file name is stored with the request. The file itself is not uploaded.">
            <input type="file" onChange={(event) => setAttachment(event.target.files?.[0]?.name ?? "")} />
          </Field>
          {attachmentName && (
            <p className="muted">Selected: {attachmentName} <Button size="sm" variant="ghost" onClick={() => setAttachment("")}>Remove</Button></p>
          )}
          <div className="actions">
            <Button variant="secondary" onClick={onClose}>Cancel</Button>
            <Button onClick={() => { if (validate()) { setError(""); setStep("review"); } }}>Review request</Button>
          </div>
        </>
      ) : (
        <>
          <dl className="dl">
            <dt>Date</dt><dd>{formatDate(date)}</dd>
            <dt>Original punches</dt><dd>{formatTime(existing?.clockIn ?? null)} – {formatTime(existing?.clockOut ?? null)}</dd>
            <dt>Requested punches</dt><dd>{formatTime(`${date}T${requestedIn}`)} – {formatTime(`${date}T${requestedOut}`)}</dd>
            <dt>Reason</dt><dd>{reason.trim()}</dd>
            <dt>Attachment</dt><dd>{attachmentName || "None"}</dd>
          </dl>
          <div className="actions">
            <Button variant="secondary" onClick={() => setStep("edit")}>Back</Button>
            <Button onClick={submit} disabled={pending}>{pending ? "Submitting…" : "Submit correction"}</Button>
          </div>
        </>
      )}
    </Modal>
  );
}

function RecordDialog({
  record,
  onClose,
  onEdit,
}: {
  record: AttendanceRecord | null;
  onClose: () => void;
  onEdit?: (person: Employee, date: string, record: AttendanceRecord | null) => void;
}) {
  const { state, user } = useApp();
  if (!record || !user) return null;
  const person = state.employees.find((item) => item.id === record.employeeId);
  const correction = latestCorrection(state.regularizations, record.employeeId, record.date);
  const reviewer = correction?.reviewerId ? state.employees.find((item) => item.id === correction.reviewerId) : null;
  const canEdit = person ? canEditEmployeeAttendance(state, user, person.id) : false;
  return (
    <Modal open title="Attendance details" onClose={onClose}>
      <dl className="dl">
        {person && person.id !== user.id && <><dt>Employee</dt><dd>{fullName(person)}</dd></>}
        <dt>Date</dt><dd>{formatDate(record.date)}</dd>
        <dt>Status</dt><dd><Mark value={record.status} /></dd>
        <dt>Work location</dt><dd>{record.workMode ? labelFor(record.workMode) : "Not recorded"}</dd>
        <dt>Clock in</dt><dd>{formatTime(record.clockIn)}</dd>
        <dt>Clock out</dt><dd>{formatTime(record.clockOut)}</dd>
        <dt>Hours</dt><dd>{formatDuration(record.clockIn, record.clockOut)}</dd>
        <dt>Source</dt><dd>{labelFor(record.source)}</dd>
        {record.note && <><dt>Note</dt><dd>{record.note}</dd></>}
        <dt>Correction</dt><dd>{correction ? <Mark value={correction.status} /> : "None"}</dd>
        {correction?.reviewComment && <><dt>Reviewer comment</dt><dd>{correction.reviewComment}</dd></>}
        {reviewer && correction?.reviewedAt && <><dt>Reviewed</dt><dd>{fullName(reviewer)} · {formatDateTime(correction.reviewedAt)}</dd></>}
      </dl>
      <LocationView label="Clock-in device location" fix={record.clockInLocation} recordId={record.id} which="in" />
      <LocationView label="Clock-out device location" fix={record.clockOutLocation} recordId={record.id} which="out" />
      <p className="muted">The selected work location is separate from the device position.</p>
      <div className="actions">
        {canEdit && person && onEdit && (
          <Button onClick={() => onEdit(person, record.date, record)}>Edit times</Button>
        )}
        <Button variant="secondary" onClick={onClose}>Close</Button>
      </div>
    </Modal>
  );
}

function AdminEditAttendanceDialog({
  open,
  person,
  date,
  record,
  onClose,
  onSaved,
}: {
  open: boolean;
  person: Employee | null;
  date: string;
  record: AttendanceRecord | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { state, actions } = useApp();
  const [clockIn, setClockIn] = useState(state.settings.workStart);
  const [clockOut, setClockOut] = useState("");
  const [workMode, setWorkMode] = useState<WorkMode>("office");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  useEffect(() => {
    if (!open) return;
    setClockIn(hhmm(record?.clockIn ?? null) || state.settings.workStart);
    setClockOut(hhmm(record?.clockOut ?? null) || "");
    setWorkMode(record?.workMode ?? "office");
    setReason("");
    setError("");
  }, [open, record, state.settings.workStart]);
  if (!person) return null;
  const submit = async () => {
    if (!clockIn) {
      setError("Enter a clock-in time.");
      return;
    }
    if (!clockOut) {
      setError("Enter a clock-out time.");
      return;
    }
    if (clockOut <= clockIn) {
      setError("Clock-out must be after clock-in.");
      return;
    }
    if (reason.trim().length < 8) {
      setError("Add a short reason (at least 8 characters) for the audit trail.");
      return;
    }
    setPending(true);
    const result = await actions.adminSetAttendance({
      employeeId: person.id,
      date,
      clockIn,
      clockOut,
      workMode,
      reason,
    });
    setPending(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    onSaved();
    onClose();
  };
  return (
    <Modal open={open} title={`Edit times · ${fullName(person)}`} onClose={onClose}>
      <p className="muted">Sets clock times for {formatDate(date)}. This is recorded as an admin correction and notifies the employee.</p>
      {error && <Banner tone="error">{error}</Banner>}
      <div className="form-grid">
        <Field label="Clock in"><TimePicker value={clockIn} onChange={setClockIn} /></Field>
        <Field label="Clock out"><TimePicker value={clockOut} onChange={setClockOut} sameAs={clockIn} /></Field>
        <Field label="Work location">
          <select value={workMode} onChange={(event) => setWorkMode(event.target.value as WorkMode)}>
            <option value="office">Office</option>
            <option value="remote">Remote</option>
            <option value="client">Client site</option>
          </select>
        </Field>
      </div>
      <Field label="Reason" hint="Shown on the audit trail and corrections history.">
        <textarea value={reason} onChange={(event) => setReason(event.target.value)} rows={3} placeholder="Why are these times being set?" />
      </Field>
      <div className="actions">
        <Button onClick={submit} disabled={pending}>{pending ? "Saving…" : "Save times"}</Button>
        <Button variant="secondary" onClick={onClose} disabled={pending}>Cancel</Button>
      </div>
    </Modal>
  );
}

function Corrections() {
  const { state, user, can, actions } = useApp();
  const [view, setView] = useState("mine");
  const [detail, setDetail] = useState<RegularizationRequest | null>(null);
  const [decision, setDecision] = useState<{ request: RegularizationRequest; kind: "approved" | "rejected" } | null>(null);
  const [inTime, setIn] = useState("");
  const [outTime, setOut] = useState("");
  const [decisionError, setDecisionError] = useState("");
  const showReview = can("attendance.review");
  const mine = user ? state.regularizations.filter((item) => item.employeeId === user.id) : [];
  const review = user ? state.regularizations.filter((item) => item.status === "pending" && canReview(state, user, item.employeeId, "attendance")) : [];
  const minePage = usePage(mine, 8, mine.map((item) => item.id + item.status).join("|"));
  const reviewPage = usePage(review, 8, review.map((item) => item.id).join("|"));
  if (!user) return null;
  const activeView = showReview && view === "review" ? "review" : "mine";
  const openDecision = (request: RegularizationRequest, kind: "approved" | "rejected") => {
    setDetail(null);
    setDecision({ request, kind });
    setIn(request.requestedIn);
    setOut(request.requestedOut);
    setDecisionError("");
  };
  return (
    <section className="panel">
      <h2>Corrections</h2>
      <p className="muted">Your own requests stay separate from requests waiting for your review. Rejected requests do not change attendance.</p>
      {showReview && (
        <Tabs
          tabs={[
            { id: "mine", label: "My requests", count: mine.length },
            { id: "review", label: "Awaiting my review", count: review.length },
          ]}
          value={activeView}
          onChange={setView}
        />
      )}
      {activeView === "mine" ? (
        <DataTable
          className="cards-on-mobile"
          caption="My correction requests"
          rows={minePage.slice}
          rowKey={(row) => row.id}
          emptyTitle="No corrections yet"
          emptyBody="Use Request correction on My attendance when a punch is missing or wrong."
          columns={[
            { key: "date", header: "Date", render: (row) => formatDate(row.date) },
            { key: "req", header: "Requested", render: (row) => `${row.requestedIn} – ${row.requestedOut}` },
            { key: "orig", header: "Original", render: (row) => `${formatTime(row.originalIn)} – ${formatTime(row.originalOut)}` },
            { key: "status", header: "Status", render: (row) => <Mark value={row.status} /> },
            { key: "comment", header: "Reviewer comment", render: (row) => row.reviewComment || "—" },
            { key: "details", header: "Details", render: (row) => <Button size="sm" variant="secondary" onClick={() => setDetail(row)}>View</Button> },
          ]}
        />
      ) : (
        <DataTable
          className="cards-on-mobile"
          caption="Corrections awaiting review"
          rows={reviewPage.slice}
          rowKey={(row) => row.id}
          emptyTitle="Nothing is waiting for you"
          emptyBody="Pending corrections assigned to you will appear here."
          columns={[
            { key: "who", header: "Employee", render: (row) => employeeName(state.employees, row.employeeId) },
            { key: "date", header: "Date", render: (row) => formatDate(row.date) },
            { key: "orig", header: "Original punches", render: (row) => `${formatTime(row.originalIn)} – ${formatTime(row.originalOut)}` },
            { key: "req", header: "Requested punches", render: (row) => `${row.requestedIn} – ${row.requestedOut}` },
            { key: "reason", header: "Reason", render: (row) => row.reason },
            { key: "submitted", header: "Submitted", render: (row) => formatDateTime(row.submittedAt) },
            { key: "status", header: "Status", render: (row) => <Mark value={row.status} /> },
            { key: "action", header: "Actions", render: (row) => (
              <div className="actions">
                <Button size="sm" variant="secondary" onClick={() => setDetail(row)}>View</Button>
                <Button size="sm" onClick={() => openDecision(row, "approved")}>Approve</Button>
                <Button size="sm" variant="danger" onClick={() => openDecision(row, "rejected")}>Reject</Button>
              </div>
            ) },
          ]}
        />
      )}
      <Pager
        page={activeView === "mine" ? minePage.page : reviewPage.page}
        count={activeView === "mine" ? minePage.count : reviewPage.count}
        total={activeView === "mine" ? minePage.total : reviewPage.total}
        onPage={activeView === "mine" ? minePage.setPage : reviewPage.setPage}
      />
      <RequestDialog request={detail} onClose={() => setDetail(null)} onDecide={openDecision} />
      <DecisionDialog
        open={Boolean(decision)}
        title={decision?.kind === "rejected" ? "Reject correction" : "Approve correction"}
        body={decision ? `${employeeName(state.employees, decision.request.employeeId)} · ${formatDate(decision.request.date)}. This decision is recorded on the request.` : ""}
        confirmLabel={decision?.kind === "rejected" ? "Reject" : "Approve"}
        tone={decision?.kind === "rejected" ? "danger" : "primary"}
        requireComment={decision?.kind === "rejected"}
        onClose={() => setDecision(null)}
        onConfirm={async (comment) => {
          if (!decision) return;
          if (decision.kind === "approved" && outTime <= inTime) {
            setDecisionError("Clock-out must be after clock-in.");
            return;
          }
          const result = await actions.decideRegularization(
            decision.request.id,
            decision.kind,
            comment,
            decision.kind === "approved" ? { requestedIn: inTime, requestedOut: outTime } : undefined,
          );
          if (!result.ok) setDecisionError(result.message);
          else setDecision(null);
        }}
      >
        {decisionError && <Banner tone="error">{decisionError}</Banner>}
        {decision?.kind === "approved" && (
          <>
            <p className="muted">You can adjust the times before approving. The original request stays on the audit trail.</p>
            <div className="form-grid">
              <Field label="Clock in"><TimePicker value={inTime} onChange={setIn} /></Field>
              <Field label="Clock out"><TimePicker value={outTime} onChange={setOut} sameAs={inTime} /></Field>
            </div>
          </>
        )}
        {decision?.kind === "rejected" && <p className="muted">A comment is required. Attendance for this day is not changed.</p>}
      </DecisionDialog>
    </section>
  );
}

function RequestDialog({
  request,
  onClose,
  onDecide,
}: {
  request: RegularizationRequest | null;
  onClose: () => void;
  onDecide: (request: RegularizationRequest, kind: "approved" | "rejected") => void;
}) {
  const { state, user } = useApp();
  if (!request || !user) return null;
  const reviewer = request.reviewerId ? state.employees.find((item) => item.id === request.reviewerId) : null;
  const attendance = state.attendance.find((item) => item.employeeId === request.employeeId && item.date === request.date);
  const allowed = request.status === "pending" && canReview(state, user, request.employeeId, "attendance");
  return (
    <Modal open title="Correction details" onClose={onClose}>
      <dl className="dl">
        <dt>Employee</dt><dd>{employeeName(state.employees, request.employeeId)}</dd>
        <dt>Date</dt><dd>{formatDate(request.date)}</dd>
        <dt>Original punches</dt><dd>{formatTime(request.originalIn)} – {formatTime(request.originalOut)}</dd>
        <dt>Requested punches</dt><dd>{request.requestedIn} – {request.requestedOut}</dd>
        {request.appliedIn && <><dt>Applied punches</dt><dd>{request.appliedIn} – {request.appliedOut}</dd></>}
        <dt>Reason</dt><dd>{request.reason}</dd>
        <dt>Attachment</dt><dd>{request.attachmentName || "None"}</dd>
        <dt>Status</dt><dd><Mark value={request.status} /></dd>
        <dt>Submitted</dt><dd>{formatDateTime(request.submittedAt)}</dd>
        {reviewer && request.reviewedAt && <><dt>Reviewed by</dt><dd>{fullName(reviewer)} · {formatDateTime(request.reviewedAt)}</dd></>}
        {request.reviewComment && <><dt>Reviewer comment</dt><dd>{request.reviewComment}</dd></>}
      </dl>
      <LocationView label="Original clock-in location" fix={request.originalClockInLocation} recordId={attendance?.id} which="in" />
      <LocationView label="Original clock-out location" fix={request.originalClockOutLocation} recordId={attendance?.id} which="out" />
      <p className="muted">Approving this correction updates the times and keeps the original device location on the punch and on this request.</p>
      <h3>Audit history</h3>
      <Timeline items={request.history.map((item) => ({
        id: item.id,
        title: item.action,
        meta: `${actorName(state.employees, item.actorId)} · ${formatDateTime(item.at)}`,
        body: item.comment,
      }))} />
      <div className="actions">
        {allowed && <Button onClick={() => onDecide(request, "approved")}>Approve</Button>}
        {allowed && <Button variant="danger" onClick={() => onDecide(request, "rejected")}>Reject</Button>}
        <Button variant="secondary" onClick={onClose}>Close</Button>
      </div>
    </Modal>
  );
}

type CellCode = "P" | "LT" | "MP" | "A" | "LV" | "WO" | "H" | "IN" | "NA" | "";

const CELL_LABELS: Record<Exclude<CellCode, "">, string> = {
  P: "Present",
  LT: "Late",
  MP: "Missed punch",
  A: "Absent",
  LV: "On leave",
  WO: "Weekly off",
  H: "Holiday",
  IN: "Not clocked in",
  NA: "Not joined",
};

interface BoardRow {
  key: string;
  person: Employee;
  date: string;
  record: AttendanceRecord | null;
  flags: DayFlags;
  code: CellCode;
  label: string;
}

const STATUS_FILTERS: Array<{ id: string; label: string; tone?: string; match: (row: BoardRow) => boolean }> = [
  { id: "all", label: "All", match: () => true },
  { id: "present", label: "Present", tone: "green", match: (row) => row.code === "P" || row.code === "LT" },
  { id: "late", label: "Late", tone: "amber", match: (row) => row.code === "LT" },
  { id: "missed", label: "Missed punch", tone: "amber", match: (row) => row.code === "MP" },
  { id: "notin", label: "Not clocked in", tone: "gray", match: (row) => row.code === "IN" },
  { id: "absent", label: "Absent", tone: "red", match: (row) => row.code === "A" },
  { id: "leave", label: "On leave", tone: "blue", match: (row) => row.code === "LV" },
  { id: "remote", label: "Remote", tone: "teal", match: (row) => row.record?.workMode === "remote" },
  { id: "off", label: "Off", tone: "gray", match: (row) => row.code === "WO" || row.code === "H" },
];

const LEGEND: Exclude<CellCode, "">[] = ["P", "LT", "MP", "A", "LV", "WO", "H"];

function cellCode(person: Employee, date: string, today: string, record: AttendanceRecord | null, flags: DayFlags): CellCode {
  if (person.joiningDate && date < person.joiningDate) return "NA";
  if (date > today) return "";
  if (flags.onLeave) return "LV";
  if (record?.status === "late") return "LT";
  if (record?.status === "present") return "P";
  if (record?.status === "incomplete") return "MP";
  if (record?.status === "holiday" || flags.holiday) return "H";
  if (flags.weeklyOff) return "WO";
  if (date === today && !record?.clockIn) return "IN";
  return "A";
}

function codeClass(code: CellCode): string {
  return `code-${code ? code.toLowerCase() : "none"}`;
}

function DayBoard({ mode }: { mode: "team" | "company" }) {
  const { state, user, can } = useApp();
  const [params] = useSearchParams();
  const today = todayIso();
  const initialDate = params.get("date");
  const starting = initialDate && /^\d{4}-\d{2}-\d{2}$/.test(initialDate) ? initialDate : today;
  const [view, setView] = useState<"day" | "month">("day");
  const [date, setDate] = useState(starting);
  const [month, setMonth] = useState(starting.slice(0, 7));
  const [department, setDepartment] = useState(params.get("department") ?? "all");
  const [location, setLocation] = useState(params.get("location") ?? "all");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [selected, setSelected] = useState<BoardRow | null>(null);
  const [editTarget, setEditTarget] = useState<BoardRow | null>(null);
  const [editNotice, setEditNotice] = useState("");
  const teamOnly = params.get("team") === "1";
  const canAdminEdit = canEditEmployeeAttendance(state, user);
  useEffect(() => {
    const nextDate = params.get("date");
    if (nextDate && /^\d{4}-\d{2}-\d{2}$/.test(nextDate)) {
      setDate(nextDate);
      setMonth(nextDate.slice(0, 7));
    }
    setDepartment(params.get("department") ?? "all");
    setLocation(params.get("location") ?? "all");
  }, [params]);
  const records = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    for (const item of state.attendance) map.set(`${item.employeeId}|${item.date}`, item);
    return map;
  }, [state.attendance]);

  const allowed = mode === "team" ? can("attendance.team") : can("attendance.company");
  const needle = query.trim().toLowerCase();
  const people = !user || !allowed ? [] : state.employees
    .filter((person) => {
      if (person.status === "inactive") return false;
      if ((mode === "team" || teamOnly) && person.managerId !== user.id) return false;
      if (department !== "all" && person.departmentId !== department) return false;
      if (location !== "all" && person.locationId !== location) return false;
      if (needle && !fullName(person).toLowerCase().includes(needle)) return false;
      return true;
    })
    .sort((a, b) => fullName(a).localeCompare(fullName(b)));

  const rowFor = (person: Employee, day: string): BoardRow => {
    const record = records.get(`${person.id}|${day}`) ?? null;
    const flags = dayFlags(state, person, day, record);
    const code = cellCode(person, day, today, record, flags);
    return { key: `${person.id}-${day}`, person, date: day, record, flags, code, label: code ? CELL_LABELS[code] : "Upcoming" };
  };

  const dayRows = view === "day" ? people.map((person) => rowFor(person, date)) : [];
  const counts: Record<string, number> = {};
  for (const filter of STATUS_FILTERS) counts[filter.id] = dayRows.filter(filter.match).length;
  const activeFilter = STATUS_FILTERS.find((item) => item.id === status) ?? STATUS_FILTERS[0];
  const rows = dayRows.filter(activeFilter.match);
  const filterKey = `${mode}|${department}|${location}|${teamOnly}|${needle}`;
  const page = usePage(rows, 15, `${filterKey}|${date}|${status}`);

  const [year, monthNumber] = month.split("-").map(Number);
  const monthDays = Array.from({ length: new Date(year, monthNumber, 0).getDate() }, (_, index) => `${month}-${String(index + 1).padStart(2, "0")}`);
  const monthPage = usePage(view === "month" ? people : [], 15, `${filterKey}|${month}`);
  const shiftMonth = (delta: number) => {
    const next = new Date(year, monthNumber - 1 + delta, 1);
    setMonth(`${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}`);
  };

  if (!user) return null;
  if (!allowed) return <Banner tone="error">You don't have access to this attendance view.</Banner>;

  const noTeam = mode === "team" && state.employees.filter((person) => person.managerId === user.id && person.status !== "inactive").length === 0;
  const offLabel = state.settings.weeklyOff.map((day) => WEEKDAYS[day]?.slice(0, 3) ?? "").filter(Boolean).join(", ") || "none";
  const editable = (row: BoardRow) => canAdminEdit && row.date <= today && row.code !== "NA" && canEditEmployeeAttendance(state, user, row.person.id);
  const openEdit = (row: BoardRow) => {
    setSelected(null);
    setEditNotice("");
    setEditTarget(row);
  };
  const openCell = (row: BoardRow) => {
    if (!row.record && editable(row)) openEdit(row);
    else setSelected(row);
  };
  const monthTotals = (cells: BoardRow[]) => ({
    present: cells.filter((row) => row.code === "P" || row.code === "LT").length,
    absent: cells.filter((row) => row.code === "A").length,
    leave: cells.filter((row) => row.code === "LV").length,
  });

  const exportRows = () => {
    if (view === "day") {
      downloadCsv(`attendance-${date}.csv`, [
        ["Employee", "Department", "Office", "Date", "Status", "Clock in", "Clock out", "Hours", "Work location"],
        ...rows.map((row) => [
          fullName(row.person),
          departmentName(state.departments, row.person.departmentId),
          officeName(state.locations, row.person.locationId),
          row.date,
          row.label,
          row.record?.clockIn ? formatTime(row.record.clockIn) : "",
          row.record?.clockOut ? formatTime(row.record.clockOut) : "",
          row.record ? formatDuration(row.record.clockIn, row.record.clockOut) : "",
          row.record?.workMode ? labelFor(row.record.workMode) : "",
        ]),
      ]);
      return;
    }
    downloadCsv(`muster-roll-${month}.csv`, [
      ["Employee", "Department", ...monthDays.map((day) => day.slice(8)), "Present", "Absent", "Leave"],
      ...people.map((person) => {
        const cells = monthDays.map((day) => rowFor(person, day));
        const totals = monthTotals(cells);
        return [fullName(person), departmentName(state.departments, person.departmentId), ...cells.map((row) => row.code), totals.present, totals.absent, totals.leave];
      }),
    ]);
  };

  return (
    <section className="panel att-board">
      <div className="att-board-head">
        <div>
          <h2>{mode === "team" ? "Team attendance" : "Company attendance"}</h2>
          <p className="muted">
            {people.length} {people.length === 1 ? "person" : "people"} · Shift {formatTime(`2000-01-01T${state.settings.workStart}`)}, {state.settings.graceMinutes} min grace · Weekly off {offLabel}
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={exportRows} disabled={people.length === 0}>
          <Download size={14} aria-hidden /> {view === "day" ? "Export" : "Muster roll"}
        </Button>
      </div>

      <div className="att-toolbar">
        <label className="att-search">
          <Search size={16} aria-hidden />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search employee" aria-label="Search employee" />
        </label>
        <div className="att-segmented" role="group" aria-label="View">
          <button type="button" aria-pressed={view === "day"} onClick={() => setView("day")}><List size={14} aria-hidden /> Day</button>
          <button type="button" aria-pressed={view === "month"} onClick={() => setView("month")}><CalendarDays size={14} aria-hidden /> Month</button>
        </div>
        {view === "day" ? (
          <div className="att-datenav">
            <button type="button" className="att-icon-btn" aria-label="Previous day" onClick={() => setDate(addDays(date, -1))}><ChevronLeft size={16} /></button>
            <DatePicker value={date} onChange={(next) => next && setDate(next)} />
            <button type="button" className="att-icon-btn" aria-label="Next day" onClick={() => setDate(addDays(date, 1))} disabled={date >= today}><ChevronRight size={16} /></button>
            <Button size="sm" variant="ghost" onClick={() => setDate(today)} disabled={date === today}>Today</Button>
          </div>
        ) : (
          <div className="att-datenav">
            <button type="button" className="att-icon-btn" aria-label="Previous month" onClick={() => shiftMonth(-1)}><ChevronLeft size={16} /></button>
            <strong className="att-month-label">{monthLabel(year, monthNumber - 1)}</strong>
            <button type="button" className="att-icon-btn" aria-label="Next month" onClick={() => shiftMonth(1)} disabled={month >= today.slice(0, 7)}><ChevronRight size={16} /></button>
            <Button size="sm" variant="ghost" onClick={() => setMonth(today.slice(0, 7))} disabled={month === today.slice(0, 7)}>This month</Button>
          </div>
        )}
        <select className="att-select" value={department} onChange={(event) => setDepartment(event.target.value)} aria-label="Department">
          <option value="all">All departments</option>
          {state.departments.filter((item) => item.active !== false).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <select className="att-select" value={location} onChange={(event) => setLocation(event.target.value)} aria-label="Office">
          <option value="all">All offices</option>
          {state.locations.filter((item) => item.active !== false).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </div>

      {view === "day" ? (
        <div className="att-chips" role="group" aria-label="Filter by status">
          {STATUS_FILTERS.filter((item) => item.id === "all" || item.id === status || counts[item.id] > 0).map((item) => (
            <button key={item.id} type="button" className="att-chip" aria-pressed={status === item.id} onClick={() => setStatus(item.id)}>
              {item.tone && <span className={`att-dot tone-${item.tone}`} aria-hidden />}
              {item.label}
              <strong>{counts[item.id]}</strong>
            </button>
          ))}
        </div>
      ) : (
        <div className="att-legend" aria-label="Legend">
          {LEGEND.map((code) => (
            <span key={code}><span className={`att-code ${codeClass(code)}`}>{code}</span>{CELL_LABELS[code]}</span>
          ))}
        </div>
      )}

      {editNotice && <Banner tone="success">{editNotice}</Banner>}

      {view === "day" ? (
        <>
          <DataTable
            className="cards-on-mobile att-table"
            caption={`${mode === "team" ? "Team" : "Company"} attendance for ${formatDate(date)}`}
            rows={page.slice}
            rowKey={(row) => row.key}
            emptyTitle={noTeam ? "No direct reports" : "No one matches"}
            emptyBody={noTeam ? "People who report to you will appear here." : "Change the date, search, or filters."}
            columns={[
              { key: "name", header: "Employee", render: (row: BoardRow) => <PersonLink name={fullName(row.person)} color={row.person.avatarColor} photoSrc={photoSrc(row.person.id, row.person.photoUpdatedAt)} to={`/people/${row.person.id}?tab=attendance`} meta={`${departmentName(state.departments, row.person.departmentId)} · ${officeName(state.locations, row.person.locationId)}`} /> },
              { key: "status", header: "Status", render: (row: BoardRow) => <span className={`att-pill ${codeClass(row.code)}`}>{row.label}</span> },
              { key: "in", header: "In", render: (row: BoardRow) => <span className="att-time">{formatTime(row.record?.clockIn ?? null)}</span> },
              { key: "out", header: "Out", render: (row: BoardRow) => <span className="att-time">{formatTime(row.record?.clockOut ?? null)}</span> },
              { key: "hours", header: "Hours", render: (row: BoardRow) => <span className="att-time">{formatDuration(row.record?.clockIn ?? null, row.record?.clockOut ?? null)}</span> },
              { key: "where", header: "Mode", render: (row: BoardRow) => row.record?.workMode ? labelFor(row.record.workMode) : <span className="faint">—</span> },
              {
                key: "actions",
                header: "",
                render: (row: BoardRow) => (
                  <div className="att-row-actions">
                    <Button size="sm" variant="ghost" onClick={() => setSelected(row)}>View</Button>
                    {editable(row) && <Button size="sm" variant="secondary" onClick={() => openEdit(row)}><Pencil size={13} aria-hidden /> Edit</Button>}
                  </div>
                ),
              },
            ]}
          />
          <Pager page={page.page} count={page.count} total={page.total} onPage={page.setPage} />
        </>
      ) : people.length === 0 ? (
        <EmptyState title={noTeam ? "No direct reports" : "No one matches"} body={noTeam ? "People who report to you will appear here." : "Change the search or filters."} />
      ) : (
        <>
          <div className="muster-wrap">
            <table className="muster">
              <caption className="sr-only">Muster roll for {monthLabel(year, monthNumber - 1)}</caption>
              <thead>
                <tr>
                  <th scope="col" className="muster-name">Employee</th>
                  {monthDays.map((day) => {
                    const weekdayIndex = weekday(day);
                    return (
                      <th key={day} scope="col" className={cx(state.settings.weeklyOff.includes(weekdayIndex) && "is-off", day === today && "is-today")}>
                        <span>{Number(day.slice(8))}</span>
                        <small>{WEEKDAYS[weekdayIndex]?.slice(0, 1)}</small>
                      </th>
                    );
                  })}
                  <th scope="col" className="muster-total" title="Present (incl. late)">P</th>
                  <th scope="col" className="muster-total" title="Absent">A</th>
                  <th scope="col" className="muster-total" title="On leave">LV</th>
                </tr>
              </thead>
              <tbody>
                {monthPage.slice.map((person) => {
                  const cells = monthDays.map((day) => rowFor(person, day));
                  const totals = monthTotals(cells);
                  return (
                    <tr key={person.id}>
                      <th scope="row" className="muster-name">
                        <Link to={`/people/${person.id}?tab=attendance`}>{fullName(person)}</Link>
                        <small>{departmentName(state.departments, person.departmentId)}</small>
                      </th>
                      {cells.map((row) => (
                        <td key={row.key} className={cx(row.flags.weeklyOff && "is-off", row.date === today && "is-today")}>
                          <button
                            type="button"
                            className={`att-code ${codeClass(row.code)}`}
                            title={`${fullName(person)} · ${formatDate(row.date)} · ${row.label}${row.record?.clockIn ? ` · ${formatTime(row.record.clockIn)}–${formatTime(row.record.clockOut)}` : ""}`}
                            aria-label={`${fullName(person)}, ${formatDate(row.date)}: ${row.label}`}
                            disabled={row.date > today || row.code === "NA"}
                            onClick={() => openCell(row)}
                          >
                            {row.code}
                          </button>
                        </td>
                      ))}
                      <td className="muster-total">{totals.present}</td>
                      <td className="muster-total">{totals.absent}</td>
                      <td className="muster-total">{totals.leave}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pager page={monthPage.page} count={monthPage.count} total={monthPage.total} onPage={monthPage.setPage} />
          {canAdminEdit && <p className="faint">Select a day to view it. Days without a punch open the time editor.</p>}
        </>
      )}

      {selected?.record && (
        <RecordDialog
          record={selected.record}
          onClose={() => setSelected(null)}
          onEdit={(person, day) => openEdit(rowFor(person, day))}
        />
      )}
      {selected && !selected.record && (
        <Modal open title="Attendance details" onClose={() => setSelected(null)}>
          <dl className="dl">
            <dt>Employee</dt><dd><Link to={`/people/${selected.person.id}?tab=attendance`}>{fullName(selected.person)}</Link></dd>
            <dt>Date</dt><dd>{formatDate(selected.date)}</dd>
            <dt>Status</dt><dd><span className={`att-pill ${codeClass(selected.code)}`}>{selected.label}</span></dd>
            <dt>Department</dt><dd>{departmentName(state.departments, selected.person.departmentId)}</dd>
            <dt>Office</dt><dd>{officeName(state.locations, selected.person.locationId)}</dd>
          </dl>
          <p className="muted">No punch recorded for this day.</p>
          <div className="actions">
            {editable(selected) && <Button onClick={() => openEdit(selected)}>Set times</Button>}
            <Button variant="secondary" onClick={() => setSelected(null)}>Close</Button>
          </div>
        </Modal>
      )}
      <AdminEditAttendanceDialog
        open={Boolean(editTarget)}
        person={editTarget?.person ?? null}
        date={editTarget?.date ?? ""}
        record={editTarget?.record ?? null}
        onClose={() => setEditTarget(null)}
        onSaved={() => setEditNotice(`Attendance times updated for ${editTarget ? fullName(editTarget.person) : "employee"}.`)}
      />
    </section>
  );
}

function Mark({ value }: { value: string }) {
  const Icon = value === "present" || value === "approved" ? Check
    : value === "late" || value === "incomplete" || value === "pending" ? AlertTriangle
    : value === "absent" || value === "rejected" ? X
    : value === "leave" ? Palmtree
    : Clock;
  return (
    <span className="status-mark">
      <Icon size={14} aria-hidden />
      <StatusBadge value={value} />
    </span>
  );
}

function exceptionMark(record: AttendanceRecord) {
  if (record.status === "late" || record.status === "incomplete" || record.status === "absent") return <Mark value={record.status} />;
  return "—";
}

function latestCorrection(items: RegularizationRequest[], employeeId: string, date: string): RegularizationRequest | null {
  const matches = items.filter((item) => item.employeeId === employeeId && item.date === date);
  return matches.find((item) => item.status === "pending") ?? [...matches].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))[0] ?? null;
}

function correctionMark(items: RegularizationRequest[], employeeId: string, date: string) {
  const correction = latestCorrection(items, employeeId, date);
  return correction ? <Mark value={correction.status} /> : "—";
}

function employeeName(people: Employee[], id: string): string {
  const person = people.find((item) => item.id === id);
  return person ? fullName(person) : "Employee";
}

function actorName(people: Employee[], id: string): string {
  return employeeName(people, id);
}

function departmentName(departments: { id: string; name: string }[], id: string): string {
  return departments.find((item) => item.id === id)?.name ?? "—";
}

function officeName(locations: { id: string; name: string }[], id: string): string {
  return locations.find((item) => item.id === id)?.name ?? "—";
}
