import { CommonModule } from '@angular/common';
import { Component, DestroyRef, ElementRef, inject, OnInit, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { CookieService } from 'ngx-cookie-service';
import { Constant } from 'src/app/core/constant/constants';
import { PayrollPolicy, PayrollPolicyService } from './payroll-policy.service';

const decimal = [Validators.required, Validators.pattern(/^\d{1,3}(\.\d{1,2})?$/)];

@Component({
  selector: 'app-payroll-policy',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './payroll-policy.component.html',
  styleUrls: ['./payroll-policy.component.scss', '../payroll-list.scss']
})
export class PayrollPolicyComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder).nonNullable;
  readonly days = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];
  readonly methods = ['WORKING_DAYS', 'CALENDAR_DAYS'];
  @ViewChild('policyDialog') policyDialog!: ElementRef<HTMLDialogElement>;
  history: PayrollPolicy[] = [];
  latest?: PayrollPolicy;
  editing?: PayrollPolicy;
  search = '';
  private readonly indiaDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' });
  private today = this.indiaDate.format(new Date());

  period(policy: PayrollPolicy): string {
    if (policy.status && policy.status !== 'ACTIVE') return 'Inactive';
    if (policy.effectiveFrom > this.today) return 'Upcoming';
    if (policy.effectiveTo && policy.effectiveTo < this.today) return 'Expired';
    return 'Current';
  }

  get matchingPolicies(): PayrollPolicy[] {
    const term = this.search.trim().toLowerCase();
    if (!term) return this.history;
    return this.history.filter(policy => [
      policy.calculationType.replace('_', ' '), policy.weeklyOff, policy.effectiveFrom,
      policy.effectiveTo || 'ongoing', policy.shiftStartTime, policy.shiftEndTime, this.period(policy)
    ].join(' ').toLowerCase().includes(term));
  }
  loading = false;
  saving = false;
  loadError = '';
  saveError = '';
  success = '';

  readonly form = this.fb.group({
    calculationType: ['WORKING_DAYS', Validators.required],
    shiftStartTime: ['09:00', Validators.required],
    shiftEndTime: ['18:00', Validators.required],
    workingHours: [8, decimal],
    fullDayHours: [7, decimal],
    halfDayHours: [4, decimal],
    graceMinutes: [0, [Validators.required, Validators.pattern(/^\d+$/)]],
    weeklyOff: [['SUNDAY']],
    paidLeavePerMonth: [0, decimal],
    overtimeAllowed: [false],
    effectiveFrom: ['', Validators.required],
    effectiveTo: ['']
  });

  constructor(private service: PayrollPolicyService, private cookies: CookieService) { }

  ngOnInit(): void {
    this.loadPolicies();
  }

  loadPolicies(): void {
    if (this.loading || this.saving) return;
    if (!this.cookies.get('superadminId') ||
        ![Constant.superAdmin, Constant.mainAdmin].includes(this.cookies.get('roleType'))) {
      this.loadError = 'Sign in as a superadmin or main admin to manage payroll policies.';
      return;
    }
    this.loading = true;
    this.loadError = '';
    this.service.getPayrollPolicyHistory().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        this.loading = false;
        if (+response.responseCode === 204) {
          this.history = [];
        } else if (+response.responseCode === 200 && Array.isArray(response.listPayload)) {
          this.history = response.listPayload;
        } else {
          this.loadError = response.responseMessage || 'Unable to load payroll policies.';
          return;
        }
        this.today = this.indiaDate.format(new Date());
        // History is newest first. The server checks new periods against the latest active policy.
        this.latest = this.history.find(policy => !policy.status || policy.status === 'ACTIVE');
        this.resetDraft();
      },
      error: () => {
        this.loading = false;
        this.loadError = 'Unable to load payroll policies.';
      }
    });
  }

  openNew(row?: PayrollPolicy): void {
    this.editing = row;
    this.success = '';
    this.resetDraft();
    this.policyDialog.nativeElement.showModal();
  }

  resetDraft(): void {
    this.saveError = '';
    this.form.reset();
    const policy = this.editing || this.latest;
    if (policy) {
      this.form.patchValue({
        ...policy,
        weeklyOff: (policy.weeklyOff || '').split(',').map(day => day.trim().toUpperCase()).filter(Boolean),
        effectiveFrom: this.editing?.effectiveFrom || '',
        effectiveTo: this.editing?.effectiveTo || ''
      });
    }
  }

  toggleDay(day: string): void {
    const control = this.form.controls.weeklyOff;
    const days = control.value;
    control.setValue(days.includes(day) ? days.filter(value => value !== day) : [...days, day]);
    control.markAsDirty();
  }

  get shiftMinutes(): number {
    const { shiftStartTime, shiftEndTime } = this.form.getRawValue();
    if (!shiftStartTime || !shiftEndTime) return 0;
    const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
    return (minutes(shiftEndTime) - minutes(shiftStartTime) + 1440) % 1440;
  }

  get validationError(): string {
    const p = this.form.getRawValue();
    if (!this.shiftMinutes) return 'Enter different shift start and end times.';
    if (!(p.halfDayHours > 0 && p.halfDayHours < p.fullDayHours && p.fullDayHours <= p.workingHours)) {
      return 'Half-day hours must be positive and below full-day hours. Full-day hours cannot exceed working hours.';
    }
    if (p.workingHours > this.shiftMinutes / 60) return 'Working hours exceed the shift duration.';
    if (p.graceMinutes >= this.shiftMinutes) return 'Grace time must be shorter than the shift.';
    if (p.effectiveTo && p.effectiveTo < p.effectiveFrom) return 'End date cannot precede the start date.';
    if (!this.editing && this.latest && p.effectiveFrom && p.effectiveFrom <= (this.latest.effectiveTo || this.latest.effectiveFrom)) {
      return 'Choose a start date after ' + (this.latest.effectiveTo || this.latest.effectiveFrom) + '.';
    }
    return '';
  }

  addPayrollPolicy(): void {
    if (this.loading || this.saving || this.loadError) return;
    this.form.markAllAsTouched();
    this.saveError = this.success = '';
    if (this.form.invalid || this.validationError) return;
    const draft = this.form.getRawValue();
    this.saving = true;
    this.service.addPayrollPolicy({
      ...draft,
      id: this.editing?.id,
      weeklyOff: draft.weeklyOff.join(',') || null,
      effectiveTo: draft.effectiveTo || null
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        this.saving = false;
        if (+response.responseCode !== 200) {
          this.saveError = response.responseMessage || 'Unable to save policy.';
          return;
        }
        this.editing = undefined;
        this.search = '';
        this.policyDialog.nativeElement.close();
        this.success = 'Policy saved with start date ' + draft.effectiveFrom + '.';
        this.loadPolicies();
      },
      error: () => {
        this.saving = false;
        this.saveError = 'Save could not be confirmed. Check the policy before retrying.';
      }
    });
  }
}
