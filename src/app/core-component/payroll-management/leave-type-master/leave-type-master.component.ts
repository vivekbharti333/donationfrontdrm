import { CommonModule } from '@angular/common';
import { Component, DestroyRef, ElementRef, inject, OnInit, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { CookieService } from 'ngx-cookie-service';
import { Constant } from 'src/app/core/constant/constants';
import { LeaveType, LeaveTypeMasterService } from './leave-type-master.service';

@Component({
  selector: 'app-leave-type-master',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule],
  templateUrl: './leave-type-master.component.html',
  styleUrls: ['./leave-type-master.component.scss', '../payroll-list.scss']
})
export class LeaveTypeMasterComponent implements OnInit {
  @ViewChild('editor') editor!: ElementRef<HTMLDialogElement>;
  private readonly destroyRef = inject(DestroyRef);
  private readonly service = inject(LeaveTypeMasterService);
  private readonly cookies = inject(CookieService);
  readonly form = inject(FormBuilder).nonNullable.group({
    leaveType: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(30)]],
    leaveName: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(100)]],
    annualQuota: [0, [Validators.required, Validators.min(0), Validators.max(99999.99),
      Validators.pattern(/^\d+(\.\d{1,2})?$/)]],
    isPaid: true,
    carryForwardAllowed: false
  });
  types: LeaveType[] = [];
  editing?: LeaveType;
  search = '';
  status = 'All';
  loading = false;
  saving = false;
  loadError = '';
  saveError = '';
  notice = '';

  ngOnInit(): void {
    this.load();
  }

  get filtered(): LeaveType[] {
    const query = this.search.trim().toLowerCase();
    return this.types.filter(row =>
      (this.status === 'All' || row.active === (this.status === 'Active')) &&
      (row.leaveName.toLowerCase().includes(query) || row.leaveType.toLowerCase().includes(query)));
  }

  load(): void {
    if (this.loading || this.saving) return;
    if (!this.cookies.get('superadminId') ||
        ![Constant.superAdmin, Constant.mainAdmin].includes(this.cookies.get('roleType'))) {
      this.loadError = 'Sign in as a payroll administrator to manage leave types.';
      return;
    }
    this.loading = true;
    this.loadError = '';
    this.types = [];
    this.service.getLeaveTypeMaster().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => {
        this.loading = false;
        if (+r.responseCode === 204) return;
        if (+r.responseCode === 200 && Array.isArray(r.listPayload)) this.types = r.listPayload;
        else this.loadError = r.responseMessage || 'Unable to load leave types.';
      },
      error: () => {
        this.loading = false;
        this.loadError = 'Unable to load leave types.';
      }
    });
  }

  open(row?: LeaveType): void {
    if (this.loading || this.saving || this.loadError) return;
    this.editing = row;
    this.notice = this.saveError = '';
    this.form.reset(row || {});
    this.editor.nativeElement.showModal();
  }

  save(): void {
    if (this.saving || this.loading || this.loadError) return;
    this.saveError = '';
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const { leaveType, leaveName, ...rest } = this.form.getRawValue();
    const code = leaveType.trim().toUpperCase();
    if (!this.editing && this.types.some(row => row.leaveType.toUpperCase() === code)) {
      this.saveError = 'This code already exists. Check inactive leave types too.';
      return;
    }
    const fields = { ...rest, leaveName: leaveName.trim() };
    const request = this.editing ? this.service.updateLeaveTypeMaster(this.editing.id, fields)
      : this.service.addLeaveTypeMaster(code, fields);
    this.saving = true;
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => {
        this.saving = false;
        if (+r.responseCode !== 200) {
          this.saveError = r.responseMessage || 'Unable to save leave type.';
          return;
        }
        this.editor.nativeElement.close();
        this.notice = fields.leaveName + (this.editing ? ' updated.' : ' created.');
        this.search = '';
        if (!this.editing) this.status = 'All';
        this.load();
      },
      error: () => {
        this.saving = false;
        this.saveError = 'Save could not be confirmed. Refresh the list before retrying.';
      }
    });
  }

  toggle(row: LeaveType): void {
    if (this.loading || this.saving || this.loadError) return;
    const action = row.active ? 'Deactivate' : 'Activate';
    if (!confirm(action + ' ' + row.leaveName + '?' +
        (row.active ? ' You can restore it from the Inactive list.' : ''))) return;
    this.saving = true;
    this.notice = this.saveError = '';
    this.service.updateLeaveTypeStatus(row.id, !row.active).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => {
        this.saving = false;
        if (+r.responseCode !== 200) {
          this.saveError = r.responseMessage || 'Unable to change leave status.';
          return;
        }
        this.notice = row.leaveName + (row.active ? ' deactivated.' : ' activated.');
        this.load();
      },
      error: () => {
        this.saving = false;
        this.saveError = 'Status change could not be confirmed. Refresh to verify.';
      }
    });
  }
}
