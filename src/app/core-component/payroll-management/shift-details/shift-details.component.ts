import { CommonModule } from '@angular/common';
import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { DialogModule } from 'primeng/dialog';
import { CookieService } from 'ngx-cookie-service';
import { Constant } from 'src/app/core/constant/constants';
import { ShiftDetailsService, ShiftRecord } from './shift-details.service';

@Component({
  selector: 'app-shift-details',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, DialogModule],
  templateUrl: './shift-details.component.html',
  styleUrls: ['./shift-details.component.scss', '../payroll-list.scss']
})
export class ShiftDetailsComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly minutes = [Validators.required, Validators.pattern(/^\d+$/)];
  readonly form = this.fb.group({
    shiftName: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(100)]],
    shiftStartTime: ['09:00', Validators.required],
    shiftEndTime: ['18:00', Validators.required],
    breakMinutes: [60, this.minutes],
    graceMinutes: [0, this.minutes]
  });

  editing?: ShiftRecord;
  status = 'ACTIVE';
  shifts: ShiftRecord[] = [];
  visible = false;
  search = '';
  loading = false;
  saving = false;
  loadError = '';
  saveError = '';
  success = '';

  constructor(private service: ShiftDetailsService, private cookies: CookieService) { }

  ngOnInit(): void {
    this.getShiftDetails();
  }

  get shiftMinutes(): number {
    const { shiftStartTime, shiftEndTime } = this.form.getRawValue();
    if (!shiftStartTime || !shiftEndTime) return 0;
    const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
    return (minutes(shiftEndTime) - minutes(shiftStartTime) + 1440) % 1440;
  }

  get workingMinutes(): number {
    return this.shiftMinutes - this.form.controls.breakMinutes.value;
  }

  get workingDuration(): string {
    const minutes = this.workingMinutes;
    return Math.floor(minutes / 60) + ' hr ' + (minutes % 60) + ' min';
  }

  get timingError(): string {
    const fields = this.form.controls;
    if (!this.shiftMinutes) return 'Choose different start and end times.';
    if (fields.breakMinutes.invalid || this.workingMinutes <= 0) {
      return 'Enter whole break minutes from zero up to less than the shift duration.';
    }
    if (fields.graceMinutes.invalid || fields.graceMinutes.value >= this.workingMinutes) {
      return 'Grace time must be a non-negative whole number of minutes shorter than the working time.';
    }
    return '';
  }

  getShiftDetails(): void {
    if (this.loading || this.saving) return;
    if (!this.cookies.get('superadminId') ||
        ![Constant.superAdmin, Constant.mainAdmin].includes(this.cookies.get('roleType'))) {
      this.loadError = 'Sign in as a superadmin or main admin to manage shifts.';
      return;
    }
    this.loading = true;
    this.loadError = '';
    this.service.getShiftDetails(undefined, this.status).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        this.loading = false;
        if (+response.responseCode === 204) {
          this.shifts = [];
        } else if (+response.responseCode === 200 && Array.isArray(response.listPayload)) {
          this.shifts = response.listPayload;
        } else {
          this.loadError = response.responseMessage || 'Unable to load shifts.';
        }
      },
      error: () => {
        this.loading = false;
        this.loadError = 'Unable to load shifts.';
      }
    });
  }

  filterByStatus(status: string): void {
    if (this.loading || this.saving || status === this.status) return;
    this.status = status;
    this.shifts = [];
    this.saveError = this.success = '';
    this.getShiftDetails();
  }

  get filteredShifts(): ShiftRecord[] {
    const query = this.search.trim().toLowerCase();
    return query ? this.shifts.filter(shift => shift.shiftName.toLowerCase().includes(query)) : this.shifts;
  }

  changeStatus(shift: ShiftRecord): void {
    const next = shift.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    if (this.saving || !confirm('Set ' + shift.shiftName + ' to ' + next + '?')) return;
    this.saving = true;
    this.success = this.saveError = '';
    this.service.updateShiftStatus(shift.id, next).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => {
        this.saving = false;
        if (+r.responseCode !== 200) { this.saveError = r.responseMessage || 'Status change failed.'; return; }
        this.success = shift.shiftName + (next === 'ACTIVE' ? ' activated.' : ' deactivated.');
        this.getShiftDetails();
      },
      error: () => { this.saving = false; this.saveError = 'Check the shift before retrying.'; }
    });
  }

  openNew(row?: ShiftRecord): void {
    this.editing = row;
    this.resetDraft();
    this.visible = true;
  }

  resetDraft(): void {
    this.form.reset();
    if (this.editing) this.form.patchValue(this.editing);
    this.saveError = this.success = '';
  }

  addShiftDetails(): void {
    if (this.loading || this.saving || this.loadError) return;
    this.saveError = this.success = '';
    this.form.markAllAsTouched();
    if (this.form.invalid || this.timingError) return;

    const details = this.form.getRawValue();
    details.shiftName = details.shiftName.trim();
    if (this.shifts.some(shift => this.status === 'ACTIVE' && (!this.editing || shift.id !== this.editing.id) && shift.shiftName.toLowerCase() === details.shiftName.toLowerCase())) {
      this.saveError = 'An active shift with this name already exists.';
      return;
    }

    this.saving = true;
    this.service.addShiftDetails(details, this.editing?.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        this.saving = false;
        if (+response.responseCode !== 200) {
          this.saveError = response.responseMessage || 'Unable to save shift.';
          return;
        }
        this.visible = false;
        if (!this.editing) this.status = 'ACTIVE';
        this.editing = undefined;
        this.search = "";
        this.resetDraft();
        this.success = details.shiftName + ' saved successfully.';
        this.getShiftDetails();
      },
      error: () => {
        this.saving = false;
        this.saveError = 'Could not confirm the save. Check the active shifts before retrying.';
        this.getShiftDetails();
      }
    });
  }
}
