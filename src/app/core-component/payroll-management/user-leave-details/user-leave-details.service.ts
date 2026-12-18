import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { CookieService } from 'ngx-cookie-service';
import { Constant } from 'src/app/core/constant/constants';

export interface LeaveDetails {
  leaveType: string;
  fromDate: string;
  toDate: string;
  totalDays: number;
  isPaid: boolean;
  reason: string;
}

export interface LeaveRecord extends LeaveDetails {
  id: number;
  approvalStatus: string;
  approvedBy?: string;
}

interface LeaveResponse {
  responseCode: number;
  responseMessage: string;
  payload?: LeaveRecord;
  listPayload?: LeaveRecord[];
}

@Injectable({ providedIn: 'root' })
export class UserLeaveDetailsService {
  constructor(private http: HttpClient, private cookies: CookieService) { }

  getUserLeaveDetails(userId: number, fromDate = '', toDate = '') {
    const payload = {
      userId,
      superadminId: this.cookies.get('superadminId'),
      fromDate: fromDate || null,
      toDate: toDate || null
    };
    return this.http.post<LeaveResponse>(Constant.Site_Url + 'getUserLeaveDetails', { payload });
  }

  addUserLeaveDetails(userId: number, details: LeaveDetails) {
    const payload = { ...details, userId, superadminId: this.cookies.get('superadminId') };
    return this.http.post<LeaveResponse>(Constant.Site_Url + 'addUserLeaveDetails', { payload });
  }
}
