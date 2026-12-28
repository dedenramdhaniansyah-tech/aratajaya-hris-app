import { MenuKey, UserRole } from '../types/hris';



export interface RoleAccessPolicy {

allowedMenus: MenuKey[];

canViewDiagnostics: boolean;

canViewActiveEmployeeCount: boolean;

canViewTeamAttendanceSummary: boolean;

canViewPayrollEstimate: boolean;

canViewCrossEntityOrg: boolean;

canViewOrgChart: boolean;

canViewEmployeeDirectory: boolean;

canSelectOtherEmployeeInAttendance: boolean;

canViewAllAttendanceRows: boolean;

canViewAuditSettings: boolean;

}



const EMPLOYEE_POLICY: RoleAccessPolicy = {

allowedMenus: ['dashboard', 'attendance', 'leave', 'sigap'],

canViewDiagnostics: false,

canViewActiveEmployeeCount: false,

canViewTeamAttendanceSummary: false,

canViewPayrollEstimate: false,

canViewCrossEntityOrg: false,

canViewOrgChart: false,

canViewEmployeeDirectory: false,

canSelectOtherEmployeeInAttendance: false,

canViewAllAttendanceRows: false,

canViewAuditSettings: false,

};



const MANAGER_SCOPE_POLICY: RoleAccessPolicy = {

allowedMenus: ['dashboard', 'employees', 'org-chart', 'attendance', 'leave', 'sigap'],

canViewDiagnostics: false,

canViewActiveEmployeeCount: true,

canViewTeamAttendanceSummary: true,

canViewPayrollEstimate: false,

canViewCrossEntityOrg: true,

canViewOrgChart: true,

canViewEmployeeDirectory: true,

canSelectOtherEmployeeInAttendance: false,

canViewAllAttendanceRows: true,

canViewAuditSettings: false,

};



const HRD_POLICY: RoleAccessPolicy = {

allowedMenus: ['dashboard', 'employees', 'org-chart', 'attendance', 'leave', 'sigap'],

canViewDiagnostics: true,

canViewActiveEmployeeCount: true,

canViewTeamAttendanceSummary: true,

canViewPayrollEstimate: false,

canViewCrossEntityOrg: true,

canViewOrgChart: true,

canViewEmployeeDirectory: true,

canSelectOtherEmployeeInAttendance: true,

canViewAllAttendanceRows: true,

canViewAuditSettings: false,

};



const EXEC_FINANCE_POLICY: RoleAccessPolicy = {

allowedMenus: [

'dashboard',

'employees',

'org-chart',

'attendance',

'leave',

'payroll',

'sigap',

'approvals',

],

canViewDiagnostics: true,

canViewActiveEmployeeCount: true,

canViewTeamAttendanceSummary: true,

canViewPayrollEstimate: true,

canViewCrossEntityOrg: true,

canViewOrgChart: true,

canViewEmployeeDirectory: true,

canSelectOtherEmployeeInAttendance: true,

canViewAllAttendanceRows: true,

canViewAuditSettings: true,

};



export function getRoleAccessPolicy(

role: UserRole,

canAccessPayrollAndApproval = false

): RoleAccessPolicy {

if (role === 'Employee') return EMPLOYEE_POLICY;

if (role === 'GM' || role === 'CFO') return EXEC_FINANCE_POLICY;

if (role === 'HRD') {

return {

...HRD_POLICY,

allowedMenus: canAccessPayrollAndApproval

? [...HRD_POLICY.allowedMenus, 'payroll', 'approvals']

: HRD_POLICY.allowedMenus,

};

}

return MANAGER_SCOPE_POLICY;

}
