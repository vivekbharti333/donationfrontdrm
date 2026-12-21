import { NgModule } from '@angular/core';

import { RouterModule, Routes } from '@angular/router';
import { EnrollUserAttendanceComponent } from './attendance/enroll-user-attendance/enroll-user-attendance.component';
import { MarkUserAttendanceComponent } from './attendance/mark-user-attendance/mark-user-attendance.component';
import { UserAttendenceLogsComponent } from './attendance/user-attendence-logs/user-attendence-logs.component';
import { AttendenceLocationComponent } from './attendance/attendence-location/attendence-location.component';
import { UserAttendenceLocationComponent } from './attendance/user-attendence-location/user-attendence-location.component';
import { UsesLimitComponent } from './uses-limit/uses-limit.component';
import { AutomatedReportSettingsComponent } from './automated-report-settings/automated-report-settings.component';
import { AutomatedReportHistoryComponent } from './automated-report-history/automated-report-history.component';

const routes: Routes = [
  // { path: 'enroll-user-attendance', component: EnrollUserAttendanceComponent },
  // { path: 'mark-user-attendance', component: MarkUserAttendanceComponent },
  { path: 'enroll-user-attendance', component: EnrollUserAttendanceComponent},
  { path: 'mark-user-attendance', component: MarkUserAttendanceComponent },
  { path: 'user-attendence-logs', component: UserAttendenceLogsComponent },
  { path: 'attendence-location', component: AttendenceLocationComponent },
  { path: 'attendance-location', component: AttendenceLocationComponent },
  { path: 'user-attendence-location', component: UserAttendenceLocationComponent },
  { path: 'uses-limit', component: UsesLimitComponent },
  { path: 'automated-report-settings', component: AutomatedReportSettingsComponent },
  { path: 'automated-report-history', component: AutomatedReportHistoryComponent }
];

@NgModule({ 
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class CommonManagementRoutingModule { }
