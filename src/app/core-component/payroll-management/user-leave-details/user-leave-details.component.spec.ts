import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { CookieService } from 'ngx-cookie-service';
import { of } from 'rxjs';
import { UserManagementService } from '../../user-management/user-management.service';
import { UserLeaveDetailsComponent } from './user-leave-details.component';
import { LeaveRecord } from './user-leave-details.service';

describe('UserLeaveDetailsComponent', () => {
  let component: UserLeaveDetailsComponent;
  let http: HttpTestingController;
  const user = { id: 7, firstName: 'Asha', roleType: 'ADMIN', status: 'ACTIVE', superadminId: '42' };
  const lookup = () => http.expectOne(req => req.url.endsWith('getUserLeaveDetails'));

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [UserLeaveDetailsComponent, HttpClientTestingModule, NoopAnimationsModule],
      providers: [
        { provide: CookieService, useValue: { get: (key: string) => key === 'roleType' ? 'SUPERADMIN' : '42' } },
        { provide: UserManagementService, useValue: {
          getUserListToGetDataForCall: () => of({ responseCode: 200, listPayload: [
            user, { ...user, id: 8 }, { ...user, id: 9, superadminId: '99' }, { ...user, status: 'INACTIVE' }
          ] })
        } }
      ]
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(UserLeaveDetailsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  const paid: LeaveRecord = {
    id: 22, userId: 7, leaveTypeId: 3, leaveType: 'CL', isPaid: true,
    fromDate: '2026-04-12', toDate: '2026-04-12', totalDays: 0.5,
    reason: 'Personal', approvalStatus: 'PENDING'
  };
  const balance = () => http.expectOne(r => r.url.endsWith('getUserLeaveBalance'));
  const status = () => http.expectOne(r => r.url.endsWith('updateUserLeaveStatus'));

  it('edits a pending paid request using the linked type and original ID', () => {
    lookup().flush({ responseCode: 200, listPayload: [paid] });
    component.openNew(paid);
    http.expectOne(r => r.url.endsWith('getLeaveTypeMaster')).flush({
      responseCode: 200, listPayload: [{ id: 3, leaveType: 'CL', isPaid: true }]
    });
    balance().flush({ responseCode: 200, listPayload: [{ allocatedDays: 10, usedDays: 2 }] });
    expect(component.available).toBe(8);
    component.form.patchValue({ reason: 'Updated' });
    component.addUserLeaveDetails();
    const edit = http.expectOne(r => r.url.endsWith('updateUserLeaveDetails'));
    expect(edit.request.body.payload).toEqual({
      id: 22, userId: 7, superadminId: '42', leaveTypeId: 3, leaveType: 'CL', isPaid: true,
      fromDate: paid.fromDate, toDate: paid.toDate, totalDays: 0.5, reason: 'Updated'
    });
    edit.flush({ responseCode: 200 });
    lookup().flush({ responseCode: 204 });
  });

  it('checks the annual balance before approval and preserves the history filter', () => {
    lookup().flush({ responseCode: 200, listPayload: [paid] });
    component.filters.patchValue({ approvalStatus: 'PENDING' });
    component.changeStatus(paid, 'APPROVED');
    component.confirmStatus();
    http.expectNone(r => r.url.endsWith('updateUserLeaveStatus'));
    const check = balance();
    expect(check.request.body.payload).toEqual({ userId: 7, leaveYear: 2026, leaveTypeId: 3, superadminId: '42' });
    check.flush({ responseCode: 200, listPayload: [{ allocatedDays: 10, usedDays: 2 }] });
    expect(component.projected).toBe(7.5);
    component.confirmStatus();
    component.confirmStatus();
    const approve = status();
    expect(approve.request.body.payload).toEqual({ id: 22, userId: 7, superadminId: '42', approvalStatus: 'APPROVED' });
    approve.flush({ responseCode: 200 });
    const refresh = lookup();
    expect(refresh.request.body.payload.approvalStatus).toBe('PENDING');
    refresh.flush({ responseCode: 204 });
    expect(component.success).toContain('approved');
  });

  it('stops stale balance checks and blocks insufficient balance', () => {
    lookup().flush({ responseCode: 200, listPayload: [paid] });
    component.changeStatus(paid, 'APPROVED');
    const pending = balance();
    component.closeReview();
    expect(pending.cancelled).toBeTrue();
    component.changeStatus(paid, 'APPROVED');
    balance().flush({ responseCode: 200, listPayload: [{ allocatedDays: 2, usedDays: 2 }] });
    expect(component.reviewError).toContain('Insufficient');
    component.confirmStatus();
  });

  it('previews reversal without changing the balance when payroll is locked', () => {
    const approved: LeaveRecord = { ...paid, approvalStatus: 'APPROVED' };
    lookup().flush({ responseCode: 200, listPayload: [approved] });
    component.changeStatus(approved, 'CANCELLED');
    balance().flush({ responseCode: 200, listPayload: [{ allocatedDays: 10, usedDays: 2 }] });
    expect(component.projected).toBe(8.5);
    component.confirmStatus();
    status().flush({ responseCode: 409, responseMessage: 'Payroll locked' });
    expect(component.reviewError).toBe('Payroll locked');
    expect(component.history[0].approvalStatus).toBe('APPROVED');
  });

  it('rejects pending leave without a balance change', () => {
    lookup().flush({ responseCode: 200, listPayload: [paid] });
    component.changeStatus(paid, 'REJECTED');
    component.confirmStatus();
    const reject = status();
    expect(reject.request.body.payload.approvalStatus).toBe('REJECTED');
    reject.flush({ responseCode: 200 });
    lookup().flush({ responseCode: 204 });
  });

  it('limits the list to active employees and cancels stale history requests', () => {
    expect(component.employees.length).toBe(2);
    const first = lookup();
    component.selectEmployee(component.employees[1]);
    expect(first.cancelled).toBeTrue();
    const second = lookup();
    expect(second.request.body.payload.userId).toBe(8);
    second.flush({ responseCode: 204 });
    expect(component.history).toEqual([]);
  });

  it('filters history and refreshes after submitting unpaid half-day leave once', () => {
    lookup().flush({ responseCode: 204 });
    component.filters.patchValue({ fromDate: '2026-12-01' });
    component.getUserLeaveDetails();
    const filtered = lookup();
    expect(filtered.request.body.payload.fromDate).toBe('2026-12-01');
    filtered.flush({ responseCode: 204 });
    component.openNew();
    http.expectOne(req => req.url.endsWith('getLeaveTypeMaster')).flush({
      responseCode: 200, listPayload: [{ id: 9, leaveType: 'PERSONAL', isPaid: false }]
    });
    component.form.patchValue({
      fromDate: '2026-12-31', toDate: '2026-12-31', halfDay: true, leaveType: 'PERSONAL'
    });
    component.addUserLeaveDetails();
    component.addUserLeaveDetails();
    const save = http.expectOne(req => req.url.endsWith('addUserLeaveDetails'));
    expect(save.request.method).toBe('POST');
    expect(save.request.body.payload).toEqual({
      userId: 7, superadminId: '42', leaveTypeId: 9, leaveType: 'PERSONAL', fromDate: '2026-12-31',
      toDate: '2026-12-31', totalDays: 0.5, isPaid: false, reason: ''
    });
    save.flush({ responseCode: 200 });
    const refresh = lookup();
    expect(refresh.request.body.payload.fromDate).toBeNull();
    refresh.flush({ responseCode: 200, listPayload: [{ ...save.request.body.payload, approvalStatus: 'PENDING' }] });
    expect(component.history[0].approvalStatus).toBe('PENDING');
  });

  it('counts calendar days inclusively and blocks invalid periods', () => {
    lookup().flush({ responseCode: 204 });
    component.form.patchValue({ fromDate: '2026-12-31', toDate: '2027-01-01' });
    expect(component.totalDays).toBe(2);
    component.form.patchValue({ halfDay: true });
    component.addUserLeaveDetails();
    expect(component.periodError).toBeTruthy();
    component.form.patchValue({ halfDay: false, toDate: '2026-12-01' });
    component.addUserLeaveDetails();
    expect(component.periodError).toBeTruthy();
  });
});
