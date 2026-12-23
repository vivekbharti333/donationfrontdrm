import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { CookieService } from 'ngx-cookie-service';
import { Constant } from 'src/app/core/constant/constants';

export interface LeaveDetails {
  leaveTypeId: number;
  leaveType: string;
  fromDate: string;
  toDate: string;
  totalDays: number;
  isPaid: boolean;
  reason: string;
}

export type LeaveDecision = 'APPROVED' | 'REJECTED' | 'CANCELLED';
export type LeaveStatus = 'PENDING' | LeaveDecision;

export interface LeaveRecord extends LeaveDetails {
  id: number;
  userId: number;
  approvalStatus: LeaveStatus;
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

  getUserLeaveDetails(userId: number, fromDate = '', toDate = '', approvalStatus: LeaveStatus | '' = '') {
    const payload = {
      userId,
      superadminId: this.cookies.get('superadminId'),
      fromDate: fromDate || null,
      toDate: toDate || null,
      ...(approvalStatus ? { approvalStatus } : {})
    };
    return this.http.post<LeaveResponse>(Constant.Site_Url + 'getUserLeaveDetails', { payload });
  }

  updateUserLeaveStatus(userId: number, id: number, approvalStatus: LeaveDecision) {
    const payload = { userId, id, approvalStatus, superadminId: this.cookies.get('superadminId') };
    return this.http.post<LeaveResponse>(Constant.Site_Url + 'updateUserLeaveStatus', { payload });
  }

  saveLeave(userId: number, details: LeaveDetails, id?: number) {
    const payload = { ...details, ...(id ? { id } : {}), userId, superadminId: this.cookies.get('superadminId') };
    return this.http.post<LeaveResponse>(Constant.Site_Url + (id ? 'updateUserLeaveDetails' : 'addUserLeaveDetails'), { payload });
  }
}
