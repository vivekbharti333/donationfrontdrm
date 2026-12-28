import { DropdownModule } from 'primeng/dropdown';
import { CommonModule } from '@angular/common';
import { Component, DestroyRef, ElementRef, inject, OnInit, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { CookieService } from 'ngx-cookie-service';
import { ShiftDetailsService, ShiftRecord } from '../shift-details/shift-details.service';
import { Subscription } from 'rxjs';
import { Constant } from 'src/app/core/constant/constants';
import { UserManagementService } from '../../user-management/user-management.service';
import { ShiftMapping, UserShiftMappingService } from './user-shift-mapping.service';

interface Employee {
  id: number;
  firstName: string;
  lastName: string;
  loginId: string;
  userCode?: string;
  mobileNo?: string;
  roleType: string;
  superadminId: string;
  status: string;
}

type EmployeeOption = Pick<Employee, 'id' | 'roleType' | 'loginId' | 'userCode' | 'mobileNo'> & {
  name: string; label: string; historyError: string; active: boolean;
};

@Component({
  selector: 'app-user-shift-mapping',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, DropdownModule],
  templateUrl: './user-shift-mapping.component.html',
  styleUrls: ['./user-shift-mapping.component.scss', '../payroll-list.scss']
})
export class UserShiftMappingComponent implements OnInit {
  @ViewChild('editor') editor!: ElementRef<HTMLDialogElement>;

  editing?: ShiftMapping;

  openNew(row?: ShiftMapping): void {
    if (this.saving || this.loadingUsers || !this.employee || (row && !this.canAssign)) return;
    this.editing = row;
    this.resetDraft();
    this.loadShifts();
    this.editor.nativeElement.showModal();
  }

  private readonly destroyRef = inject(DestroyRef);
  private lookup?: Subscription;
  employees: EmployeeOption[] = [];
  employee: EmployeeOption | null = null;

  get canAssign(): boolean {
    return !!this.employee?.active && !this.employee.historyError;
  }

  get assignmentNotice(): string {
    if (!this.employee) return '';
    return this.employee.historyError || (this.employee.active ? '' :
      'This user is inactive. You can view past shifts, but only active users can receive a shift.');
  }

  history: ShiftMapping[] = [];
  private readonly indiaDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' });
  private today = this.indiaDate.format(new Date());

  assignmentPeriod(item: ShiftMapping): string {
    if (item.effectiveFrom > this.today) return 'Upcoming';
    if (item.effectiveTo && item.effectiveTo < this.today) return 'Expired';
    return 'Current';
  }
  loadingUsers = false;
  loading = false;
  saving = false;
  usersError = '';
  lookupError = '';
  saveError = '';
  success = '';
  shifts: ShiftRecord[] = [];
  loadingShifts = false;
  shiftError = '';
  readonly form = inject(FormBuilder).nonNullable.group({
    shiftId: [0, Validators.min(1)],
    effectiveFrom: ['', Validators.required],
    effectiveTo: ['']
  });

  constructor(
    private users: UserManagementService,
    private mappings: UserShiftMappingService,
    private shiftService: ShiftDetailsService,
    private cookies: CookieService
  ) { }

  ngOnInit(): void {
    this.loadEmployees();
  }

