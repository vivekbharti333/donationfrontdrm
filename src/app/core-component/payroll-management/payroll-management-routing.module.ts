import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { PayrollManagementComponent } from './payroll-management.component';
import { PayrollPolicyComponent } from './payroll-policy/payroll-policy.component';
import { UserSalaryDetailsComponent } from './user-salary-details/user-salary-details.component';
import { UserLeaveDetailsComponent } from './user-leave-details/user-leave-details.component';
import { ShiftDetailsComponent } from './shift-details/shift-details.component';

import { UserMonthlyPayrollComponent } from './user-monthly-payroll/user-monthly-payroll.component';

import { UserShiftMappingComponent } from './user-shift-mapping/user-shift-mapping.component';

const routes: Routes = [
  {
    path: '',
    component: PayrollManagementComponent,
    children: [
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
      }
    ],
  },
];


@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class PayrollManagementRoutingModule { }
