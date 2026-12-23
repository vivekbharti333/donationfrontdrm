import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { CookieService } from 'ngx-cookie-service';
import { of } from 'rxjs';
import { UserManagementService } from '../../user-management/user-management.service';
import { UserMonthlyPayrollComponent } from './user-monthly-payroll.component';

describe('UserMonthlyPayrollComponent', () => {
  let component: UserMonthlyPayrollComponent;
  let http: HttpTestingController;
  const user = { id: 7, firstName: 'Asha', roleType: 'ADMIN', status: 'ACTIVE', superadminId: '42' };
  const lookup = () => http.expectOne(req => req.url.endsWith('getUserMonthlyPayroll'));

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [UserMonthlyPayrollComponent, HttpClientTestingModule, NoopAnimationsModule],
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
    const fixture = TestBed.createComponent(UserMonthlyPayrollComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  const totals = {
    presentDays: 23, halfDays: 1, absentDays: 1, paidLeaveDays: 1, weeklyOffDays: 4,
    holidayDays: 1, totalWorkingHours: 190, overtimeHours: 2, bonus: 500, incentive: 0, otherDeduction: 100
  };

  it('cancels stale payroll history when switching employees', () => {
    expect(component.employees.length).toBe(2);
    const first = lookup();
    component.selectEmployee(component.employees[1]);
    expect(first.cancelled).toBeTrue();
    const second = lookup();
    expect(second.request.body.payload.userId).toBe(8);
    second.flush({ responseCode: 204 });
    expect(component.history).toEqual([]);
  });

  it('generates once and uses the salary from refreshed history', () => {
    lookup().flush({ responseCode: 204 });
    component.automatic = false;
    component.selectPeriod(2026, 12);
    component.form.patchValue(totals);
    expect(component.workingDays).toBe(26);
    component.addUserMonthlyPayroll();
    const preview = http.expectOne(req => req.url.endsWith('previewMonthlyPayroll'));
    preview.flush({ responseCode: 200, payload: { netSalary: 25200 } });
    component.addUserMonthlyPayroll();
    component.addUserMonthlyPayroll();
    const save = http.expectOne(req => req.url.endsWith('addUserMonthlyPayroll'));
    expect(save.request.method).toBe('POST');
    expect(save.request.body.payload).toEqual({
      ...totals, useAttendanceSummary: false, userId: 7, superadminId: '42', salaryYear: 2026, salaryMonth: 12
    });
    save.flush({ responseCode: 200 });
    lookup().flush({ responseCode: 200, listPayload: [{ ...save.request.body.payload, netSalary: 25200 }] });
    expect(component.selected?.netSalary).toBe(25200);
    component.form.patchValue(totals);
    component.addUserMonthlyPayroll();
  });

  it('previews automatic attendance without sending manual totals and invalidates stale previews', () => {
    lookup().flush({ responseCode: 204 });
    component.openNew();
    component.selectPeriod(2024, 2);
    component.addUserMonthlyPayroll();
    const preview = http.expectOne(req => req.url.endsWith('previewMonthlyPayroll'));
    expect(preview.request.body.payload).toEqual({
      salaryYear: 2024, salaryMonth: 2, superadminId: '42', userId: 7, useAttendanceSummary: true
    });
    preview.flush({ responseCode: 200, payload: { netSalary: 25000 } });
    expect(component.preview?.netSalary).toBe(25000);
    component.selectPeriod(2024, 3);
    expect(component.preview).toBeUndefined();
  });

  const request = (name: string) => http.expectOne(req => req.url.endsWith('/' + name));
  const draft = { ...totals, id: 15, userId: 7, salaryYear: 2024, salaryMonth: 1, remarks: 'Verified',
    netSalary: 25000, payrollStatus: 'GENERATED', paymentStatus: 'UNPAID', isLocked: false };

  it('requires a selection and refreshes both lists after bulk generation', () => {
    lookup().flush({ responseCode: 204 });
    spyOn(window, 'confirm').and.returnValue(true);
    component.changeReportPeriod('2024-01');
    component.organization(true);
    http.expectNone(req => req.url.endsWith('generateBulkMonthlyPayroll'));
    component.selectedIds = [7];
    component.organization(true);
    const bulk = request('generateBulkMonthlyPayroll');
    expect(bulk.request.body.payload).toEqual({ salaryYear: 2024, salaryMonth: 1, superadminId: '42', userIds: [7] });
    bulk.flush({ responseCode: 200, listPayload: [draft] });
    lookup().flush({ responseCode: 200, listPayload: [draft] });
    request('getMonthlyPayrollList').flush({ responseCode: 200, listPayload: [draft] });
    expect(component.organizationTotal).toBe(25000);
    expect(component.selectedIds).toEqual([]);
  });

  it('only omits userIds for an explicit all-employees run in a completed month', () => {
    lookup().flush({ responseCode: 204 });
    spyOn(window, 'confirm').and.returnValue(true);
    component.changeReportPeriod(component.currentMonth);
    component.bulkScope = 'all';
    component.organization(true);
    expect(component.saving).toBeFalse();
    component.changeReportPeriod('2024-01');
    component.bulkScope = 'all';
    component.organization(true);
    const bulk = request('generateBulkMonthlyPayroll');
    expect(bulk.request.body.payload.userIds).toBeUndefined();
    bulk.flush({ responseCode: 400, responseMessage: 'Missing salary' });
    expect(component.actionError).toBe('Missing salary');
  });

  it('keeps the draft ID and remarks through preview and recalculation', () => {
    lookup().flush({ responseCode: 200, listPayload: [draft] });
    component.openNew(component.history[0]);
    component.addUserMonthlyPayroll();
    const preview = request('previewMonthlyPayroll');
    expect(preview.request.body.payload).toEqual(jasmine.objectContaining({ id: 15, remarks: 'Verified' }));
    preview.flush({ responseCode: 200, payload: draft });
    component.addUserMonthlyPayroll();
    const save = request('recalculateMonthlyPayroll');
    expect(save.request.body.payload).toEqual(preview.request.body.payload);
    save.flush({ responseCode: 200 });
    lookup().flush({ responseCode: 200, listPayload: [draft] });
  });

  it('requires approval, lock, valid payment date and reference before recording payment', () => {
    spyOn(window, 'confirm').and.returnValue(true);
    lookup().flush({ responseCode: 200, listPayload: [draft] });
    expect(component.canPay(component.history[0])).toBeFalse();
    component.update(component.history[0]);
    request('approveMonthlyPayroll').flush({ responseCode: 200 });
    const approved = { ...draft, payrollStatus: 'APPROVED', isLocked: true };
    lookup().flush({ responseCode: 200, listPayload: [approved] });
    const row = component.paymentRow = component.history[0];
    const dialog = document.createElement('dialog');
    component.paymentDate = '9999-12-31';
    component.paymentReference = ' TX1 ';
    component.update(row, dialog);
    expect(component.saving).toBeFalse();
    component.paymentDate = component.today;
    component.paymentReference = ' ';
    component.update(row, dialog);
    expect(component.saving).toBeFalse();
    component.paymentReference = ' TX1 ';
    component.update(row, dialog);
    const payment = request('updatePayrollPaymentStatus');
    expect(payment.request.body.payload).toEqual(jasmine.objectContaining({
      id: 15, paymentStatus: 'PAID', paymentDate: component.today, paymentReference: 'TX1'
    }));
    payment.flush({ responseCode: 200 });
    lookup().flush({ responseCode: 200, listPayload: [{ ...approved, paymentStatus: 'PAID' }] });
    expect(component.canPay(component.history[0])).toBeFalse();
  });

  it('checks leap years, attendance totals and overtime', () => {
    lookup().flush({ responseCode: 204 });
    component.automatic = false;
    component.selectPeriod(2024, 2);
    expect(component.calendarDays).toBe(29);
    component.form.patchValue(totals);
    expect(component.validationError).toBeTruthy();
    component.addUserMonthlyPayroll();
    component.automatic = false;
    component.selectPeriod(2026, 12);
    component.form.patchValue({ ...totals, overtimeHours: 191 });
    expect(component.validationError).toBeTruthy();
    component.addUserMonthlyPayroll();
  });
});
