import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { CookieService } from 'ngx-cookie-service';
import { Constant } from 'src/app/core/constant/constants';

export interface PayrollPolicy {
  calculationType: string;
  shiftStartTime: string;
  shiftEndTime: string;
  workingHours: number;
  fullDayHours: number;
  halfDayHours: number;
  graceMinutes: number;
  weeklyOff: string | null;
  paidLeavePerMonth: number;
  overtimeAllowed: boolean;
  effectiveFrom: string;
  effectiveTo: string | null;
}

interface PolicyResponse {
  responseCode: number;
  responseMessage: string;
  payload?: PayrollPolicy;
}

@Injectable({ providedIn: 'root' })
export class PayrollPolicyService {
  constructor(private http: HttpClient, private cookies: CookieService) { }

  getPayrollPolicy() {
    const payload = { superadminId: this.cookies.get('superadminId') };
    return this.http.post<PolicyResponse>(Constant.Site_Url + 'getPayrollPolicy', { payload });
  }

  addPayrollPolicy(policy: PayrollPolicy) {
    const payload = { ...policy, superadminId: this.cookies.get('superadminId') };
    return this.http.post<PolicyResponse>(Constant.Site_Url + 'addPayrollPolicy', { payload });
  }
}
