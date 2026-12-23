import { DropdownModule } from 'primeng/dropdown';
import { CommonModule } from '@angular/common';
import { Component, DestroyRef, ElementRef, inject, OnInit, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { CookieService } from 'ngx-cookie-service';
import { Subscription } from 'rxjs';
import { Constant } from 'src/app/core/constant/constants';
import { UserManagementService } from '../../user-management/user-management.service';
import { LeaveDecision, LeaveRecord, LeaveStatus, UserLeaveDetailsService } from './user-leave-details.service';
import { LeaveType, LeaveTypeMasterService } from '../leave-type-master/leave-type-master.service';
import { UserLeaveBalanceService } from '../user-leave-balance/user-leave-balance.service';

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
  @ViewChild('review') review!: ElementRef<HTMLDialogElement>;
  readonly actions = { APPROVED: 'Approve', REJECTED: 'Reject', CANCELLED: 'Cancel' };
  decision?: { item: LeaveRecord; status: LeaveDecision; affectsBalance: boolean; affectsPayroll: boolean };
  checking = false;
  reviewError = '';
  remaining?: number;
  projected?: number;
  private reviewLookup?: Subscription;
  typesLoading = false;
  typesError = '';
  available?: number;

  openNew(item?: LeaveRecord): void {
    if (!this.employee || this.loading || this.saving ||
        (item && (item.approvalStatus !== 'PENDING' || item.userId !== this.employee.id))) return;
    this.editing = item;
    this.draftEmployee = this.employee;
    this.types = [];
    this.resetDraft();
    this.loadTypes();
    this.editor.nativeElement.showModal();
  }

  loadTypes(): void {
    this.typeLookup?.unsubscribe();
    this.typesLoading = true;
    this.typesError = '';
    this.typeLookup = this.leaveTypes.getLeaveTypeMaster(true).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => {
        this.typesLoading = false;
        this.types = +r.responseCode === 200 ? r.listPayload || [] : [];
        if (!this.types.length) this.typesError = +r.responseCode === 204 ? 'Configure an active leave type first.' : r.responseMessage || 'No active leave types.';
        else if (this.editing && !this.selectedType) this.saveError = 'Choose an active leave type.';
        else this.checkBalance();
      },
      error: () => {
        this.typesLoading = false;
        this.typesError = 'Unable to load leave types.';
      }
    });
  }

  private readonly destroyRef = inject(DestroyRef);
  private typeLookup?: Subscription;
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
  private balanceLookup?: Subscription;
  balance = '';

  checkBalance(): void {
    this.balanceLookup?.unsubscribe();
    this.available = undefined;
    this.balance = '';
    this.saveError = '';
    const type = this.selectedType;
    const year = +this.form.controls.fromDate.value.slice(0, 4);
    if (!this.draftEmployee || !type?.isPaid || year < 1000) return;
    this.balance = 'Checking balance…';
    this.balanceLookup = this.balances.getUserLeaveBalance(this.draftEmployee.id, year, type.id)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: r => {
          const b = r.listPayload?.[0];
          if (+r.responseCode === 200 && b) {
            this.available = b.remainingDays ?? +(b.allocatedDays - b.usedDays).toFixed(2);
            this.balance = this.available + ' days remaining in ' + year + '.';
          } else {
            this.balance = +r.responseCode === 204 ? 'Allocate a balance for ' + year + ' before approval.' : r.responseMessage || 'Balance unavailable.';
          }
        },
        error: () => this.balance = 'Balance unavailable.'
      });
  }

  types: LeaveType[] = [];
  editing?: LeaveRecord;

  get selectedType() {
    return this.types.find(t => t.leaveType === this.form.controls.leaveType.value);
  }

  changeStatus(item: LeaveRecord, status: LeaveDecision): void {
    if (!this.employee || this.saving || this.loading || item.userId !== this.employee.id || !item.id) return;
    const reverse = item.approvalStatus === 'APPROVED' && status === 'CANCELLED';
    if (item.approvalStatus !== 'PENDING' && !reverse) return;
    const affectsPayroll = reverse || status === 'APPROVED';
    this.decision = { item, status, affectsPayroll, affectsBalance: item.isPaid && affectsPayroll };
    this.success = this.reviewError = '';
    this.remaining = this.projected = undefined;
    this.review.nativeElement.showModal();
    if (status === 'APPROVED' && !item.leaveTypeId) {
      this.reviewError = 'Edit this pending request to link an active leave type before approval.';
    } else if (this.decision.affectsBalance) {
      this.checkDecisionBalance();
    }
  }

  checkDecisionBalance(): void {
    if (!this.decision?.affectsBalance || this.saving) return;
    const { item, status } = this.decision;
    if (!item.leaveTypeId) {
      this.reviewError = 'Reconcile this legacy leave balance before cancellation.';
      return;
    }
    this.reviewLookup?.unsubscribe();
    this.checking = true;
    this.reviewError = '';
    this.remaining = this.projected = undefined;
    const year = Number(item.fromDate.slice(0, 4));
    this.reviewLookup = this.balances.getUserLeaveBalance(item.userId, year, item.leaveTypeId)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: r => {
          this.checking = false;
          const b = r.listPayload?.[0];
          if (+r.responseCode !== 200 || !b) {
            this.reviewError = +r.responseCode === 204 ? 'Allocate a leave balance for ' + year + ' first.'
              : r.responseMessage || 'Unable to check the leave balance.';
            return;
          }
          this.remaining = +(b.allocatedDays - b.usedDays).toFixed(2);
          const delta = status === 'APPROVED' ? -item.totalDays : +item.totalDays;
          this.projected = +(this.remaining + delta).toFixed(2);
          if (this.projected < 0) this.reviewError = 'Insufficient leave balance for approval.';
          else if (this.projected > b.allocatedDays) this.reviewError = 'Check the used balance before reversing this leave.';
        },
        error: () => {
          this.checking = false;
          this.reviewError = 'Unable to check the leave balance.';
        }
      });
  }

  closeReview(): void {
    if (this.saving) return;
    this.reviewLookup?.unsubscribe();
    this.checking = false;
    this.decision = undefined;
    this.review.nativeElement.close();
  }

  confirmStatus(): void {
    if (!this.decision || this.saving || this.checking || this.reviewError) return;
    const { item, status, affectsBalance, affectsPayroll } = this.decision;
    if (item.userId !== this.employee?.id || (affectsBalance && this.projected === undefined)) return;
    this.saving = true;
    this.leaves.updateUserLeaveStatus(item.userId, item.id, status)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: r => {
          this.saving = false;
          if (+r.responseCode !== 200) {
            this.reviewError = r.responseMessage || 'Unable to update leave.';
            return;
          }
          this.closeReview();
          this.getUserLeaveDetails();
          this.success = 'Leave ' + status.toLowerCase() + '.' +
            (affectsPayroll ? ' Recalculate any affected payroll draft before approval.' : '');
        },
        error: () => {
          this.saving = false;
          this.reviewError = 'Change could not be confirmed. Close and refresh the history before retrying.';
        }
      });
  }

  private readonly fb = inject(FormBuilder).nonNullable;
  readonly filters = this.fb.group({ fromDate: '', toDate: '', approvalStatus: this.fb.control<LeaveStatus | ''>('') });
  readonly form = this.fb.group({
    leaveType: ['', Validators.required],
    fromDate: ['', Validators.required],
    toDate: ['', Validators.required],
    halfDay: false,
    reason: ['', Validators.maxLength(500)]
  });

  constructor(
    private users: UserManagementService,
    private leaves: UserLeaveDetailsService,
    private leaveTypes: LeaveTypeMasterService,
    private balances: UserLeaveBalanceService,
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
    this.editing = undefined;
    this.employee = employee;
    this.resetDraft();
    this.filters.reset();
    this.getUserLeaveDetails();
  }


  resetDraft(): void {
    const row = this.editing;
    this.form.reset(row ? { ...row, halfDay: +row.totalDays === 0.5, reason: row.reason || '' } : {});
    this.checkBalance();
    this.success = this.saveError = '';
  }

  getUserLeaveDetails(): void {
    if (this.saving) return;
    this.lookup?.unsubscribe();
    this.success = '';
    this.history = [];
    this.lookupError = '';
    this.loading = false;
    if (!this.employee) return;
    const { fromDate, toDate, approvalStatus } = this.filters.getRawValue();
    if (fromDate && toDate && fromDate > toDate) {
      this.lookupError = 'Filter end date cannot precede the start date.';
      return;
    }
    this.loading = true;
    this.lookup = this.leaves.getUserLeaveDetails(this.employee.id, fromDate, toDate, approvalStatus)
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
    if (this.selectedType?.isPaid && fromDate.slice(0, 4) !== toDate.slice(0, 4)) return 'Split paid leave by calendar year.';
    if (this.totalDays > 999) return 'Leave cannot exceed 999 days.';
    return '';
  }

  addUserLeaveDetails(): void {
    const employee = this.draftEmployee;
    if (!employee || this.saving || this.typesLoading ||
        (this.editing && (this.editing.userId !== employee.id || this.editing.approvalStatus !== 'PENDING' || !this.editing.id))) return;
    this.success = this.saveError = '';
    this.form.markAllAsTouched();
    if (this.form.invalid || this.periodError || !this.totalDays) return;
    const { leaveType, fromDate, toDate, reason } = this.form.getRawValue();
    const type = this.selectedType;
    if (!type) return;
    this.saving = true;
    this.leaves.saveLeave(employee.id, {
      leaveType, fromDate, toDate, totalDays: this.totalDays, leaveTypeId: type.id, isPaid: type.isPaid, reason: reason.trim()
    }, this.editing?.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        this.saving = false;
        if (+response.responseCode !== 200) {
          this.saveError = response.responseMessage || 'Unable to save leave.';
          return;
        }
        this.editor.nativeElement.close();
        const edited = !!this.editing;
        this.selectEmployee(employee);
        this.success = edited ? 'Pending leave updated.' : 'Leave submitted for approval.';
      },
      error: () => {
        this.saving = false;
        this.saveError = 'Save could not be confirmed. Check the leave history before retrying.';
      }
    });
  }
}
