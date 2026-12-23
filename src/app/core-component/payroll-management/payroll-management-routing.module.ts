import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { PayrollManagementComponent } from './payroll-management.component';
import { PayrollPolicyComponent } from './payroll-policy/payroll-policy.component';
import { UserSalaryDetailsComponent } from './user-salary-details/user-salary-details.component';
import { UserLeaveDetailsComponent } from './user-leave-details/user-leave-details.component';
import { ShiftDetailsComponent } from './shift-details/shift-details.component';
import { UserMonthlyPayrollComponent } from './user-monthly-payroll/user-monthly-payroll.component';
import { UserShiftMappingComponent } from './user-shift-mapping/user-shift-mapping.component';
import { HolidayDetailsComponent } from './holiday-details/holiday-details.component';
import { LeaveTypeMasterComponent } from './leave-type-master/leave-type-master.component';
import { UserLeaveBalanceComponent } from './user-leave-balance/user-leave-balance.component';

const routes: Routes = [
  {
    path: '',
    component: PayrollManagementComponent,
    children: [
      {
        path: 'enroll-user-attendance',
        loadComponent: () => import('./attendance/enroll-user-attendance/enroll-user-attendance.component')
          .then(m => m.EnrollUserAttendanceComponent),
      },
      {
        path: 'mark-user-attendance',
        loadComponent: () => import('./attendance/mark-user-attendance/mark-user-attendance.component')
          .then(m => m.MarkUserAttendanceComponent),
      },
      {
        path: 'user-attendence-logs',
        loadComponent: () => import('./attendance/user-attendence-logs/user-attendence-logs.component')
          .then(m => m.UserAttendenceLogsComponent),
      },
      {
        path: 'attendance-summary',
        loadComponent: () => import('./attendance-summary/attendance-summary.component')
          .then(m => m.AttendanceSummaryComponent),
      },
      {
        path: 'attendance-correction',
        loadComponent: () => import('./attendance-correction/attendance-correction.component')
          .then(m => m.AttendanceCorrectionComponent),
      },
      {
        path: 'attendence-location',
        loadComponent: () => import('./attendance/attendence-location/attendence-location.component')
          .then(m => m.AttendenceLocationComponent),
      },
      {
        path: 'user-attendence-location',
        loadComponent: () => import('./attendance/user-attendence-location/user-attendence-location.component')
          .then(m => m.UserAttendenceLocationComponent),
      },
      { path: 'attendance-location', redirectTo: 'attendence-location', pathMatch: 'full' },
      {
        path: 'payroll-policy',
        component: PayrollPolicyComponent,
      },
      {
        path: 'user-salary-details',
        component: UserSalaryDetailsComponent,
      },
      {
        path: 'user-leave-details',
        component: UserLeaveDetailsComponent,
      },
      {
        path: 'user-monthly-payroll',
        component: UserMonthlyPayrollComponent,
      },
      {
        path: 'user-shift-mapping',
        component: UserShiftMappingComponent,
      },
      {
        path: 'shift-details',
        component: ShiftDetailsComponent,
      },
      {
        path: 'holiday-details',
        component: HolidayDetailsComponent,
      },
      {
        path: 'leave-type-master',
        component: LeaveTypeMasterComponent,
      },
      {
        path: 'user-leave-balance',
        component: UserLeaveBalanceComponent,
      }
    ],
  },
];


@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class PayrollManagementRoutingModule { }
