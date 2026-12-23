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
  roleType: string;
  superadminId: string;
  status: string;
}

type EmployeeOption = Pick<Employee, 'id' | 'roleType' | 'loginId'> & { name: string; label: string };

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
    this.editing = row;
    this.resetDraft();
    this.editor.nativeElement.showModal();
  }

  private readonly destroyRef = inject(DestroyRef);
  private lookup?: Subscription;
  employees: EmployeeOption[] = [];
  employee: EmployeeOption | null = null;
  history: ShiftMapping[] = [];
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
    const owner = this.cookies.get('superadminId');
    if (!owner || ![Constant.mainAdmin, Constant.superAdmin].includes(this.cookies.get('roleType'))) {
      this.usersError = 'Sign in as a payroll administrator to assign shifts.';
      return;
    }
    this.loadShifts();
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

  loadShifts(): void {
    this.loadingShifts = true;
    this.shiftError = '';
    this.shiftService.getShiftDetails().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        this.loadingShifts = false;
        if (+response.responseCode === 204) {
          this.shifts = [];
        } else if (+response.responseCode === 200 && Array.isArray(response.listPayload)) {
          this.shifts = response.listPayload;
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
    this.employee = employee;
    this.resetDraft();
    this.getUserShiftMapping();
  }

  resetDraft(): void {
    this.form.reset();
    if (this.editing) this.form.patchValue({ ...this.editing, effectiveTo: this.editing.effectiveTo || '' });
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
    if (!this.employee) return;
    this.loading = true;
    this.lookup = this.mappings.getUserShiftMapping(this.employee.id)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: response => {
          this.loading = false;
          if (+response.responseCode === 204) return;
          if (+response.responseCode === 200 && Array.isArray(response.listPayload)) {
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
    if (!this.employee || this.loading || this.saving || this.lookupError || this.loadingShifts || this.shiftError) return;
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
