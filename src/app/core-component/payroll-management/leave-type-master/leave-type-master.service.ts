import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { CookieService } from 'ngx-cookie-service';
import { Constant } from 'src/app/core/constant/constants';

export interface LeaveTypeFields {
  leaveName: string;
  isPaid: boolean;
  annualQuota: number;
  carryForwardAllowed: boolean;
}

export interface LeaveType extends LeaveTypeFields {
  id: number;
  leaveType: string;
  active: boolean;
}

interface LeaveTypeResponse {
  responseCode: number;
  responseMessage?: string;
  payload?: LeaveType;
  listPayload?: LeaveType[];
}

@Injectable({ providedIn: 'root' })
export class LeaveTypeMasterService {
  private readonly http = inject(HttpClient);
  private readonly cookies = inject(CookieService);

  private post(endpoint: string, fields: Partial<LeaveType>) {
    const payload = { ...fields, superadminId: this.cookies.get('superadminId') };
    return this.http.post<LeaveTypeResponse>(Constant.Site_Url + endpoint, { payload });
  }

  getLeaveTypeMaster(active?: boolean) {
    return this.post('getLeaveTypeMaster', active === undefined ? {} : { active });
  }

  addLeaveTypeMaster(leaveType: string, fields: LeaveTypeFields) {
    return this.post('addLeaveTypeMaster', { ...fields, leaveType, active: true });
  }

  updateLeaveTypeMaster(id: number, fields: LeaveTypeFields) {
    return this.post('updateLeaveTypeMaster', { ...fields, id });
  }

  updateLeaveTypeStatus(id: number, active: boolean) {
    return this.post('updateLeaveTypeStatus', { id, active });
  }
}
