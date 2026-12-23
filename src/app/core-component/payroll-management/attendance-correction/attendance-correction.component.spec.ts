import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { CookieService } from 'ngx-cookie-service';
import { of } from 'rxjs';
import { Constant } from 'src/app/core/constant/constants';
import { UserManagementService } from '../../user-management/user-management.service';
import { AttendanceCorrectionComponent } from './attendance-correction.component';

describe('AttendanceCorrectionComponent', () => {
  let http: HttpTestingController;
  let component: AttendanceCorrectionComponent;
  const user = { id: 7, firstName: 'Asha', status: 'ACTIVE', superadminId: '42' };
  const daily = () => http.expectOne(Constant.Site_Url + 'getDailyAttendanceSummary');
  const save = () => http.expectOne(Constant.Site_Url + 'correctUserAttendance');
  const draft = { punchIn: '09:00', punchOut: '18:00', reason: 'Missed checkout' };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AttendanceCorrectionComponent, HttpClientTestingModule, NoopAnimationsModule],
      providers: [
        { provide: CookieService, useValue: { get: (key: string) => key === 'roleType' ? 'SUPERADMIN' : '42' } },
        { provide: UserManagementService, useValue: { getUserListToGetDataForCall: () =>
          of({ responseCode: 200, listPayload: [user, { ...user, id: 8 },
            { ...user, id: 9, superadminId: '99' }, { ...user, id: 10, status: 'INACTIVE' }] }) } }
      ]
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(AttendanceCorrectionComponent);
    component = fixture.componentInstance;
    component.day = '2024-02-29';
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('cancels stale lookups and prefills only the selected employee’s punches', () => {
    expect(component.employees.length).toBe(2);
    const old = daily();
    component.employee = component.employees[1];
    component.load();
    expect(old.cancelled).toBeTrue();
    const lookup = daily();
    expect(lookup.request.body.payload).toEqual({ superadminId: '42', userId: 8, attendanceDate: component.day });
    lookup.flush({ responseCode: 200, listPayload: [{ attendanceDate: component.day,
      firstPunchIn: '2024-02-29T09:15:21', lastPunchOut: null }] });
    expect(component.form.getRawValue()).toEqual({ punchIn: '09:15:21', punchOut: '', reason: '' });
  });

  it('blocks invalid times, reasons and dates', () => {
    daily().flush({ responseCode: 204 });
    const confirm = spyOn(window, 'confirm').and.returnValue(true);
    for (const invalid of [{ punchOut: '09:00:00' }, { punchIn: '' }, { reason: '  ' }, { reason: 'x'.repeat(501) }]) {
      component.form.patchValue({ ...draft, ...invalid });
      component.save();
    }
    expect(confirm).not.toHaveBeenCalled();
    for (const day of ['2024-02-30', '9999-01-01', '']) {
      component.day = day;
      component.load();
      expect(component.ready).toBeFalse();
    }
  });

  it('confirms an overnight shift, submits once and uses the returned summary', () => {
    daily().flush({ responseCode: 204 });
    component.form.patchValue({ punchIn: '22:00', punchOut: '06:15:21', reason: ' Night shift ' });
    expect(component.overnight).toBeTrue();
    spyOn(window, 'confirm').and.returnValues(false, true);
    component.save();
    expect(component.saving).toBeFalse();
    component.save();
    component.save();
    const req = save();
    expect(req.request.body.payload).toEqual({ userId: 7, superadminId: '42', attendanceDate: component.day,
      punchIn: '22:00:00', punchOut: '06:15:21', reason: 'Night shift' });
    req.flush({ responseCode: 200, payload: { attendanceDate: component.day, attendanceStatus: 'PRESENT',
      firstPunchIn: '2024-02-29T22:00:00', lastPunchOut: '2024-03-01T06:15:21' } });
    expect(component.summary?.attendanceStatus).toBe('PRESENT');
    expect(component.form.controls.reason.value).toBe('');
  });

  it('retains the draft when payroll is locked', () => {
    daily().flush({ responseCode: 204 });
    component.form.patchValue(draft);
    spyOn(window, 'confirm').and.returnValue(true);
    component.save();
    save().flush({ responseCode: 409, responseMessage: 'Payroll locked' });
    expect(component.saveError).toBe('Payroll locked');
    expect(component.form.getRawValue()).toEqual(draft);
    expect(component.saving).toBeFalse();
  });
});
