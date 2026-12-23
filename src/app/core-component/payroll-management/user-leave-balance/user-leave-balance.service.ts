import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { CookieService } from 'ngx-cookie-service';
import { Constant } from 'src/app/core/constant/constants';

export interface BalanceKey {
  userId: number;
  leaveYear: number;
  leaveTypeId: number;
}

export interface LeaveBalance extends BalanceKey {
  allocatedDays: number;
  usedDays: number;
  remainingDays?: number;
}

interface BalanceResponse {
  responseCode: number;
  responseMessage?: string;
  payload?: LeaveBalance;
  listPayload?: LeaveBalance[];
}

@Injectable({ providedIn: 'root' })
export class UserLeaveBalanceService {
  private readonly http = inject(HttpClient);
  private readonly cookies = inject(CookieService);

  private post(endpoint: string, fields: Partial<LeaveBalance>) {
    const payload = { ...fields, superadminId: this.cookies.get('superadminId') };
    return this.http.post<BalanceResponse>(Constant.Site_Url + endpoint, { payload });
  }

  getUserLeaveBalance(userId: number, leaveYear: number, leaveTypeId?: number) {
    return this.post('getUserLeaveBalance', { userId, leaveYear,
      ...(leaveTypeId === undefined ? {} : { leaveTypeId }) });
  }

  addUserLeaveBalance(key: BalanceKey, allocatedDays?: number) {
    // Omit the amount to apply the quota and eligible carry-forward. Zero is an explicit override.
    return this.post('addUserLeaveBalance', allocatedDays === undefined ? key : { ...key, allocatedDays });
  }

  updateUserLeaveBalance(key: BalanceKey, allocatedDays: number) {
    return this.post('updateUserLeaveBalance', { ...key, allocatedDays });
  }
}
