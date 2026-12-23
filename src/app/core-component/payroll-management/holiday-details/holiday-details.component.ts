import { CommonModule } from '@angular/common';
import { Component, DestroyRef, ElementRef, inject, OnInit, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { CookieService } from 'ngx-cookie-service';
import { Subscription } from 'rxjs';
import { Constant } from 'src/app/core/constant/constants';
import { Holiday, HolidayDetailsService, HolidayPeriod } from './holiday-details.service';

function validDate(value: string): boolean {
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

@Component({
  selector: 'app-holiday-details',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule],
  templateUrl: './holiday-details.component.html',
  styleUrls: ['./holiday-details.component.scss', '../payroll-list.scss']
})
export class HolidayDetailsComponent implements OnInit {
  @ViewChild('editor') editor!: ElementRef<HTMLDialogElement>;
  private readonly destroyRef = inject(DestroyRef);
  private readonly service = inject(HolidayDetailsService);
  private readonly cookies = inject(CookieService);
  private lookup?: Subscription;
  readonly months = ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];
  readonly form = inject(FormBuilder).nonNullable.group({
    holidayName: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(120)]],
    holidayDate: ['', (control: AbstractControl) => validDate(control.value) ? null : { date: true }],
    isPaid: true
  });
  year = Number(new Intl.DateTimeFormat('en-US', { year: 'numeric', timeZone: 'Asia/Kolkata' }).format(new Date()));
  month = 0;
  range = false;
  fromDate = '';
  toDate = '';
  search = '';
  holidays: Holiday[] = [];
  editing?: Holiday;
  loading = false;
  saving = false;
  loadError = '';
  saveError = '';
  notice = '';

  ngOnInit(): void {
    this.load();
  }

  get filterError(): string {
    if (!this.range) return Number.isInteger(this.year) && this.year >= 1000 && this.year <= 9999
      ? '' : 'Enter a four-digit year.';
    if (!validDate(this.fromDate) || !validDate(this.toDate)) return 'Choose both dates.';
    return this.fromDate > this.toDate ? 'End date cannot precede start date.' : '';
  }

  get filtered(): Holiday[] {
    const query = this.search.trim().toLowerCase();
    return this.holidays.filter(row => row.holidayName.toLowerCase().includes(query) || row.holidayDate.includes(query));
  }

  load(): void {
    if (this.saving) return;
    this.lookup?.unsubscribe();
    this.loading = false;
    this.holidays = [];
    this.notice = this.loadError = '';
    if (!this.cookies.get('superadminId') ||
        ![Constant.superAdmin, Constant.mainAdmin].includes(this.cookies.get('roleType'))) {
      this.loadError = 'Sign in as a payroll administrator to manage holidays.';
      return;
    }
    if (this.filterError) return;
    const period: HolidayPeriod = this.range
      ? { fromDate: this.fromDate, toDate: this.toDate }
      : { year: this.year, ...(this.month ? { month: this.month } : {}) };
    this.loading = true;
    this.lookup = this.service.getHolidayDetails(period).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => {
        this.loading = false;
        if (+r.responseCode === 204) return;
        if (+r.responseCode === 200 && Array.isArray(r.listPayload)) this.holidays = r.listPayload;
        else this.loadError = r.responseMessage || 'Unable to load holidays.';
      },
      error: () => {
        this.loading = false;
        this.loadError = 'Unable to load holidays.';
      }
    });
  }

  open(row?: Holiday): void {
    if (this.saving || this.loading || this.loadError || this.filterError) return;
    this.editing = row;
    this.saveError = this.notice = '';
    this.form.reset(row || {});
    this.editor.nativeElement.showModal();
  }

  save(): void {
    if (this.saving || this.loading || this.loadError || this.filterError) return;
    this.form.markAllAsTouched();
    this.saveError = '';
    if (this.form.invalid) return;
    const fields = this.form.getRawValue();
    fields.holidayName = fields.holidayName.trim();
    if (this.holidays.some(h => h.holidayDate === fields.holidayDate && h.id !== this.editing?.id)) {
      this.saveError = 'A holiday already exists on this date.';
      return;
    }
    const request = this.editing ? this.service.updateHolidayDetails(this.editing.id, fields)
      : this.service.addHolidayDetails(fields);
    this.saving = true;
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => {
        this.saving = false;
        if (+r.responseCode !== 200) {
          this.saveError = r.responseMessage || 'Unable to save the holiday.';
          return;
        }
        this.editor.nativeElement.close();
        const date = fields.holidayDate;
        if (this.range && (date < this.fromDate || date > this.toDate)) {
          this.range = false;
          this.month = 0;
        }
        if (!this.range) {
          this.year = Number(date.slice(0, 4));
          if (this.month) this.month = Number(date.slice(5, 7));
        }
        this.search = '';
        this.load();
        this.notice = fields.holidayName + (this.editing ? ' updated.' : ' added.');
      },
      error: () => {
        this.saving = false;
        this.saveError = 'Save could not be confirmed. Close and refresh before retrying.';
      }
    });
  }

  remove(row: Holiday): void {
    if (this.loading || this.saving || this.loadError || this.filterError ||
        !confirm('Delete ' + row.holidayName + ' on ' + row.holidayDate + '? This cannot be undone.')) return;
    this.saving = true;
    this.notice = '';
    this.service.deleteHolidayDetails(row.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => {
        this.saving = false;
        if (+r.responseCode !== 200) {
          this.loadError = r.responseMessage || 'Unable to delete the holiday.';
          return;
        }
        this.load();
        this.notice = row.holidayName + ' deleted.';
      },
      error: () => {
        this.saving = false;
        this.loadError = 'Deletion could not be confirmed. Refresh to check the holiday.';
      }
    });
  }
}
