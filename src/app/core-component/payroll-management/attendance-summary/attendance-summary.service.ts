import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { CookieService } from 'ngx-cookie-service';
import { Constant } from 'src/app/core/constant/constants';

export interface SummaryMonth {
  salaryYear: number;
  salaryMonth: number;
}

export type SummaryPeriod = SummaryMonth | { attendanceDate: string } | { fromDate: string; toDate: string };

export interface DailySummary {
  attendanceDate: string;
  attendanceStatus: string;
  firstPunchIn?: string | null;
  lastPunchOut?: string | null;
  workedMinutes: number;
  lateMinutes: number;
  overtimeMinutes: number;
}

export interface MonthlySummary {
  totalDays: number;
  workingDays: number;
  presentDays: number;
  halfDays: number;
  absentDays: number;
  weeklyOffDays: number;
  holidayDays: number;
  paidLeaveDays: number;
  unpaidLeaveDays: number;
  unpaidDays: number;
  unresolvedDays: number;
  totalWorkingHours: number;
  overtimeHours: number;
}

interface SummaryResponse {
  responseCode: number;
  responseMessage?: string;
  listPayload?: DailySummary[];
  payload?: MonthlySummary;
}

@Injectable({ providedIn: 'root' })
export class AttendanceSummaryService {
  private readonly http = inject(HttpClient);
  private readonly cookies = inject(CookieService);

  private post(endpoint: string, userId: number, period: SummaryPeriod) {
    const payload = { ...period, userId, superadminId: this.cookies.get('superadminId') };
    return this.http.post<SummaryResponse>(Constant.Site_Url + endpoint, { payload });
  }

  getDailyAttendanceSummary(userId: number, period: SummaryPeriod) {
    return this.post('getDailyAttendanceSummary', userId, period);
  }

  getMonthlyAttendanceSummary(userId: number, month: SummaryMonth) {
    return this.post('getMonthlyAttendanceSummary', userId, month);
  }

  generateDailyAttendanceSummary(userId: number, period: SummaryPeriod) {
    return this.post('generateDailyAttendanceSummary', userId, period);
  }

  recalculateAttendanceSummary(userId: number, period: SummaryPeriod) {
    return this.post('recalculateAttendanceSummary', userId, period);
  }
}
