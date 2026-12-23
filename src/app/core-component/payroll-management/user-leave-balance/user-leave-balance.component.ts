import { CommonModule } from '@angular/common';
import { Component, DestroyRef, ElementRef, inject, OnInit, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { CookieService } from 'ngx-cookie-service';
import { DropdownModule } from 'primeng/dropdown';
import { forkJoin, Subscription } from 'rxjs';
import { Constant } from 'src/app/core/constant/constants';
import { UserManagementService } from '../../user-management/user-management.service';
import { LeaveType, LeaveTypeMasterService } from '../leave-type-master/leave-type-master.service';
import { LeaveBalance, UserLeaveBalanceService } from './user-leave-balance.service';

interface Employee {
  id: number;
  firstName: string;
  lastName: string;
  loginId: string;
  status: string;
  superadminId: string;
}

interface BalanceRow {
  type: LeaveType;
  balance?: LeaveBalance;
}

@Component({
  selector: 'app-user-leave-balance',
  standalone: true,
  imports: [CommonModule, FormsModule, DropdownModule],
  templateUrl: './user-leave-balance.component.html',
  styleUrls: ['./user-leave-balance.component.scss', '../payroll-list.scss']
})
export class UserLeaveBalanceComponent implements OnInit {
  @ViewChild('editor') editor!: ElementRef<HTMLDialogElement>;
  private readonly destroyRef = inject(DestroyRef);
  private readonly cookies = inject(CookieService);
  private readonly users = inject(UserManagementService);
  private readonly master = inject(LeaveTypeMasterService);
  private readonly balances = inject(UserLeaveBalanceService);
  private lookup?: Subscription;
  readonly currentYear = Number(new Intl.DateTimeFormat('en-US', {
    year: 'numeric', timeZone: 'Asia/Kolkata'
  }).format(new Date()));
  year = this.currentYear;
  employees: { id: number; label: string }[] = [];
  employee?: { id: number; label: string };
  rows: BalanceRow[] = [];
  selected?: BalanceRow;
  automatic = true;
  days: number | null = null;
  loadingUsers = false;
  loading = false;
  saving = false;
  usersError = '';
  loadError = '';
  saveError = '';
  notice = '';

  ngOnInit(): void {
    this.loadEmployees();
  }

  loadEmployees(): void {
    const owner = this.cookies.get('superadminId');
    if (!owner || ![Constant.superAdmin, Constant.mainAdmin].includes(this.cookies.get('roleType'))) {
      this.usersError = 'Sign in as a payroll administrator to manage leave balances.';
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
          .filter((u: Employee) => u.status === 'ACTIVE' && String(u.superadminId) === owner && u.id > 0)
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

  get validYear(): boolean {
    return Number.isInteger(this.year) && this.year >= 1000 && this.year <= 9999;
  }

  load(): void {
    if (this.saving) return;
    this.lookup?.unsubscribe();
    this.rows = [];
    this.loading = false;
    this.loadError = this.notice = '';
    if (!this.employee || !this.validYear) return;
    this.loading = true;
    this.lookup = forkJoin({
      master: this.master.getLeaveTypeMaster(),
      balances: this.balances.getUserLeaveBalance(this.employee.id, this.year)
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ master, balances }) => {
        this.loading = false;
        for (const r of [master, balances]) {
          if (+r.responseCode !== 204 && (+r.responseCode !== 200 || !Array.isArray(r.listPayload))) {
            this.loadError = r.responseMessage || 'Unable to load leave types and balances.';
            return;
          }
        }
        const types = master.listPayload || [];
        const byType = new Map((balances.listPayload || []).map(b => [b.leaveTypeId, b]));
        this.rows = types.filter(t => (t.active && t.isPaid) || byType.has(t.id))
          .map(type => ({ type, balance: byType.get(type.id) }));
      },
      error: () => {
        this.loading = false;
        this.loadError = 'Unable to load leave types and balances.';
      }
    });
  }

  get futureCarry(): boolean {
    return !!this.selected?.type.carryForwardAllowed && this.year > this.currentYear;
  }

  open(row: BalanceRow): void {
    if (!this.employee || this.loading || this.saving || !row.type.active || !row.type.isPaid) return;
    this.selected = row;
    this.automatic = !row.balance && !this.futureCarry;
    this.days = row.balance?.allocatedDays ?? null;
    this.saveError = this.notice = '';
    this.editor.nativeElement.showModal();
  }

  get amountError(): string {
    if (this.automatic) return '';
    if (this.days === null || !/^\d+(\.\d{1,2})?$/.test(String(this.days)) || this.days > 99999.99) {
      return 'Enter 0 to 99,999.99 days with up to two decimal places.';
    }
    return this.days < (this.selected?.balance?.usedDays ?? 0) ? 'The total cannot be below the days already used.' : '';
  }

  save(): void {
    const row = this.selected;
    if (!row || !this.employee || this.saving || this.loading || !this.validYear || this.amountError) return;
    if (this.automatic && (row.balance || this.futureCarry)) return;
    const key = { userId: this.employee.id, leaveYear: this.year, leaveTypeId: row.type.id };
    const request = row.balance
      ? this.balances.updateUserLeaveBalance(key, this.days!)
      : this.balances.addUserLeaveBalance(key, this.automatic ? undefined : this.days!);
    this.saveError = '';
    this.saving = true;
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => {
        this.saving = false;
        if (+r.responseCode !== 200) {
          this.saveError = r.responseMessage || 'Unable to save this allocation.';
          return;
        }
        this.editor.nativeElement.close();
        this.selected = undefined;
        this.load();
        this.notice = row.type.leaveName + ' allocation saved for ' + this.year + '.';
      },
      error: () => {
        this.saving = false;
        this.saveError = 'Could not confirm the save. Close and refresh the list before retrying.';
      }
    });
  }
}
