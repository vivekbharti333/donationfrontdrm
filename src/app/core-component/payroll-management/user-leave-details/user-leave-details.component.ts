import { DropdownModule } from 'primeng/dropdown';
import { CommonModule } from '@angular/common';
import { Component, DestroyRef, ElementRef, inject, OnInit, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { CookieService } from 'ngx-cookie-service';
import { Subscription } from 'rxjs';
import { Constant } from 'src/app/core/constant/constants';
import { UserManagementService } from '../../user-management/user-management.service';
import { LeaveRecord, UserLeaveDetailsService } from './user-leave-details.service';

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
  selector: 'app-user-leave-details',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, DropdownModule],
  templateUrl: './user-leave-details.component.html',
  styleUrls: ['./user-leave-details.component.scss', '../payroll-list.scss']
})
export class UserLeaveDetailsComponent implements OnInit {
  @ViewChild('editor') editor!: ElementRef<HTMLDialogElement>;

  openNew(): void {
    this.resetDraft();
    this.draftEmployee = this.employee;
    this.editor.nativeElement.showModal();
  }

  private readonly destroyRef = inject(DestroyRef);
  private lookup?: Subscription;
  draftEmployee: EmployeeOption | null = null;
  employees: EmployeeOption[] = [];
  employee: EmployeeOption | null = null;
  history: LeaveRecord[] = [];
  loadingUsers = false;
  loading = false;
  saving = false;
  usersError = '';
  lookupError = '';
  saveError = '';
  success = '';
  readonly types = ['CASUAL_LEAVE', 'SICK_LEAVE', 'EARNED_LEAVE', 'OTHER'];
  private readonly fb = inject(FormBuilder).nonNullable;
  readonly filters = this.fb.group({ fromDate: '', toDate: '' });
  readonly form = this.fb.group({
    leaveType: ['CASUAL_LEAVE', Validators.required],
    fromDate: ['', Validators.required],
    toDate: ['', Validators.required],
    halfDay: false,
    isPaid: true,
    reason: ['', Validators.maxLength(500)]
  });

  constructor(
    private users: UserManagementService,
    private leaves: UserLeaveDetailsService,
    private cookies: CookieService
  ) { }

  ngOnInit(): void {
    this.loadEmployees();
  }

  loadEmployees(): void {
    const owner = this.cookies.get('superadminId');
    if (!owner || ![Constant.mainAdmin, Constant.superAdmin].includes(this.cookies.get('roleType'))) {
      this.usersError = 'Sign in as a payroll administrator to manage leave.';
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
    this.resetDraft();
    this.filters.reset();
    this.getUserLeaveDetails();
  }


  resetDraft(): void {
    this.form.reset();
    this.success = this.saveError = '';
  }

  getUserLeaveDetails(): void {
    this.lookup?.unsubscribe();
    this.history = [];
    this.lookupError = '';
    this.loading = false;
    if (!this.employee) return;
    const { fromDate, toDate } = this.filters.getRawValue();
    if (fromDate && toDate && fromDate > toDate) {
      this.lookupError = 'Filter end date cannot precede the start date.';
      return;
    }
    this.loading = true;
    this.lookup = this.leaves.getUserLeaveDetails(this.employee.id, fromDate, toDate)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: response => {
          this.loading = false;
          if (+response.responseCode === 204) return;
          if (+response.responseCode === 200 && Array.isArray(response.listPayload)) {
            this.history = response.listPayload;
          } else {
            this.lookupError = response.responseMessage || 'Unable to load leave history.';
          }
        },
        error: () => {
          this.loading = false;
          this.lookupError = 'Unable to load leave history. Apply the filters to retry.';
        }
      });
  }

  get totalDays(): number {
    const { fromDate, toDate, halfDay } = this.form.getRawValue();
    if (!fromDate || !toDate || fromDate > toDate) return 0;
    if (halfDay) return 0.5;
    return (Date.parse(toDate) - Date.parse(fromDate)) / 86400000 + 1;
  }

  get periodError(): string {
    const { fromDate, toDate, halfDay } = this.form.getRawValue();
    if (!fromDate || !toDate) return '';
    if (fromDate > toDate) return 'End date cannot precede the start date.';
    if (halfDay && fromDate !== toDate) return 'Choose the same start and end date for half-day leave.';
    if (this.totalDays > 999) return 'Leave cannot exceed 999 days.';
    return '';
  }

  addUserLeaveDetails(): void {
    const employee = this.draftEmployee;
    if (!employee || this.saving) return;
    this.success = this.saveError = '';
    this.form.markAllAsTouched();
    if (this.form.invalid || this.periodError || !this.totalDays) return;
    const { leaveType, fromDate, toDate, isPaid, reason } = this.form.getRawValue();
    this.saving = true;
    this.leaves.addUserLeaveDetails(employee.id, {
      leaveType, fromDate, toDate, totalDays: this.totalDays, isPaid, reason: reason.trim()
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        this.saving = false;
        if (+response.responseCode !== 200) {
          this.saveError = response.responseMessage || 'Unable to save leave.';
          return;
        }
        this.editor.nativeElement.close();
        this.selectEmployee(employee);
        this.success = 'Leave submitted for approval.';
      },
      error: () => {
        this.saving = false;
        this.saveError = 'Save could not be confirmed. Check the leave history before retrying.';
      }
    });
  }
}
