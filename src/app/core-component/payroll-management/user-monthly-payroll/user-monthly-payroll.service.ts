import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { CookieService } from 'ngx-cookie-service';
import { Constant } from 'src/app/core/constant/constants';

export interface MonthlyPayroll {
  remarks?: string;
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
  userId: number;
  employeeName?: string;
  isLocked?: boolean;
  generatedBy?: string;
  approvedBy?: string;
  totalDays: number;
  workingDays: number;
  unpaidDays: number;
  paidLeavePerMonth?: number;
  autoAppliedLeaveDays?: number;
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

  calculate(userId: number, details: Pick<MonthlyPayroll, 'salaryYear' | 'salaryMonth'> &
      Partial<MonthlyPayroll> & { useAttendanceSummary: boolean }, preview: boolean, id?: number) {
    const endpoint = preview ? 'previewMonthlyPayroll' : id ? 'recalculateMonthlyPayroll' : 'addUserMonthlyPayroll';
    const payload = { ...details, ...(id ? { id } : {}), userId, superadminId: this.cookies.get('superadminId') };
    return this.http.post<PayrollResponse>(Constant.Site_Url + endpoint, { payload });
  }

  update(row: PayrollRecord, payment?: { paymentDate: string; paymentReference: string }) {
    const { id, userId, salaryMonth, salaryYear } = row;
    const payload = { id, userId, salaryMonth, salaryYear, superadminId: this.cookies.get('superadminId'),
      ...(payment ? { ...payment, paymentStatus: 'PAID' } : {}) };
    return this.http.post<PayrollResponse>(Constant.Site_Url +
      (payment ? 'updatePayrollPaymentStatus' : 'approveMonthlyPayroll'), { payload });
  }

  getMonthlyPayrollList(salaryYear: number, salaryMonth: number) {
    const payload = { salaryYear, salaryMonth, superadminId: this.cookies.get('superadminId') };
    return this.http.post<PayrollResponse>(Constant.Site_Url + 'getMonthlyPayrollList', { payload });
  }

  generateBulkMonthlyPayroll(salaryYear: number, salaryMonth: number, userIds?: number[]) {
    // Omitting userIds requests every eligible employee. An empty selection must never expand to everyone.
    const payload = { salaryYear, salaryMonth, superadminId: this.cookies.get('superadminId'),
      ...(userIds === undefined ? {} : { userIds }) };
    return this.http.post<PayrollResponse>(Constant.Site_Url + 'generateBulkMonthlyPayroll', { payload });
  }

  download(salaryYear: number, salaryMonth: number, userId?: number) {
    const payload = { salaryYear, salaryMonth, ...(userId ? { userId } : {}), superadminId: this.cookies.get('superadminId') };
    return this.http.post(Constant.Site_Url + (userId ? 'downloadSalarySlip' : 'downloadPayrollReportExcel'),
      { payload }, { responseType: 'blob' });
  }
}
