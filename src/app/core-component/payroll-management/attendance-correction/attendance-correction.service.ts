import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { CookieService } from 'ngx-cookie-service';
import { Constant } from 'src/app/core/constant/constants';
import { DailySummary } from '../attendance-summary/attendance-summary.service';

export interface AttendanceCorrection {
  userId: number;
  attendanceDate: string;
  punchIn: string;
  punchOut: string;
  reason: string;
}

interface CorrectionResponse {
  responseCode: number;
  responseMessage?: string;
  payload?: DailySummary;
}

@Injectable({ providedIn: 'root' })
export class AttendanceCorrectionService {
  private readonly http = inject(HttpClient);
  private readonly cookies = inject(CookieService);

  correctUserAttendance(correction: AttendanceCorrection) {
    const payload = { ...correction, superadminId: this.cookies.get('superadminId') };
    return this.http.post<CorrectionResponse>(Constant.Site_Url + 'correctUserAttendance', { payload });
  }
}
