import { defaultAutomationConfig } from "./automationDefaults";
import { COMPANY_HOLIDAYS_2026 } from "../domain/holidays";
import { defaultMasters } from "../domain/masters";
import { DEFAULT_ROLE_PERMISSIONS } from "../lib/access";
import { AVATAR_COLORS } from "../lib/palette";
import type { AppState, Employee, UserAccount } from "../types";

/** Initial login accounts. Each person chooses a password on first sign-in. */
export function seedLoginAccounts(stamp: string): UserAccount[] {
  const seeded = [
    { email: "shruti@cravingcode.in", displayName: "Shruti Jain", employeeId: "emp_shruti" },
    { email: "stuty@cravingcode.in", displayName: "Stuty Chauhan", employeeId: "emp_stuty" },
  ];
  const seen = new Set<string>();
  const accounts: UserAccount[] = [];
  for (const item of seeded) {
    const key = item.email.trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const id = `usr_${key.slice(0, key.indexOf("@"))}`;
    accounts.push({
      id,
      email: key,
      displayName: item.displayName,
      role: "hr",
      status: "active",
      departmentId: "dep_people",
      employeeId: item.employeeId,
      createdAt: stamp,
      updatedAt: stamp,
      invitedAt: stamp,
      activatedAt: stamp,
      suspendedAt: null,
      deactivatedAt: null,
      passwordHash: null,
    });
  }
  return accounts;
}

function employee(input: Employee): Employee {
  return input;
}

/** Starting workspace for a new installation. No sample people or transactions. */
export function createSeed(): AppState {
  const stamp = "2026-11-07T09:00:00.000Z";
  return {
    currentUserId: null,
    accounts: seedLoginAccounts(stamp),
    employees: [
      employee({
        id: "emp_shruti",
        employeeCode: "BE-1111",
        firstName: "Shruti",
        lastName: "Jain",
        email: "shruti@cravingcode.in",
        role: "hr",
        jobTitle: "HR admin",
        departmentId: "dep_people",
        managerId: null,
        locationId: "loc_blr",
        employmentType: "full_time",
        status: "active",
        joiningDate: "2026-11-07",
        phone: "",
        personalEmail: "",
        address: "",
        emergencyName: "",
        emergencyRelationship: "",
        emergencyPhone: "",
        emergencySecondaryName: "",
        emergencySecondaryRelationship: "",
        emergencySecondaryPhone: "",
        dateOfBirth: "",
        showBirthday: false,
        monthlyGross: 0,
        avatarColor: AVATAR_COLORS[0],
        photoUpdatedAt: null,
      }),
      employee({
        id: "emp_stuty",
        employeeCode: "BE-1112",
        firstName: "Stuty",
        lastName: "Chauhan",
        email: "stuty@cravingcode.in",
        role: "hr",
        jobTitle: "HR admin",
        departmentId: "dep_people",
        managerId: null,
        locationId: "loc_blr",
        employmentType: "full_time",
        status: "active",
        joiningDate: "2026-11-07",
        phone: "",
        personalEmail: "",
        address: "",
        emergencyName: "",
        emergencyRelationship: "",
        emergencyPhone: "",
        emergencySecondaryName: "",
        emergencySecondaryRelationship: "",
        emergencySecondaryPhone: "",
        dateOfBirth: "",
        showBirthday: false,
        monthlyGross: 0,
        avatarColor: AVATAR_COLORS[1],
        photoUpdatedAt: null,
      }),
    ],
    departments: [
      { id: "dep_people", name: "People" },
      { id: "dep_eng", name: "Engineering" },
      { id: "dep_design", name: "Design" },
      { id: "dep_fin", name: "Finance" },
      { id: "dep_sales", name: "Sales" },
      { id: "dep_work", name: "Workplace" },
    ],
    locations: [
      { id: "loc_blr", name: "Bengaluru HQ", kind: "office", city: "Bengaluru" },
      { id: "loc_noida", name: "Noida", kind: "office", city: "Noida" },
      { id: "loc_mumbai", name: "Mumbai", kind: "office", city: "Mumbai" },
      { id: "loc_remote", name: "Remote — India", kind: "remote", city: "India" },
    ],
    attendance: [],
    regularizations: [],
    leaveRequests: [],
    compOff: [],
    holidays: [...COMPANY_HOLIDAYS_2026],
    events: [],
    expenses: [],
    insurance: [],
    tickets: [],
    assets: [],
    documents: [],
    policies: [],
    acknowledgements: [],
    payrollRuns: [],
    payslips: [],
    notifications: [],
    audits: [],
    settings: {
      orgName: "Craving Code",
      currency: "INR",
      timezone: "Asia/Kolkata",
      workStart: "09:30",
      workEnd: "18:30",
      graceMinutes: 15,
      weeklyOff: [0, 6],
      payrollStartDay: 1,
      payrollEndDay: 30,
      leaveTypes: [
        { id: "casual", name: "Casual leave", paid: true, annual: 8, allowHalfDay: true, active: true },
        { id: "sick", name: "Sick leave", paid: true, annual: 10, allowHalfDay: true, active: true },
        { id: "earned", name: "Earned leave", paid: true, annual: 15, allowHalfDay: false, active: true },
        { id: "unpaid", name: "Unpaid leave", paid: false, annual: null, allowHalfDay: true, active: true },
        { id: "lop", name: "LOP", paid: false, annual: null, allowHalfDay: true, active: true },
        { id: "comp-off", name: "Comp-off", paid: true, annual: null, allowHalfDay: true, active: true },
      ],
      expenseCategories: ["Travel", "Meals", "Software", "Office supplies", "Other"],
      ticketCategories: ["HR", "Payroll", "IT", "Facilities", "Other"],
      rolePermissions: structuredClone(DEFAULT_ROLE_PERMISSIONS),
      attendanceLocationRequired: false,
      locationRetentionDays: null,
      halfDayPolicy: {
        thresholdHours: null,
        allowEmployeeRequest: true,
        effectiveDate: null,
        note: "Half-day leave uses first/second half on leave types that allow it. An hours threshold is stored only when your company configures one.",
      },
      notificationPrefs: { birthdays: true, events: true, approvals: true, attendance: true },
      employeeVisibleTabs: ["people", "attendance", "leave", "payroll", "expenses", "tickets", "assets", "policies", "reports"],
    },
    masters: defaultMasters(),
    automation: defaultAutomationConfig(),
    microsoft365: {
      enabled: false,
      tenantId: "",
      clientId: "",
      defaultOrganizerEmail: "",
      allowedOrganizerEmails: [],
      demoMode: true,
    },
  };
}
