import { DropdownModule } from 'primeng/dropdown';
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
  imports: [CommonModule, FormsModule, ReactiveFormsModule, DropdownModule],
  templateUrl: './user-monthly-payroll.component.html',
  styleUrls: ['./user-monthly-payroll.component.scss', '../payroll-list.scss']
})
export class UserMonthlyPayrollComponent implements OnInit {
  @ViewChild('editor') editor!: ElementRef<HTMLDialogElement>;
  breakdown?: PayrollRecord;

  openNew(): void {
    this.resetDraft();
    this.year = this.today.getFullYear();
    this.month = this.today.getMonth() + 1;
    this.editor.nativeElement.showModal();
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
  private readonly today = new Date();
  year = this.today.getFullYear();
  month = this.today.getMonth() + 1;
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
    this.employee = employee;
    this.breakdown = undefined;
    this.year = this.today.getFullYear();
    this.month = this.today.getMonth() + 1;
    this.resetDraft();
    this.getUserMonthlyPayroll();
  }

  resetDraft(): void {
    this.form.reset();
    this.saveError = this.success = '';
  }

  selectPeriod(year: number, month: number): void {
    if (this.saving) return;
    this.year = year;
    this.month = month;
    this.resetDraft();
  }

  get selected(): PayrollRecord | undefined {
    return this.history.find(row => row.salaryYear === this.year && row.salaryMonth === this.month);
  }

  get calendarDays(): number {
    return Number.isInteger(this.year) && this.year >= 1000 && this.year <= 9999
      ? new Date(this.year, this.month, 0).getDate() : 0;
  }

  get workingDays(): number {
    const p = this.form.getRawValue();
    return this.calendarDays - p.weeklyOffDays - p.holidayDays;
  }

  get validationError(): string {
    if (!this.calendarDays) return 'Enter a four-digit year.';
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
    if (!this.employee || this.loading || this.saving || this.selected || this.lookupError) return;
    this.form.markAllAsTouched();
    this.saveError = this.success = '';
    if (this.validationError) return;

    this.saving = true;
    const details = { ...this.form.getRawValue(), salaryYear: this.year, salaryMonth: this.month };
    this.payroll.addUserMonthlyPayroll(this.employee.id, details)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: response => {
          this.saving = false;
          if (+response.responseCode !== 200) {
            this.saveError = response.responseMessage || 'Unable to generate payroll.';
            return;
          }
          this.editor.nativeElement.close();
          this.resetDraft();
          this.success = 'Payroll generated for ' + this.months[this.month - 1] + ' ' + this.year + '.';
          this.getUserMonthlyPayroll();
        },
        error: () => {
          this.saving = false;
          this.saveError = 'Save could not be confirmed. Refresh the history before retrying.';
          this.getUserMonthlyPayroll();
        }
      });
  }
}
