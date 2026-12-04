import { NgModule } from '@angular/core';

import { RouterModule, Routes } from '@angular/router';

import { EnrollUserAttendanceComponent } from './attendance/enroll-user-attendance/enroll-user-attendance.component';
import { MarkUserAttendanceComponent } from './attendance/mark-user-attendance/mark-user-attendance.component';

import { UsesLimitComponent } from './uses-limit/uses-limit.component';

const routes: Routes = [
  { path: 'enroll-uses-attendance', component: EnrollUserAttendanceComponent },
  { path: 'mark-uses-attendance', component: MarkUserAttendanceComponent },
  { path: 'uses-limit', component: UsesLimitComponent }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class CommonManagementRoutingModule { }
