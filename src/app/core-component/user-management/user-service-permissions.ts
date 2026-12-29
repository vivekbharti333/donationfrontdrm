import { Constant } from '../../core/constant/constants';
import { parsePermissions } from '../../core/helpers/dashboard-permissions';
import { userAttendance } from '../payroll-management/attendance/attendance-permissions';

export const payrollPermissions = [
  { value: 'user-salary-details', name: 'Salary Details', group: 'Payroll' },
  { value: 'payroll-policy', name: 'Payroll Policy', group: 'Payroll' },
  { value: 'holiday-details', name: 'Holiday Details', group: 'Payroll' },
  { value: 'leave-type-master', name: 'Leave Type Master', group: 'Payroll' },
  { value: 'user-leave-balance', name: 'User Leave Balance', group: 'Payroll' },
  { value: 'user-leave-details', name: 'Leave Details', group: 'Payroll' },
  { value: 'user-monthly-payroll', name: 'Monthly Payroll', group: 'Payroll' },
  { value: 'shift-details', name: 'Shift Details', group: 'Payroll' },
  { value: 'user-shift-mapping', name: 'Shift Assignments', group: 'Payroll' },
];

export function assignablePayrollPermissions(isMainAdmin: boolean) {
  if (isMainAdmin) return payrollPermissions;
  const granted = parsePermissions(localStorage.getItem('menuPermission'));
  return payrollPermissions.filter(option => granted.includes(option.value));
}

const schoolBasePermissions = [
  { value: 'school-dashboard', name: 'School Dashboard', group: 'Dashboard & Users' },
  { value: 'create-user', name: 'Create User', group: 'Dashboard & Users' },
  { value: 'user-list', name: 'User List', group: 'Dashboard & Users' },
  { value: 'add-student', name: 'Add Student', group: 'Dashboard & Users' },
  { value: 'student-list', name: 'Student List', group: 'Dashboard & Users' },
  { value: 'generate-school-receipt', name: 'Generate School Receipt', group: 'School Management' },
  { value: 'school-receipt-list', name: 'School Receipt List', group: 'School Management' },
  { value: 'student-academic', name: 'Student Academic', group: 'School Management' },
  { value: 'fee-type', name: 'Fee Type', group: 'School Management' },
  { value: 'fee-structure', name: 'Fee Structure', group: 'School Management' },
  { value: 'fee-assignment', name: 'Fee Assignment', group: 'School Management' },
  { value: 'grade', name: 'Grade', group: 'School Management' },
];

const studentAttendancePermissions = [
  { value: 'student-mark-attendence', name: 'Mark Attendance', group: 'Student Attendance' },
  { value: 'student-attendence-list', name: 'Attendance List', group: 'Student Attendance' },
  { value: 'student-attendence-report', name: 'Attendance Reports', group: 'Student Attendance' },
];

const schoolPermissions = [...schoolBasePermissions, ...studentAttendancePermissions];

const donationPermissions = [
  { value: 'donation-dashboard', name: 'Donation Dashboard', group: 'Dashboard & Users' },
  { value: 'create-user', name: 'Create User', group: 'Dashboard & Users' },
  { value: 'user-list', name: 'User List', group: 'Dashboard & Users' },
  { value: 'add-donation', name: 'Generate Donation Receipt', group: 'Donation Receipt & Reports' },
  { value: 'all-donation-list', name: 'Donation Receipt List', group: 'Donation Receipt & Reports' },
  { value: 'pay-mode-report', name: 'Donation Report', group: 'Donation Receipt & Reports' },
  { value: 'fundrising-officer-report', name: 'Fundraising Officer Report', group: 'Donation Receipt & Reports' },
  { value: 'program', name: 'Donation Program', group: 'Donation Program' },
];

const campaignPermissions = [
  { value: 'campaign-dashboard', name: 'Campaign Dashboard', group: 'Campaign Management' },
  { value: 'campaign-details', name: 'Campaign Details, Audience & Contacts', group: 'Campaign Management' },
  { value: 'send-campaign', name: 'Send Campaign', group: 'Campaign Management' },
  { value: 'campaign-report', name: 'Campaign Report & Recipients', group: 'Campaign Management' },
];

const userAttendanceOptions = Object.values(userAttendance).map(option => ({
  ...option, group: 'User Attendance',
}));

const automatedReportPermissions = [
  { value: 'automated-report-settings', name: 'Automated Report Settings', group: 'Donation Receipt & Reports' },
  { value: 'automated-report-history', name: 'Automated Report History', group: 'Donation Receipt & Reports' },
];

const mainAdminSchoolPermissions = [
  ...schoolBasePermissions,
  ...userAttendanceOptions,
  ...studentAttendancePermissions,
  ...payrollPermissions,
];
const mainAdminDonationPermissions = [
  ...donationPermissions,
  ...automatedReportPermissions,
  ...userAttendanceOptions,
  ...payrollPermissions,
];
const campaignUserPermissions = [...campaignPermissions, ...payrollPermissions];

// Keep option arrays stable so change detection doesn't reset picker searches.
export function permissionOptions(roleType: string, editing = false) {
  const isMainAdmin = roleType === Constant.mainAdmin;
  const payroll = assignablePayrollPermissions(isMainAdmin);
  const granted = roleType === Constant.superAdmin
    ? parsePermissions(localStorage.getItem('menuPermission'), 'SCHOOL')
    : [];
  const attendance = userAttendanceOptions.filter(option => granted.includes(option.value));
  const school = [...schoolPermissions, ...attendance, ...payroll];
  const donation = [...donationPermissions, ...payroll];
  const campaign = [...campaignPermissions, ...payroll];
  return (service: unknown) => {
    if (isMainAdmin) return mainAdminOptions(service, editing);
    switch (String(service ?? '').trim().toUpperCase()) {
      case 'SCHOOL': return school;
      case 'DONATION': return donation;
      case 'CAMPAIGN': return campaign;
      default: return [];
    }
  };
}

function mainAdminOptions(service: unknown, editing: boolean) {
  switch (String(service ?? '').trim().toUpperCase()) {
    case 'SCHOOL':
      return editing ? editSchoolPermissions : mainAdminSchoolPermissions;
    case 'DONATION':
      return mainAdminDonationPermissions;
    case 'CAMPAIGN':
      return editing ? editCampaignPermissions : campaignUserPermissions;
    default:
      return editing ? automatedReportPermissions : [];
  }
}

const editSchoolPermissions = [...mainAdminSchoolPermissions, ...automatedReportPermissions];
const editCampaignPermissions = [...campaignUserPermissions, ...automatedReportPermissions];
