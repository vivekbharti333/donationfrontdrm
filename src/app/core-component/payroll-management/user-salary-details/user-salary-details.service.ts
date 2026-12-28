import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { CookieService } from 'ngx-cookie-service';
import { Constant } from 'src/app/core/constant/constants';

export interface SalaryDetails {
  id?: number;
  status?: string;
  monthlySalary: number;
  overtimeRate: number;
  effectiveFrom: string;
  effectiveTo: string | null;
}

export interface Adjustment {
  id: number;
  salaryYear: number;
  salaryMonth: number;
  adjustmentType: string;
  amount: number;
  reason?: string;
  approvalStatus: string;
  monthlyPayrollId?: number;
}

export interface SalaryListRow extends SalaryDetails {
  userId: number;
}

interface SalaryResponse<T = SalaryDetails> {
  responseCode: number;
  responseMessage: string;
  listPayload?: T[];
  payload?: SalaryDetails;
}

@Injectable({ providedIn: 'root' })
export class UserSalaryDetailsService {
  constructor(private http: HttpClient, private cookies: CookieService) { }

  getUserSalaryList(userIds: number[]) {
    const payload = { userIds, superadminId: this.cookies.get('superadminId') };
    return this.http.post<SalaryResponse<SalaryListRow>>(
      Constant.Site_Url + 'getUserSalaryList', { payload });
  }

  getUserSalaryDetails(userId: number) {
    const payload = { userId, superadminId: this.cookies.get('superadminId') };
    return this.http.post<SalaryResponse>(Constant.Site_Url + 'getUserSalaryDetails', { payload });
  }

  adjustments(userId: number, details: Partial<Adjustment> = {}) {
    const endpoint = details.approvalStatus ? 'updateUserSalaryAdjustmentStatus'
      : details.id ? 'updateUserSalaryAdjustment' : details.adjustmentType ? 'addUserSalaryAdjustment' : 'getUserSalaryAdjustment';
    const payload = { ...details, userId, superadminId: this.cookies.get('superadminId') };
    return this.http.post<{ responseCode: number; responseMessage: string; listPayload?: Adjustment[] }>(
      Constant.Site_Url + endpoint, { payload });
  }

  getUserSalaryHistory(userId: number) {
    const payload = { userId, superadminId: this.cookies.get('superadminId') };
    return this.http.post<SalaryResponse>(Constant.Site_Url + 'getUserSalaryHistory', { payload });
  }

  updateUserSalaryStatus(userId: number, id: number, status: string) {
    const payload = { userId, id, status, superadminId: this.cookies.get('superadminId') };
    return this.http.post<SalaryResponse>(Constant.Site_Url + 'updateUserSalaryStatus', { payload });
  }

  saveSalary(userId: number, details: SalaryDetails) {
    const payload = {
      ...details,
      userId,
      superadminId: this.cookies.get('superadminId'),
      salaryType: 'MONTHLY'
    };
    return this.http.post<SalaryResponse>(Constant.Site_Url + (details.id ? 'updateUserSalaryDetails' : 'addUserSalaryDetails'), { payload });
  }
}
