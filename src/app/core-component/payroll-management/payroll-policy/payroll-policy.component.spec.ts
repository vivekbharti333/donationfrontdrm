import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CookieService } from 'ngx-cookie-service';
import { Constant } from 'src/app/core/constant/constants';
import { PayrollPolicyComponent } from './payroll-policy.component';

describe('PayrollPolicyComponent', () => {
  let component: PayrollPolicyComponent;
  let http: HttpTestingController;
  const lookup = () => http.expectOne(Constant.Site_Url + 'getPayrollPolicyHistory');

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [PayrollPolicyComponent, HttpClientTestingModule],
      providers: [{ provide: CookieService, useValue: {
        get: (key: string) => key === 'roleType' ? 'SUPERADMIN' : '42'
      } }]
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(PayrollPolicyComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('saves an overnight policy once and refreshes all periods', () => {
    const initial = lookup();
    expect(initial.request.body).toEqual({ payload: { superadminId: '42' } });
    initial.flush({ responseCode: 204 });
    component.form.patchValue({ shiftStartTime: '22:00', shiftEndTime: '06:00', effectiveFrom: '2026-12-01' });
    component.toggleDay('SATURDAY');
    component.addPayrollPolicy();
    component.addPayrollPolicy();
    const save = http.expectOne(Constant.Site_Url + 'addPayrollPolicy');
    expect(save.request.method).toBe('POST');
    expect(save.request.body.payload).toEqual(jasmine.objectContaining({
      superadminId: '42', weeklyOff: 'SUNDAY,SATURDAY', effectiveTo: null
    }));
    save.flush({ responseCode: 200 });
    lookup().flush({ responseCode: 200, listPayload: [save.request.body.payload] });
    expect(component.latest?.effectiveFrom).toBe('2026-12-01');
    expect(component.form.controls.effectiveFrom.value).toBe('');
    expect(component.form.controls.weeklyOff.value).toEqual(['SUNDAY', 'SATURDAY']);
  });

  it('updates a selected historical policy by ID', () => {
    lookup().flush({
      responseCode: 200, listPayload: [{ ...component.form.getRawValue(), id: 6,
        weeklyOff: 'SUNDAY', effectiveFrom: '2025-01-01', effectiveTo: '2025-12-31' }]
    });
    component.openNew(component.history[0]);
    component.addPayrollPolicy();
    const edit = http.expectOne(Constant.Site_Url + 'updatePayrollPolicy');
    expect(edit.request.body.payload.id).toBe(6);
    expect(edit.request.body.payload.weeklyOff).toBe('SUNDAY');
    edit.flush({ responseCode: 409, responseMessage: 'Policy in use' });
    expect(component.saveError).toBe('Policy in use');
  });

  it('blocks invalid thresholds and overlapping dates', () => {
    lookup().flush({ responseCode: 200, listPayload: [{
      ...component.form.getRawValue(), weeklyOff: null, effectiveFrom: '2026-12-01', effectiveTo: '2026-12-31'
    }] });
    component.form.patchValue({ effectiveFrom: '2026-12-31' });
    component.addPayrollPolicy();
    expect(component.validationError).toBeTruthy();
    component.form.patchValue({ effectiveFrom: '2027-01-01', halfDayHours: 8 });
    component.addPayrollPolicy();
    expect(component.validationError).toBeTruthy();
  });

  it('lists future, current and expired policies together and searches across periods', () => {
    const base = { ...component.form.getRawValue(), weeklyOff: null };
    lookup().flush({ responseCode: 200, listPayload: [
      { ...base, effectiveFrom: '2099-01-01', effectiveTo: null },
      { ...base, effectiveFrom: '2001-01-01', effectiveTo: '2098-12-31' },
      { ...base, effectiveFrom: '2000-01-01', effectiveTo: '2000-12-31' }
    ] });
    expect(component.matchingPolicies.map(row => component.period(row))).toEqual(['Upcoming', 'Current', 'Expired']);
    component.search = 'expired';
    expect(component.matchingPolicies.length).toBe(1);
    expect(component.history.length).toBe(3);
  });

  it('blocks saving after a failed lookup', () => {
    lookup().flush({ responseCode: 403, responseMessage: 'Access denied' });
    component.form.patchValue({ effectiveFrom: '2027-01-01' });
    component.addPayrollPolicy();
    expect(component.loadError).toBe('Access denied');
  });
});
