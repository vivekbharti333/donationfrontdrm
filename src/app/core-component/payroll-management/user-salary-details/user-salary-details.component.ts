import { CommonModule, formatDate } from '@angular/common';
import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { CookieService } from 'ngx-cookie-service';
import { DropdownModule } from 'primeng/dropdown';
import { DialogModule } from 'primeng/dialog';
import { Subscription } from 'rxjs';
import { Constant } from 'src/app/core/constant/constants';
import { UserManagementService } from '../../user-management/user-management.service';
import { userImageSource } from '../../user-management/user-image';
import { Adjustment, SalaryDetails, SalaryListRow, UserSalaryDetailsService } from './user-salary-details.service';

interface Employee {
  id: number;
  firstName: string;
  userPicture?: string;
  service?: string;
  lastName: string;
  loginId: string;
  roleType: string;
  superadminId: string;
  status: string;
}

type EmployeeOption = Pick<Employee, 'id' | 'roleType' | 'loginId'> & { name: string; label: string; photo: string };

@Component({
  selector: 'app-user-salary-details',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, DropdownModule, DialogModule],
  templateUrl: './user-salary-details.component.html',
  styleUrls: ['./user-salary-details.component.scss', '../payroll-list.scss']
})
export class UserSalaryDetailsComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private lookup?: Subscription;
  employees: EmployeeOption[] = [];
  employee: EmployeeOption | null = null;
  current?: SalaryDetails;
  loadingUsers = false;
  loading = false;
  saving = false;
  usersError = '';
  lookupError = '';
  saveError = '';
  success = '';

  readonly form = new FormGroup({
    monthlySalary: new FormControl<number | null>(null, [
      Validators.required, Validators.pattern(/^\d{1,13}(\.\d{1,2})?$/)
    ]),
    overtimeRate: new FormControl(0, {
      nonNullable: true, validators: [Validators.required, Validators.pattern(/^\d{1,8}(\.\d{1,2})?$/)]
    }),
    effectiveFrom: new FormControl('', { nonNullable: true, validators: Validators.required }),
    effectiveTo: new FormControl('', { nonNullable: true })
  });

  constructor(
    private users: UserManagementService,
    private salaries: UserSalaryDetailsService,
    private cookies: CookieService
  ) { }

  ngOnInit(): void {
    this.loadEmployees();
  }

  loadEmployees(): void {
    const owner = this.cookies.get('superadminId');
    if (!owner || ![Constant.mainAdmin, Constant.superAdmin].includes(this.cookies.get('roleType'))) {
      this.usersError = 'Sign in as a payroll administrator to manage salaries.';
      return;
    }
    this.loadingUsers = true;
    this.usersError = '';
    this.users.getUserBySuperadminId().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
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
            const photo = userImageSource(user.userPicture, owner, user.service || this.users.loginUser?.service);
            return { id: user.id, loginId: user.loginId, roleType: user.roleType, name, photo, label: name + ' - ' + user.loginId };
          });
        this.showPage(0);
      },
      error: () => {
        this.loadingUsers = false;
        this.usersError = 'Unable to load employees.';
      }
    });
  }

  adjustments?: Adjustment[];
  adjustmentError = '';
  adjustmentId?: number;
  adjustmentMonth = '';
  adjustmentType = 'BONUS';
  amount: number | null = null;
  reason = '';

  prepareAdjustment(row?: Adjustment): void {
    this.adjustmentId = row?.id;
    this.adjustmentMonth = row ? row.salaryYear + '-' + String(row.salaryMonth).padStart(2, '0') : '';
    this.adjustmentType = row?.adjustmentType || 'BONUS';
    this.amount = row?.amount ?? null;
    this.reason = row?.reason || '';
  }

  saveAdjustment(): void {
    if (!this.amount || this.amount <= 0 || !this.adjustmentMonth) return;
    const [salaryYear, salaryMonth] = this.adjustmentMonth.split('-').map(Number);
    this.loadAdjustments({ id: this.adjustmentId, salaryYear, salaryMonth, amount: this.amount,
      adjustmentType: this.adjustmentType, reason: this.reason.trim() });
  }

  loadAdjustments(change?: Partial<Adjustment>): void {
    if (!this.employee || this.saving) return;
    if (change?.approvalStatus && !confirm('Set adjustment to ' + change.approvalStatus + '?')) return;
    this.saving = true;
    this.adjustmentError = '';
    this.salaries.adjustments(this.employee.id, change).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => {
        this.saving = false;
        if (+r.responseCode === 200 && change) {
          this.prepareAdjustment();
          this.loadAdjustments();
        } else if (!change && [200, 204].includes(+r.responseCode)) this.adjustments = r.listPayload || [];
        else this.adjustmentError = r.responseMessage || 'Could not process adjustments.';
      },
      error: () => { this.saving = false; this.adjustmentError = 'Reload to verify adjustments.'; }
    });
  }

  history: SalaryDetails[] = [];
  // SalaryHelper.history returns newest first, including deactivated periods.
  get latestPeriod(): SalaryDetails | undefined {
    return this.history[0];
  }

  editing?: SalaryDetails;

  edit(row?: SalaryDetails): void {
    this.editing = row;
    this.resetDraft();
  }

  toggle(row: SalaryDetails): void {
    if (!row.id || !this.employee || this.saving) return;
    const status = row.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    if (!confirm('Set salary starting ' + row.effectiveFrom + ' to ' + status + '?')) return;
    this.saving = true;
    this.salaries.updateUserSalaryStatus(this.employee.id, row.id, status)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: r => {
          this.saving = false;
          if (+r.responseCode !== 200) this.saveError = r.responseMessage || 'Unable to change salary status.';
          else {
            this.getUserSalaryDetails();
            this.showPage(this.page);
          }
        },
        error: () => { this.saving = false; this.saveError = 'Reload to verify salary status.'; }
      });
  }

  visible = false;
  search = '';
  page = 0;
  readonly size = 10;
  filtered: EmployeeOption[] = [];
  rows: EmployeeOption[] = [];
  rates: Record<number, (SalaryListRow & { scheduled: boolean }) | null | 'error' | undefined> = {};
  private pageRequest?: Subscription;

  today = '';

  showPage(page: number): void {
    // Match the payroll service's Asia/Kolkata business date.
    this.today = formatDate(new Date(), 'yyyy-MM-dd', 'en-US', '+0530');
    this.pageRequest?.unsubscribe();
    this.page = page;
    const query = this.search.trim().toLowerCase();
    this.filtered = this.employees.filter(e => e.label.toLowerCase().includes(query));
    this.rows = this.filtered.slice(page * this.size, (page + 1) * this.size);
    this.rates = {};
    if (!this.rows.length) return;
    const ids = this.rows.map(row => row.id);
    const markFailed = () => ids.forEach(id => this.rates[id] = 'error');
    this.pageRequest = this.salaries.getUserSalaryList(ids)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: response => {
          const rows = +response.responseCode === 204 ? [] : response.listPayload;
          if (![200, 204].includes(+response.responseCode) || !Array.isArray(rows)) {
            markFailed();
            return;
          }
          const byUser = new Map(rows.map(row => [Number(row.userId), row]));
          for (const id of ids) {
            const rate = byUser.get(Number(id));
            this.rates[id] = rate ? { ...rate, scheduled: rate.effectiveFrom > this.today } : null;
          }
        },
        error: markFailed
      });
  }

  open(employee: EmployeeOption | null): void {
    this.selectEmployee(employee);
    this.visible = true;
  }

  selectEmployee(employee: EmployeeOption | null): void {
    this.adjustments = undefined;
    this.adjustmentError = '';
    this.prepareAdjustment();
    this.employee = employee;
    this.success = '';
    this.getUserSalaryDetails();
  }

  getUserSalaryDetails(): void {
    this.lookup?.unsubscribe();
    this.history = [];
    this.editing = undefined;
    this.current = undefined;
    this.lookupError = '';
    this.loading = false;
    this.resetDraft();
    if (!this.employee) return;

    this.loading = true;
    this.lookup = this.salaries.getUserSalaryHistory(this.employee.id)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: response => {
          this.loading = false;
          if (+response.responseCode === 204) return;
          if (+response.responseCode === 200 && Array.isArray(response.listPayload)) {
            this.history = response.listPayload;
            const active = this.history.filter(row => row.status === 'ACTIVE');
            this.current = active[0];
            // History is newest first. Match the salary list's current or nearest upcoming period.
            const current = active.find(row => row.effectiveFrom <= this.today &&
              (!row.effectiveTo || row.effectiveTo >= this.today));
            const selected = current ?? active.reverse().find(row => row.effectiveFrom > this.today);
            this.edit(selected?.id ? selected : undefined);
          } else {
            this.lookupError = response.responseMessage || 'Unable to load salary.';
          }
        },
        error: () => {
          this.loading = false;
          this.lookupError = 'Unable to load salary.';
        }
      });
  }

  resetDraft(): void {
    this.saveError = '';
    this.form.reset(this.editing ? { ...this.editing, effectiveTo: this.editing.effectiveTo || '' } : {
      monthlySalary: this.current?.monthlySalary ?? null,
      overtimeRate: this.current?.overtimeRate ?? 0
    });
  }

  get periodError(): string {
    const { effectiveFrom, effectiveTo } = this.form.getRawValue();
    if (!effectiveFrom) return '';
    if (effectiveTo && effectiveTo < effectiveFrom) return 'End date must be on or after the start date.';
    if (this.editing) {
      const overlap = this.history.some(r => r.id !== this.editing?.id &&
        (!effectiveTo || r.effectiveFrom <= effectiveTo) && (!r.effectiveTo || effectiveFrom <= r.effectiveTo));
      return overlap ? 'These dates overlap another salary period. Deactivated periods still count.' : '';
    }
    const latest = this.latestPeriod;
    const boundary = latest?.effectiveTo || latest?.effectiveFrom;
    if (boundary && effectiveFrom <= boundary) {
      return 'Choose a start date after ' + boundary + '.';
    }
    return '';
  }

  addUserSalaryDetails(): void {
    if (!this.employee || this.loading || this.lookupError || this.saving) return;
    this.form.markAllAsTouched();
    const { monthlySalary, overtimeRate, effectiveFrom, effectiveTo } = this.form.getRawValue();
    if (this.form.invalid || this.periodError || monthlySalary === null) return;

    this.saving = true;
    this.success = this.saveError = '';
    this.salaries.saveSalary(this.employee.id, {
      ...(this.editing ? { id: this.editing.id } : {}),
      monthlySalary, overtimeRate, effectiveFrom, effectiveTo: effectiveTo || null
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        this.saving = false;
        if (+response.responseCode !== 200) {
          this.saveError = response.responseMessage || 'Unable to save salary.';
          return;
        }
        this.success = 'Salary saved for the period starting ' + effectiveFrom + '.';
        this.visible = false;
        this.showPage(this.page);
      },
      error: () => {
        this.saving = false;
        this.saveError = 'Could not confirm the save. Check the salary before retrying.';
      }
    });
  }
}