  loadEmployees(): void {
    if (this.loadingUsers || this.saving) return;
    const owner = this.cookies.get('superadminId');
    const role = this.cookies.get('roleType');
    if (!owner || ![Constant.mainAdmin, Constant.superAdmin].includes(role)) {
      this.usersError = 'Sign in as a payroll administrator to assign shifts.';
      return;
    }
    this.loadingUsers = true;
    this.usersError = '';
    this.users.getUserBySuperadminId().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        this.loadingUsers = false;
        const code = Number(response?.responseCode);
        if (code !== 204 && (code !== 200 || !Array.isArray(response.listPayload))) {
          this.usersError = response?.responseMessage || 'Unable to load employees.';
          return;
        }
        const all: Employee[] = code === 204 ? [] : response.listPayload;
        const seen = new Set<number>();
        this.employees = all.filter(user => {
          const id = Number(user.id);
          if (!Number.isSafeInteger(id) || id <= 0) return true;
          if (seen.has(id)) return false;
          seen.add(id);
          return true;
        }).map(user => {
          const id = Number(user.id);
          const name = [user.firstName, user.lastName].filter(Boolean).join(' ');
          const display = [name, user.loginId].filter(Boolean).join(' - ') || 'User #' + user.id;
          const active = String(user.status).trim().toUpperCase() === 'ACTIVE';
          const historyError = !Number.isSafeInteger(id) || id <= 0 ? 'This user has no valid employee ID.'
            : !user.superadminId ? 'This user has no organization assigned.'
            : String(user.superadminId).trim() !== owner.trim() ? 'This user belongs to another organization.' : '';
          return { id, name, loginId: user.loginId, roleType: user.roleType, active,
            userCode: user.userCode, mobileNo: user.mobileNo,
            historyError, label: active ? display : display + ' (Inactive)' };
        });
        const selected = this.employees.find(user => user.id === this.employee?.id);
        const first = this.employees.find(user => !user.historyError && user.active);
        this.selectEmployee(selected ?? first ?? this.employees.find(user => !user.historyError) ?? this.employees[0] ?? null);
      },
      error: () => {
        this.loadingUsers = false;
        this.usersError = 'Unable to load employees.';
      }
    });
  }

  loadShifts(): void {
    if (this.loadingShifts || this.saving) return;
    this.shifts = [];
    this.loadingShifts = true;
    this.shiftError = '';
    this.shiftService.getShiftDetails(undefined, 'ACTIVE').pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        this.loadingShifts = false;
        if (+response.responseCode === 204) {
          this.shifts = [];
        } else if (+response.responseCode === 200 && Array.isArray(response.listPayload)) {
          this.shifts = response.listPayload.map(shift => ({ ...shift, id: Number(shift.id) }));
          if (!this.selectedShift) this.form.controls.shiftId.setValue(0);
        } else {
          this.shiftError = response.responseMessage || 'Unable to load shifts.';
        }
      },
      error: () => {
        this.loadingShifts = false;
        this.shiftError = 'Unable to load shifts.';
      }
    });
  }

  selectEmployee(employee: EmployeeOption | null): void {
    if (this.saving) return;
    const shiftId = this.editor?.nativeElement.open && !this.editing ? this.form.controls.shiftId.value : 0;
    this.editing = undefined;
    this.employee = employee;
    this.resetDraft();
    if (shiftId) this.form.controls.shiftId.setValue(shiftId);
    this.getUserShiftMapping();
  }

  resetDraft(): void {
    this.form.reset();
    if (this.editing) this.form.patchValue({ ...this.editing, shiftId: Number(this.editing.shiftId), effectiveTo: this.editing.effectiveTo || '' });
    this.success = this.saveError = '';
  }

  get selectedShift(): ShiftRecord | undefined {
    return this.shifts.find(shift => shift.id === this.form.controls.shiftId.value);
  }

  get periodError(): string {
    const { shiftId, effectiveFrom, effectiveTo } = this.form.getRawValue();
    if (!effectiveFrom) return '';
    if (effectiveTo && effectiveTo < effectiveFrom) return 'End date cannot precede the start date.';
    for (const row of this.history) {
      if (this.editing && row.id === this.editing.id) continue;
      if ((row.effectiveTo && row.effectiveTo < effectiveFrom) ||
          (effectiveTo && row.effectiveFrom > effectiveTo)) continue;
      if (this.editing || row.effectiveTo || row.effectiveFrom >= effectiveFrom) {
        return 'These dates overlap an existing shift assignment.';
      }
      if (row.shiftId === shiftId) return 'This shift is already assigned to the employee.';
    }
    return '';
  }

  get previousShift(): ShiftMapping | undefined {
    const { effectiveFrom, shiftId } = this.form.getRawValue();
    if (this.editing || !shiftId || this.periodError) return undefined;
    return this.history.find(row => !row.effectiveTo && row.effectiveFrom < effectiveFrom);
  }

  getUserShiftMapping(): void {
    this.lookup?.unsubscribe();
    this.history = [];
    this.lookupError = '';
    this.loading = false;
    if (!this.employee || this.employee.historyError) return;
    this.loading = true;
    this.lookup = this.mappings.getUserShiftMapping(this.employee.id)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: response => {
          this.loading = false;
          if (+response.responseCode === 204) return;
          if (+response.responseCode === 200 && Array.isArray(response.listPayload)) {
            this.today = this.indiaDate.format(new Date());
            this.history = response.listPayload;
          } else {
            this.lookupError = response.responseMessage || 'Unable to load shift assignments.';
          }
        },
        error: () => {
          this.loading = false;
          this.lookupError = 'Unable to load shift assignments.';
        }
      });
  }

  addUserShiftMapping(): void {
    if (!this.employee || !this.canAssign || this.loading || this.saving ||
        this.lookupError || this.loadingShifts || this.shiftError) return;
    this.success = this.saveError = '';
    this.form.markAllAsTouched();
    if (this.form.invalid || !this.selectedShift || this.periodError) return;

    const { shiftId, effectiveFrom, effectiveTo } = this.form.getRawValue();
    this.saving = true;
    this.mappings.addUserShiftMapping(this.employee.id, { shiftId, effectiveFrom, effectiveTo: effectiveTo || null }, this.editing?.id)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: response => {
          this.saving = false;
          if (+response.responseCode !== 200) {
            this.saveError = response.responseMessage || 'Unable to assign shift.';
            return;
          }
          this.editing = undefined;
          this.resetDraft();
          this.editor.nativeElement.close();
          this.success = 'Shift assigned from ' + effectiveFrom + '.';
          this.getUserShiftMapping();
        },
        error: () => {
          this.saving = false;
          this.saveError = 'Save could not be confirmed. Check the refreshed history before retrying.';
          this.getUserShiftMapping();
        }
      });
  }
}
