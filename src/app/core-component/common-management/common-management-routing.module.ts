import { NgModule } from '@angular/core';

import { RouterModule, Routes } from '@angular/router';
import { EnrollUserAttendanceComponent } from './attendance/enroll-user-attendance/enroll-user-attendance.component';
import { MarkUserAttendanceComponent } from './attendance/mark-user-attendance/mark-user-attendance.component';
import { UsesLimitComponent } from './uses-limit/uses-limit.component';

const routes: Routes = [
  { path: 'enroll-user-attendance', component: EnrollUserAttendanceComponent },
  { path: 'mark-user-attendance', component: MarkUserAttendanceComponent },
  // { path: 'enroll-uses-attendance', redirectTo: 'enroll-user-attendance', pathMatch: 'full' },
  // { path: 'mark-uses-attendance', redirectTo: 'mark-user-attendance', pathMatch: 'full' },
  { path: 'enroll-user-attendance', component: EnrollUserAttendanceComponent},
  { path: 'mark-user-attendance', component: MarkUserAttendanceComponent },
  { path: 'uses-limit', component: UsesLimitComponent }
];

@NgModule({ 
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class CommonManagementRoutingModule { }
