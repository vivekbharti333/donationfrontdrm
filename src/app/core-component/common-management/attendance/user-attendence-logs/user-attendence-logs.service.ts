import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Constant } from 'src/app/core/constant/constants';
import { CookieService } from 'ngx-cookie-service';

export type PunchType = 'IN' | 'OUT';

export interface AttendanceLog {
  id: number;
  loginId: string;
  superadminId: string;
  attendanceDate: string | null;
  punchInTime: string | null;
  punchOutTime: string | null;
  punchInLocation: string | null;
  punchOutLocation: string | null;
  punchInStatus: string | null;
  punchOutStatus: string | null;
}

interface AttendanceLogResponse {
  responseCode: number;
  listPayload?: AttendanceLog[];
}

@Injectable({ providedIn: 'root' })
export class UserAttendenceLogsService {
  constructor(
    private readonly http: HttpClient,
    private readonly cookieService: CookieService,
  ) {}

  getAttendancePhoto(id: number, requestFor: PunchType, loginId: string) {
    return this.http.post<{ responseCode: number; payload?: string }>(
      Constant.Site_Url + 'getAttendancePhoto',
      { payload: { id, requestFor, loginId, superadminId: this.cookieService.get('superadminId') } },
    );
  }

  getAttendanceLog(loginId: string) {
    return this.http.post<AttendanceLogResponse>(
      Constant.Site_Url + 'getAttendanceLog',
      {
        payload: {
          loginId,
          superadminId: this.cookieService.get('superadminId'),
        },
      },
    );
  }
}
