import { CommonModule } from '@angular/common';
import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { CookieService } from 'ngx-cookie-service';
import { DropdownModule } from 'primeng/dropdown';
import { Subscription } from 'rxjs';
import { Constant } from 'src/app/core/constant/constants';
import { UserManagementService } from '../../user-management/user-management.service';
import { AttendanceSummaryService, DailySummary } from '../attendance-summary/attendance-summary.service';
import { AttendanceCorrectionService } from './attendance-correction.service';

interface Employee {
  id: number;
  firstName: string;
  lastName: string;
  loginId: string;
  status: string;
  superadminId: string;
}

const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/;

function withSeconds(value: string): string {
  return value.length === 5 ? value + ':00' : value;
}

function punchTime(value?: string | null): string {
  const time = value?.split(/[T ]/)[1]?.slice(0, 8) || '';
  return timePattern.test(time) ? withSeconds(time) : '';
}

@Component({
  selector: 'app-attendance-correction',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, DropdownModule],
  templateUrl: './attendance-correction.component.html',
  styleUrls: ['./attendance-correction.component.scss', '../payroll-list.scss']
})
export class AttendanceCorrectionComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly cookies = inject(CookieService);
  private readonly users = inject(UserManagementService);
  private readonly summaries = inject(AttendanceSummaryService);
  private readonly corrections = inject(AttendanceCorrectionService);
  private lookup?: Subscription;
  readonly yesterday = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' })
    .format(new Date(Date.now() - 86400000));
  readonly form = inject(FormBuilder).nonNullable.group({
    punchIn: ['', [Validators.required, Validators.pattern(timePattern)]],
    punchOut: ['', [Validators.required, Validators.pattern(timePattern)]],
    reason: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(500)]]
  });
  employees: { id: number; label: string }[] = [];
  employee?: { id: number; label: string };
  day = this.yesterday;
  summary?: DailySummary;
  loadingUsers = false;
  loading = false;
  ready = false;
  saving = false;
  usersError = '';
  lookupError = '';
  saveError = '';
  notice = '';

  ngOnInit(): void {
    this.loadEmployees();
  }

  loadEmployees(): void {
    const owner = this.cookies.get('superadminId');
    if (!owner || ![Constant.superAdmin, Constant.mainAdmin].includes(this.cookies.get('roleType'))) {
      this.usersError = 'Sign in as a payroll administrator to correct attendance.';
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

  get validDay(): boolean {
    if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(this.day) || this.day > this.yesterday) return false;
    const date = new Date(this.day + 'T00:00:00Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === this.day;
  }

  load(): void {
    if (this.saving) return;
    this.lookup?.unsubscribe();
    this.ready = this.loading = false;
    this.lookupError = this.notice = '';
    this.summary = undefined;
    this.reset();
    if (!this.employee || !this.validDay) return;
    this.loading = true;
    this.lookup = this.summaries.getDailyAttendanceSummary(this.employee.id, { attendanceDate: this.day })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: r => {
          this.loading = false;
          if (+r.responseCode === 200 && Array.isArray(r.listPayload)) {
            this.summary = r.listPayload[0];
            if (this.summary && this.summary.attendanceDate !== this.day) {
              this.lookupError = 'The returned summary does not match the selected date. Refresh to retry.';
              return;
            }
          } else if (+r.responseCode !== 204) {
            this.lookupError = r.responseMessage || 'Unable to load attendance.';
            return;
          }
          this.reset();
          this.ready = true;
        },
        error: () => {
          this.loading = false;
          this.lookupError = 'Unable to load attendance. Refresh to retry.';
        }
      });
  }

  reset(): void {
    this.saveError = '';
    this.form.reset({
      punchIn: punchTime(this.summary?.firstPunchIn),
      punchOut: punchTime(this.summary?.lastPunchOut),
      reason: ''
    });
  }

  get overnight(): boolean {
    const { punchIn, punchOut } = this.form.controls;
    return punchIn.valid && punchOut.valid && withSeconds(punchOut.value) < withSeconds(punchIn.value);
  }

  get timeError(): string {
    const { punchIn, punchOut } = this.form.controls;
    if (punchIn.invalid || punchOut.invalid) return 'Enter both punch times.';
    if (withSeconds(punchIn.value) === withSeconds(punchOut.value)) return 'Punch times must be different.';
    if (this.overnight && this.day === this.yesterday) {
      const now = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
      }).format(new Date());
      if (withSeconds(punchOut.value) > now) return 'The next-day punch-out cannot be in the future.';
    }
    return '';
  }

  save(): void {
    if (!this.employee || !this.ready || !this.validDay || this.saving) return;
    this.form.markAllAsTouched();
    this.saveError = this.notice = '';
    if (this.form.invalid || this.timeError) return;
    const draft = this.form.getRawValue();
    const punchIn = withSeconds(draft.punchIn);
    const punchOut = withSeconds(draft.punchOut);
    if (!confirm('Replace both punches for ' + this.employee.label + ' on ' + this.day + ' with ' +
        punchIn + ' to ' + punchOut + (this.overnight ? ' (next day)' : '') + ' IST?')) return;
    this.saving = true;
    this.corrections.correctUserAttendance({
      userId: this.employee.id, attendanceDate: this.day, punchIn, punchOut, reason: draft.reason.trim()
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => {
        this.saving = false;
        if (+r.responseCode !== 200) {
          this.saveError = r.responseMessage || 'Unable to save the correction.';
          return;
        }
        if (r.payload?.attendanceDate === this.day) {
          this.summary = r.payload;
          this.reset();
        } else {
          this.load();
        }
        this.notice = 'Attendance corrected. Recalculate any affected payroll draft before approval.';
      },
      error: () => {
        this.saving = false;
        this.ready = false;
        this.lookupError = 'Save could not be confirmed. Refresh to verify attendance before retrying.';
      }
    });
  }
}
