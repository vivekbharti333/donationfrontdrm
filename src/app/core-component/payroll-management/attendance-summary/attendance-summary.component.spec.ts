import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { CookieService } from 'ngx-cookie-service';
import { of } from 'rxjs';
import { Constant } from 'src/app/core/constant/constants';
import { UserManagementService } from '../../user-management/user-management.service';
import { AttendanceSummaryComponent } from './attendance-summary.component';

describe('AttendanceSummaryComponent', () => {
  let http: HttpTestingController;
  let component: AttendanceSummaryComponent;
  const user = { id: 7, firstName: 'Asha', status: 'ACTIVE', superadminId: '42' };
  const request = (name: string) => http.expectOne(Constant.Site_Url + name);
  const daily = () => request('getDailyAttendanceSummary');
  const monthly = () => request('getMonthlyAttendanceSummary');

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AttendanceSummaryComponent, HttpClientTestingModule, NoopAnimationsModule],
      providers: [
        { provide: CookieService, useValue: { get: (key: string) => key === 'roleType' ? 'SUPERADMIN' : '42' } },
        { provide: UserManagementService, useValue: { getUserListToGetDataForCall: () =>
          of({ responseCode: 200, listPayload: [user, { ...user, id: 8 },
            { ...user, id: 9, superadminId: '99' }, { ...user, id: 10, status: 'INACTIVE' }] }) } }
      ]
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(AttendanceSummaryComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('cancels both requests on employee change and reads separate response formats', () => {
    expect(component.employees.length).toBe(2);
    const oldDay = daily();
    const oldMonth = monthly();
    component.employee = component.employees[1];
    component.load();
    expect(oldDay.cancelled && oldMonth.cancelled).toBeTrue();
    const day = daily();
    expect(day.request.body.payload.userId).toBe(8);
    day.flush({ responseCode: 200, listPayload: [{ attendanceStatus: 'PRESENT' }] });
    monthly().flush({ responseCode: 200, payload: { presentDays: 1 } });
    expect(component.rows[0].attendanceStatus).toBe('PRESENT');
    expect(component.totals?.presentDays).toBe(1);
  });

  it('accepts 366 days inclusively and rejects oversized, reversed and future periods', () => {
    daily().flush({ responseCode: 204 });
    monthly().flush({ responseCode: 204 });
    component.mode = 'range';
    component.fromDate = '2024-01-01';
    component.toDate = '2024-12-31';
    component.load();
    daily().flush({ responseCode: 204 });
    expect(component.totals).toBeUndefined();
    for (const end of ['2025-01-01', '2023-12-31', '2024-02-30']) {
      component.toDate = end;
      component.load();
      expect(component.periodError).toBeTruthy();
    }
    component.mode = 'day';
    component.day = '9999-12-31';
    component.load();
    expect(component.canWrite).toBeFalse();
  });

  it('requires confirmation, prevents double submission and refreshes both views', () => {
    daily().flush({ responseCode: 204 });
    monthly().flush({ responseCode: 200, payload: { unresolvedDays: 31 } });
    spyOn(window, 'confirm').and.returnValues(false, true);
    component.calculate(false);
    expect(component.saving).toBeFalse();
    component.calculate(false);
    component.calculate(false);
    request('generateDailyAttendanceSummary').flush({ responseCode: 200 });
    daily().flush({ responseCode: 200, listPayload: [{ attendanceStatus: 'HALF_DAY' }] });
    monthly().flush({ responseCode: 200, payload: { halfDays: 1 } });
    expect(component.totals?.halfDays).toBe(1);
    expect(component.rows.length).toBe(1);
  });

  it('retains daily records when payroll prevents recalculation', () => {
    daily().flush({ responseCode: 200, listPayload: [{ attendanceStatus: 'PRESENT' }] });
    monthly().flush({ responseCode: 200, payload: { presentDays: 1 } });
    spyOn(window, 'confirm').and.returnValue(true);
    component.calculate(true);
    request('recalculateAttendanceSummary').flush({ responseCode: 409, responseMessage: 'Payroll locked' });
    expect(component.actionError).toBe('Payroll locked');
    expect(component.rows.length).toBe(1);
    expect(component.saving).toBeFalse();
  });
});
