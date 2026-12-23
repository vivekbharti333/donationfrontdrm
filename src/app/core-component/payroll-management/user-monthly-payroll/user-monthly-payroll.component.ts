import { DropdownModule } from 'primeng/dropdown';
import { MultiSelectModule } from 'primeng/multiselect';
import { CommonModule } from '@angular/common';
import { Component, DestroyRef, ElementRef, inject, OnInit, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { CookieService } from 'ngx-cookie-service';
import { Subscription } from 'rxjs';
import { Constant } from 'src/app/core/constant/constants';
import { UserManagementService } from '../../user-management/user-management.service';
import { PayrollRecord, UserMonthlyPayrollService } from './user-monthly-payroll.service';

interface Employee {
  id: number;
  firstName: string;
  lastName: string;
  loginId: string;
  roleType: string;
  superadminId: string;
  status: string;
}

type EmployeeOption = Pick<Employee, 'id' | 'roleType' | 'loginId'> & { name: string; label: string };

@Component({
  selector: 'app-user-monthly-payroll',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, DropdownModule, MultiSelectModule],
  templateUrl: './user-monthly-payroll.component.html',
  styleUrls: ['./user-monthly-payroll.component.scss', '../payroll-list.scss']
})
export class UserMonthlyPayrollComponent implements OnInit {
  @ViewChild('editor') editor!: ElementRef<HTMLDialogElement>;
  breakdown?: PayrollRecord;

  preview?: PayrollRecord;
  editing?: PayrollRecord;
  automatic = true;
  actionError = '';
  organizationRows?: PayrollRecord[];
  bulkScope: 'selected' | 'all' = 'selected';
  selectedIds: number[] = [];
  bulkNotice = '';
  remarks = '';
  paymentDate = '';
  paymentReference = '';
  paymentRow?: PayrollRecord;

  openNew(row?: PayrollRecord): void {
    if (this.saving || this.loading || this.lookupError || !this.employee ||
        (row && (row.userId !== this.employee.id || !this.canRecalculate(row)))) return;
    this.actionError = '';
    this.editing = row;
    this.automatic = true;
    this.resetDraft();
    this.year = row?.salaryYear ?? this.previous.getFullYear();
    this.month = row?.salaryMonth ?? this.previous.getMonth() + 1;
    this.editor.nativeElement.showModal();
  }

  canRecalculate(row: PayrollRecord): boolean {
    return row.id > 0 && !row.isLocked && row.paymentStatus === 'UNPAID' &&
      ['GENERATED', 'RECALCULATE'].includes(row.payrollStatus);
  }

  canPay(row: PayrollRecord): boolean {
    return row.id > 0 && row.isLocked === true && row.payrollStatus === 'APPROVED' && row.paymentStatus === 'UNPAID';
  }

