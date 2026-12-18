import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { CookieService } from 'ngx-cookie-service';
import { Constant } from 'src/app/core/constant/constants';

export interface MonthlyPayroll {
  salaryYear: number;
  salaryMonth: number;
  presentDays: number;
  halfDays: number;
  absentDays: number;
  weeklyOffDays: number;
  holidayDays: number;
  paidLeaveDays: number;
  totalWorkingHours: number;
  overtimeHours: number;
  bonus: number;
  incentive: number;
  otherDeduction: number;
}

export interface PayrollRecord extends MonthlyPayroll {
  id: number;
  totalDays: number;
  workingDays: number;
  unpaidDays: number;
  monthlySalary: number;
  perDaySalary: number;
  attendanceDeduction: number;
  overtimeAmount: number;
  netSalary: number;
  payrollStatus: string;
  paymentStatus: string;
  paymentReference?: string;
  paymentDate?: string;
}

interface PayrollResponse {
  responseCode: number;
  responseMessage: string;
  payload?: PayrollRecord;
  listPayload?: PayrollRecord[];
}

@Injectable({ providedIn: 'root' })
export class UserMonthlyPayrollService {
  constructor(private http: HttpClient, private cookies: CookieService) { }

  getUserMonthlyPayroll(userId: number, salaryYear?: number, salaryMonth?: number) {
    const payload = { userId, superadminId: this.cookies.get('superadminId'), salaryYear, salaryMonth };
    return this.http.post<PayrollResponse>(Constant.Site_Url + 'getUserMonthlyPayroll', { payload });
  }

  addUserMonthlyPayroll(userId: number, details: MonthlyPayroll) {
    const payload = { ...details, userId, superadminId: this.cookies.get('superadminId') };
    return this.http.post<PayrollResponse>(Constant.Site_Url + 'addUserMonthlyPayroll', { payload });
  }
}
