import { NgModule } from '@angular/core';

import { RouterModule, Routes } from '@angular/router';
import { UsesLimitComponent } from './uses-limit/uses-limit.component';
import { AutomatedReportSettingsComponent } from './automated-report-settings/automated-report-settings.component';
import { AutomatedReportHistoryComponent } from './automated-report-history/automated-report-history.component';

const routes: Routes = [
  { path: 'enroll-user-attendance', redirectTo: '/payroll-management/enroll-user-attendance', pathMatch: 'full' },
  { path: 'mark-user-attendance', redirectTo: '/payroll-management/mark-user-attendance', pathMatch: 'full' },
  { path: 'user-attendence-logs', redirectTo: '/payroll-management/user-attendence-logs', pathMatch: 'full' },
  { path: 'attendence-location', redirectTo: '/payroll-management/attendence-location', pathMatch: 'full' },
  { path: 'user-attendence-location', redirectTo: '/payroll-management/user-attendence-location', pathMatch: 'full' },
  { path: 'attendance-location', redirectTo: '/payroll-management/attendence-location', pathMatch: 'full' },
  { path: 'uses-limit', component: UsesLimitComponent },
  { path: 'automated-report-settings', component: AutomatedReportSettingsComponent },
  { path: 'automated-report-history', component: AutomatedReportHistoryComponent }
];

@NgModule({ 
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class CommonManagementRoutingModule { }