  get paymentError(): string {
    if (!this.paymentDate || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(this.paymentDate)) return 'Enter a payment date.';
    const date = new Date(this.paymentDate + 'T00:00:00Z');
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== this.paymentDate ||
        this.paymentDate > this.today) return 'Enter a valid payment date through today (IST).';
    if (!this.paymentReference.trim() || this.paymentReference.trim().length > 100) return 'Enter a reference of up to 100 characters.';
    return '';
  }

  private readonly destroyRef = inject(DestroyRef);
  private lookup?: Subscription;
  employees: EmployeeOption[] = [];
  employee: EmployeeOption | null = null;
  history: PayrollRecord[] = [];
  loadingUsers = false;
  loading = false;
  saving = false;
  usersError = '';
  lookupError = '';
  saveError = '';
  success = '';
  readonly months = ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];
  readonly today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(new Date());
  readonly currentMonth = this.today.slice(0, 7);
  private readonly previous = new Date(+this.today.slice(0, 4), +this.today.slice(5, 7) - 1, 0);
  period = this.previous.getFullYear() + '-' + String(this.previous.getMonth() + 1).padStart(2, '0');
  year = this.previous.getFullYear();
  month = this.previous.getMonth() + 1;
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly days = [Validators.required, Validators.pattern(/^\d{1,2}$/), Validators.max(31)];
  private readonly amount = [Validators.required, Validators.pattern(/^\d{1,13}(\.\d{1,2})?$/)];
  readonly form = this.fb.group({
    presentDays: [0, this.days],
    halfDays: [0, this.days],
    absentDays: [0, this.days],
    weeklyOffDays: [0, this.days],
    holidayDays: [0, this.days],
    paidLeaveDays: [0, this.amount],
    totalWorkingHours: [0, this.amount],
    overtimeHours: [0, this.amount],
    bonus: [0, this.amount],
    incentive: [0, this.amount],
    otherDeduction: [0, this.amount]
  });

  constructor(
    private users: UserManagementService,
    private payroll: UserMonthlyPayrollService,
    private cookies: CookieService
  ) { }

  ngOnInit(): void {
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.preview = undefined);
    this.loadEmployees();
  }

  loadEmployees(): void {
    const owner = this.cookies.get('superadminId');
    if (!owner || ![Constant.mainAdmin, Constant.superAdmin].includes(this.cookies.get('roleType'))) {
      this.usersError = 'Sign in as a payroll administrator to manage monthly payroll.';
      return;
    }
    this.loadingUsers = true;
    this.usersError = '';
    this.users.getUserListToGetDataForCall().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        this.loadingUsers = false;
        if (+response.responseCode === 204) return;
        if (+response.responseCode !== 200 || !Array.isArray(response.listPayload)) {
          this.usersError = response.responseMessage || 'Unable to load employees.';
          return;
        }
        this.employees = response.listPayload
          .filter((user: Employee) => user.status === 'ACTIVE' && String(user.superadminId) === owner && user.id > 0)
          .map((user: Employee) => {
            const name = [user.firstName, user.lastName].filter(Boolean).join(' ') || user.loginId;
            return { id: user.id, loginId: user.loginId, roleType: user.roleType, name, label: name + ' - ' + user.loginId };
          });
        this.selectEmployee(this.employees[0] || null);
      },
      error: () => {
        this.loadingUsers = false;
        this.usersError = 'Unable to load employees.';
      }
    });
  }

  selectEmployee(employee: EmployeeOption | null): void {
    if (this.saving) return;
    this.editing = undefined;
    this.employee = employee;
    this.breakdown = undefined;
    this.paymentRow = undefined;
    this.actionError = '';
    this.year = this.previous.getFullYear();
    this.month = this.previous.getMonth() + 1;
    this.resetDraft();
    this.getUserMonthlyPayroll();
  }

  resetDraft(): void {
    this.preview = undefined;
    this.remarks = this.editing?.remarks || '';
    this.form.reset(this.editing || {});
    this.saveError = this.success = '';
  }

  selectPeriod(year: number, month: number): void {
    if (this.saving || this.editing) return;
    this.year = year;
    this.month = month;
    this.resetDraft();
  }

  get selected(): PayrollRecord | undefined {
    return this.history.find(row => row.salaryYear === this.year && row.salaryMonth === this.month);
  }

  get calendarDays(): number {
    return Number.isInteger(this.year) && this.year >= 1000 && this.year <= 9999 &&
      Number.isInteger(this.month) && this.month >= 1 && this.month <= 12
      ? new Date(this.year, this.month, 0).getDate() : 0;
  }

  get workingDays(): number {
    const p = this.form.getRawValue();
    return this.calendarDays - p.weeklyOffDays - p.holidayDays;
  }

  get validationError(): string {
    if (!this.calendarDays) return 'Select a month and a four-digit year.';
    if (this.remarks.length > 500) return 'Remarks cannot exceed 500 characters.';
    if (this.automatic) return new Date(this.year, this.month, 0) > this.previous ? 'Select a completed month.' : '';
    if (this.form.invalid) return 'Use whole day counts and non-negative amounts with up to two decimals.';
    const p = this.form.getRawValue();
    const remaining = this.workingDays - p.presentDays - p.absentDays - p.halfDays;
    if (this.workingDays < 1) return 'The month must have at least one working day.';
    if (remaining < 0 || p.paidLeaveDays > remaining + p.halfDays / 2) {
      return 'Attendance and paid leave exceed the working days.';
    }
    if (p.paidLeaveDays < remaining) return 'Account for all working days before generating payroll.';
    if (p.totalWorkingHours > this.calendarDays * 24 || p.overtimeHours > p.totalWorkingHours) {
      return 'Working hours must include overtime and fit within the month.';
    }
    return '';
  }

  getUserMonthlyPayroll(): void {
    this.lookup?.unsubscribe();
    this.history = [];
    this.lookupError = '';
    this.loading = false;
    if (!this.employee) return;
    this.loading = true;
    this.lookup = this.payroll.getUserMonthlyPayroll(this.employee.id)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: response => {
          this.loading = false;
          if (+response.responseCode === 204) return;
          if (+response.responseCode === 200 && Array.isArray(response.listPayload)) {
            this.history = response.listPayload;
          } else {
            this.lookupError = response.responseMessage || 'Unable to load payroll history.';
          }
        },
        error: () => {
          this.loading = false;
          this.lookupError = 'Unable to load payroll history.';
        }
      });
  }

  addUserMonthlyPayroll(): void {
    if (!this.employee || this.loading || this.saving || (this.selected && !this.editing) || this.lookupError) return;
    if (this.editing && (this.selected?.id !== this.editing.id || !this.canRecalculate(this.selected) ||
        this.editing.userId !== this.employee.id)) return;
    this.form.markAllAsTouched();
    this.saveError = this.success = '';
    if (this.validationError) return;

    this.saving = true;
    const details = { ...(!this.automatic ? this.form.getRawValue() : {}), salaryYear: this.year,
      salaryMonth: this.month, useAttendanceSummary: this.automatic,
      ...(this.remarks.trim() ? { remarks: this.remarks.trim() } : {}) };
    const previewing = !this.preview;
    this.payroll.calculate(this.employee.id, details, previewing, this.editing?.id)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: response => {
          this.saving = false;
          if (+response.responseCode !== 200) {
            this.preview = undefined;
            this.saveError = response.responseMessage || 'Unable to calculate payroll.';
            return;
          }
          if (previewing) {
            this.preview = response.payload;
            if (!this.preview) this.saveError = 'No preview returned.';
            return;
          }
          const operation = this.editing ? 'recalculated' : 'generated';
          this.organizationRows = undefined;
          this.bulkNotice = '';
          this.editing = undefined;
          this.editor.nativeElement.close();
          this.resetDraft();
          this.success = 'Payroll ' + operation + ' for ' + this.months[this.month - 1] + ' ' + this.year + '.';
          this.getUserMonthlyPayroll();
        },
        error: () => {
          this.saving = false;
          if (previewing) {
            this.saveError = 'Unable to preview payroll.';
            return;
          }
          this.preview = undefined;
          this.saveError = 'Save could not be confirmed. Refresh the history before retrying.';
          this.getUserMonthlyPayroll();
        }
      });
  }

  update(row: PayrollRecord, dialog?: HTMLDialogElement): void {
    if (this.saving || this.loading || !this.employee || row.userId !== this.employee.id ||
        !this.history.includes(row)) return;
    const payment = dialog ? { paymentDate: this.paymentDate, paymentReference: this.paymentReference.trim() } : undefined;
    if (payment) {
      if (this.paymentRow !== row || !this.canPay(row) || this.paymentError) return;
    } else if (!this.canRecalculate(row) || row.payrollStatus !== 'GENERATED') return;
    const question = payment ? 'Record full payment for ' : 'Approve and lock payroll for ';
    if (!confirm(question + this.employee.name + ' · ' + row.salaryMonth + '/' + row.salaryYear + ' · ₹' + row.netSalary + '?')) return;
    this.saving = true;
    this.actionError = this.success = '';
    this.payroll.update(row, payment).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => {
        this.saving = false;
        if (+r.responseCode !== 200) {
          this.actionError = r.responseMessage || 'Unable to update payroll.';
          return;
        }
        dialog?.close();
        this.paymentRow = undefined;
        this.organizationRows = undefined;
        this.bulkNotice = '';
        this.success = payment ? 'Payment recorded.' : 'Payroll approved.';
        this.getUserMonthlyPayroll();
      },
      error: () => {
        this.saving = false;
        dialog?.close();
        this.paymentRow = undefined;
        this.organizationRows = undefined;
        this.actionError = 'Update could not be confirmed. Check the refreshed status before retrying.';
        this.getUserMonthlyPayroll();
      }
    });
  }

  get validPeriod(): boolean {
    return /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(this.period);
  }

  get bulkError(): string {
    if (!this.validPeriod || this.period >= this.currentMonth) return 'Choose a completed month for bulk generation.';
    if (this.bulkScope === 'selected' && !this.selectedIds?.length) return 'Select employees to generate payroll.';
    return '';
  }

  get organizationTotal(): number {
    return (this.organizationRows || []).reduce((sum, row) => sum + Math.round(row.netSalary * 100), 0) / 100;
  }

  changeReportPeriod(period: string): void {
    this.period = period;
    this.organizationRows = undefined;
    this.selectedIds = [];
    this.bulkScope = 'selected';
    this.bulkNotice = this.actionError = '';
  }

  organization(generate = false): void {
    if (!this.validPeriod || this.saving || this.usersError || this.loadingUsers || (generate && this.bulkError)) return;
    const [year, month] = this.period.split('-').map(Number);
    const ids = this.bulkScope === 'all' ? undefined : this.selectedIds;
    const scope = ids ? ids.length + ' selected employees' : 'ALL eligible employees';
    if (generate && !confirm('Generate missing payroll for ' + scope + ' for ' + this.period +
        '? Existing payroll will be skipped.')) return;
    this.saving = true;
    this.actionError = this.success = '';
    this.organizationRows = undefined;
    if (generate) this.bulkNotice = '';
    const request = generate ? this.payroll.generateBulkMonthlyPayroll(year, month, ids)
      : this.payroll.getMonthlyPayrollList(year, month);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => {
        this.saving = false;
        if (+r.responseCode !== 204 && (+r.responseCode !== 200 || !Array.isArray(r.listPayload))) {
          this.actionError = r.responseMessage || 'Unable to process payroll.';
          return;
        }
        const records = r.listPayload || [];
        if (generate) {
          this.bulkNotice = records.length ? 'Generated ' + records.length + ' payroll record(s) for ' + this.period + '.'
            : 'No missing payroll records for the selected employees and month.';
          this.bulkScope = 'selected';
          this.selectedIds = [];
          this.getUserMonthlyPayroll();
          this.organization();
        } else this.organizationRows = records;
      },
      error: () => { this.saving = false; this.actionError = 'Reload the monthly list to check payroll.'; }
    });
  }

  download(row?: PayrollRecord): void {
    if (this.saving || this.usersError || (row ? !row.userId || row.payrollStatus !== 'APPROVED' : !this.validPeriod)) return;
    const [year, month] = row ? [row.salaryYear, row.salaryMonth] : this.period.split('-').map(Number);
    this.actionError = '';
    this.saving = true;
    this.payroll.download(year, month, row?.userId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => {
        this.saving = false;
        if (!blob?.size || /json|text/.test(blob.type)) {
          this.actionError = 'No file available for the selected month.';
          return;
        }
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = row ? 'salary-' + row.userId + '-' + year + '-' + month + '.pdf' : 'payroll-' + this.period + '.xlsx';
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      },
      error: err => {
        this.saving = false;
        this.actionError = err.status === 404 ? 'No payroll found for this period.' : 'Could not download the file.';
      }
    });
  }
}
