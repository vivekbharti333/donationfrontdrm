import { CommonModule } from '@angular/common';
import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { CookieService } from 'ngx-cookie-service';
import { DropdownModule } from 'primeng/dropdown';
import { Subscription } from 'rxjs';
import { Constant } from 'src/app/core/constant/constants';
import { UserManagementService } from '../../user-management/user-management.service';
import { AttendanceSummaryService, DailySummary, MonthlySummary, SummaryPeriod } from './attendance-summary.service';

interface Employee {
  id: number;
  firstName: string;
  lastName: string;
  loginId: string;
  status: string;
  superadminId: string;
}

interface EmployeeOption {
  id: number;
  label: string;
}

function validDate(value: string): boolean {
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

@Component({
  selector: 'app-attendance-summary',
  standalone: true,
  imports: [CommonModule, FormsModule, DropdownModule],
  templateUrl: './attendance-summary.component.html',
  styleUrls: ['./attendance-summary.component.scss', '../payroll-list.scss']
})
export class AttendanceSummaryComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly users = inject(UserManagementService);
  private readonly service = inject(AttendanceSummaryService);
  private readonly cookies = inject(CookieService);
  private lookup = new Subscription();
  readonly today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(new Date());
  readonly currentMonth = this.today.slice(0, 7);
  readonly metrics: { key: keyof MonthlySummary; label: string }[] = [
    { key: 'totalDays', label: 'Calendar days' }, { key: 'workingDays', label: 'Working days' },
    { key: 'presentDays', label: 'Present' }, { key: 'halfDays', label: 'Half days' },
    { key: 'absentDays', label: 'Absent' }, { key: 'weeklyOffDays', label: 'Weekly off' },
    { key: 'holidayDays', label: 'Paid holidays' }, { key: 'paidLeaveDays', label: 'Paid leave' },
    { key: 'unpaidLeaveDays', label: 'Unpaid leave / holidays' }, { key: 'unpaidDays', label: 'Total unpaid days' },
    { key: 'totalWorkingHours', label: 'Hours worked' }, { key: 'overtimeHours', label: 'Overtime hours' }
  ];

  employees: EmployeeOption[] = [];
  employee?: EmployeeOption;
  mode: 'month' | 'day' | 'range' = 'month';
  month = this.currentMonth;
  day = this.today;
  fromDate = this.currentMonth + '-01';
  toDate = this.today;
  rows: DailySummary[] = [];
  totals?: MonthlySummary;
  loadingUsers = false;
  loading = false;
  loadingMonth = false;
  saving = false;
  usersError = '';
  dailyError = '';
  monthlyError = '';
  actionError = '';
  notice = '';

  ngOnInit(): void {
    this.loadEmployees();
  }

  loadEmployees(): void {
    const owner = this.cookies.get('superadminId');
    if (!owner || ![Constant.superAdmin, Constant.mainAdmin].includes(this.cookies.get('roleType'))) {
      this.usersError = 'Sign in as a payroll administrator to manage attendance summaries.';
      return;
    }
    this.loadingUsers = true;
    this.usersError = '';
    this.users.getUserListToGetDataForCall().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => {
        this.loadingUsers = false;
        if (+r.responseCode === 204) return;
        if (+r.responseCode !== 200 || !Array.isArray(r.listPayload)) {
          this.usersError = r.responseMessage || 'Unable to load employees.';
          return;
        }
        this.employees = r.listPayload
          .filter((u: Employee) => u.id > 0 && u.status === 'ACTIVE' && String(u.superadminId) === owner)
          .map((u: Employee) => ({ id: u.id, label: [u.firstName, u.lastName, u.loginId].filter(Boolean).join(' ') }));
        this.employee = this.employees[0];
        this.load();
      },
      error: () => {
        this.loadingUsers = false;
        this.usersError = 'Unable to load employees.';
      }
    });
  }

  get periodError(): string {
    if (this.mode === 'month') {
      return validDate(this.month + '-01') && this.month <= this.currentMonth ? '' : 'Choose the current month or an earlier month.';
    }
    if (this.mode === 'day') return validDate(this.day) && this.day <= this.today ? '' : 'Choose a date through today.';
    if (!validDate(this.fromDate) || !validDate(this.toDate)) return 'Choose both dates.';
    if (this.toDate < this.fromDate) return 'End date cannot precede start date.';
    if (this.toDate > this.today) return 'End date cannot be in the future.';
    return (Date.parse(this.toDate) - Date.parse(this.fromDate)) / 86400000 >= 366 ? 'Select up to 366 days.' : '';
  }

  private get period(): SummaryPeriod {
    if (this.mode === 'day') return { attendanceDate: this.day };
    if (this.mode === 'range') return { fromDate: this.fromDate, toDate: this.toDate };
    const [salaryYear, salaryMonth] = this.month.split('-').map(Number);
    return { salaryYear, salaryMonth };
  }

  get canWrite(): boolean {
    return !!this.employee && !this.loading && !this.loadingMonth && !this.saving &&
      !this.dailyError && !this.periodError && !this.usersError;
  }

  load(): void {
    if (this.saving) return;
    this.lookup.unsubscribe();
    this.lookup = new Subscription();
    this.rows = [];
    this.totals = undefined;
    this.loading = this.loadingMonth = false;
    this.dailyError = this.monthlyError = this.actionError = this.notice = '';
    if (!this.employee || this.periodError) return;
    const userId = this.employee.id;
    const period = this.period;
    this.loading = true;
    this.lookup.add(this.service.getDailyAttendanceSummary(userId, period)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: r => {
          this.loading = false;
          if (+r.responseCode === 204) return;
          if (+r.responseCode === 200 && Array.isArray(r.listPayload)) this.rows = r.listPayload;
          else this.dailyError = r.responseMessage || 'Unable to load attendance records.';
        },
        error: () => {
          this.loading = false;
          this.dailyError = 'Unable to load attendance records. Refresh to retry.';
        }
      }));
    if (!('salaryMonth' in period)) return;
    this.loadingMonth = true;
    this.lookup.add(this.service.getMonthlyAttendanceSummary(userId, period)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: r => {
          this.loadingMonth = false;
          if (+r.responseCode === 200 && r.payload) this.totals = r.payload;
          else this.monthlyError = r.responseMessage || 'No monthly totals available.';
        },
        error: () => {
          this.loadingMonth = false;
          this.monthlyError = 'Unable to load monthly totals. Refresh to retry.';
        }
      }));
  }

  calculate(replace: boolean): void {
    if (!this.canWrite || !this.employee) return;
    const period = this.period;
    const label = this.mode === 'day' ? this.day : this.mode === 'range' ? this.fromDate + ' to ' + this.toDate
      : this.month === this.currentMonth ? this.month + '-01 to ' + this.today : this.month;
    const action = replace ? 'Replace saved summaries and fill missing days' : 'Generate missing summaries only';
    if (!confirm(action + ' for ' + this.employee.label + ' (' + label + ')?')) return;
    this.saving = true;
    this.actionError = this.notice = '';
    const request = replace ? this.service.recalculateAttendanceSummary(this.employee.id, period)
      : this.service.generateDailyAttendanceSummary(this.employee.id, period);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => {
        this.saving = false;
        if (+r.responseCode !== 200) {
          this.actionError = r.responseMessage || 'Unable to process attendance.';
          return;
        }
        this.load();
        this.notice = replace ? 'Attendance recalculated.' : 'Missing attendance summaries generated.';
      },
      error: () => {
        this.saving = false;
        this.actionError = 'Could not confirm the change. Refresh the records before retrying.';
      }
    });
  }

  duration(minutes: number): string {
    return Math.floor(minutes / 60) + 'h ' + minutes % 60 + 'm';
  }
}
