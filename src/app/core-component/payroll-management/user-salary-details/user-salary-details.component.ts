import { CommonModule } from '@angular/common';
import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { CookieService } from 'ngx-cookie-service';
import { DropdownModule } from 'primeng/dropdown';
import { DialogModule } from 'primeng/dialog';
import { catchError, from, mergeMap, map, of, Subscription } from 'rxjs';
import { Constant } from 'src/app/core/constant/constants';
import { UserManagementService } from '../../user-management/user-management.service';
import { SalaryDetails, UserSalaryDetailsService } from './user-salary-details.service';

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
        this.showPage(0);
      },
      error: () => {
        this.loadingUsers = false;
        this.usersError = 'Unable to load employees.';
      }
    });
  }

  visible = false;
  search = '';
  page = 0;
  readonly size = 10;
  filtered: EmployeeOption[] = [];
  rows: EmployeeOption[] = [];
  rates: Record<number, SalaryDetails | null | 'error' | undefined> = {};
  private pageRequest?: Subscription;

  showPage(page: number): void {
    this.pageRequest?.unsubscribe();
    this.page = page;
    const query = this.search.trim().toLowerCase();
    this.filtered = this.employees.filter(e => e.label.toLowerCase().includes(query));
    this.rows = this.filtered.slice(page * this.size, (page + 1) * this.size);
    this.rates = {};
    this.pageRequest = from(this.rows).pipe(
      mergeMap(e => this.salaries.getUserSalaryDetails(e.id).pipe(
        map(r => ({ id: e.id, rate: +r.responseCode === 204 ? null :
          +r.responseCode === 200 && r.payload ? r.payload : 'error' as const })),
        catchError(() => of({ id: e.id, rate: 'error' as const }))
      ), 3),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(({ id, rate }) => this.rates[id] = rate);
  }

  open(employee: EmployeeOption | null): void {
    this.selectEmployee(employee);
    this.visible = true;
  }

  selectEmployee(employee: EmployeeOption | null): void {
    this.employee = employee;
    this.success = '';
    this.getUserSalaryDetails();
  }

  getUserSalaryDetails(): void {
    this.lookup?.unsubscribe();
    this.current = undefined;
    this.lookupError = '';
    this.loading = false;
    this.resetDraft();
    if (!this.employee) return;

    this.loading = true;
    this.lookup = this.salaries.getUserSalaryDetails(this.employee.id)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: response => {
          this.loading = false;
          if (+response.responseCode === 204) return;
          if (+response.responseCode === 200 && response.payload) {
            this.current = response.payload;
            this.resetDraft();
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
    this.form.reset({
      monthlySalary: this.current?.monthlySalary ?? null,
      overtimeRate: this.current?.overtimeRate ?? 0
    });
  }

  get periodError(): string {
    const { effectiveFrom, effectiveTo } = this.form.getRawValue();
    if (!effectiveFrom) return '';
    if (effectiveTo && effectiveTo < effectiveFrom) return 'End date must be on or after the start date.';
    if (this.current && effectiveFrom <= (this.current.effectiveTo || this.current.effectiveFrom)) {
      return 'Choose a start date after ' + (this.current.effectiveTo || this.current.effectiveFrom) + '.';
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
    this.salaries.addUserSalaryDetails(this.employee.id, {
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
