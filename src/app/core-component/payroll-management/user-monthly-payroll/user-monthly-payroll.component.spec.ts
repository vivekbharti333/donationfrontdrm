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
    component.selectEmployee(component.employees[0]);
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
    component.selectPeriod(2026, 12);
    component.form.patchValue(totals);
    expect(component.workingDays).toBe(26);
    component.addUserMonthlyPayroll();
    component.addUserMonthlyPayroll();
    const save = http.expectOne(req => req.url.endsWith('addUserMonthlyPayroll'));
    expect(save.request.method).toBe('POST');
    expect(save.request.body.payload).toEqual({
      ...totals, userId: 7, superadminId: '42', salaryYear: 2026, salaryMonth: 12
    });
    save.flush({ responseCode: 200 });
    lookup().flush({ responseCode: 200, listPayload: [{ ...save.request.body.payload, netSalary: 25200 }] });
    expect(component.selected?.netSalary).toBe(25200);
    component.form.patchValue(totals);
    component.addUserMonthlyPayroll();
  });

  it('checks leap years, attendance totals and overtime', () => {
    lookup().flush({ responseCode: 204 });
    component.selectPeriod(2024, 2);
    expect(component.calendarDays).toBe(29);
    component.form.patchValue(totals);
    expect(component.validationError).toBeTruthy();
    component.addUserMonthlyPayroll();
    component.selectPeriod(2026, 12);
    component.form.patchValue({ ...totals, overtimeHours: 191 });
    expect(component.validationError).toBeTruthy();
    component.addUserMonthlyPayroll();
  });
});
