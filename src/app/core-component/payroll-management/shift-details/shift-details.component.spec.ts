import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CookieService } from 'ngx-cookie-service';
import { Constant } from 'src/app/core/constant/constants';
import { ShiftDetailsComponent } from './shift-details.component';

describe('ShiftDetailsComponent', () => {
  let component: ShiftDetailsComponent;
  let http: HttpTestingController;
  const lookup = () => http.expectOne(Constant.Site_Url + 'getShiftDetails');

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [NoopAnimationsModule, ShiftDetailsComponent, HttpClientTestingModule],
      providers: [{ provide: CookieService, useValue: {
        get: (key: string) => key === 'roleType' ? 'SUPERADMIN' : '42'
      } }]
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(ShiftDetailsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('saves an overnight shift once and refreshes the list', () => {
    const first = lookup();
    expect(first.request.body.payload.superadminId).toBe('42');
    first.flush({ responseCode: 204 });
    expect(component.visible).toBeFalse();
    component.openNew();
    expect(component.visible).toBeTrue();
    const shift = { shiftName: 'Night', shiftStartTime: '22:00', shiftEndTime: '06:00',
      breakMinutes: 30, graceMinutes: 10 };
    component.form.patchValue(shift);
    expect(component.workingMinutes).toBe(450);
    component.addShiftDetails();
    component.addShiftDetails();
    const save = http.expectOne(Constant.Site_Url + 'addShiftDetails');
    expect(save.request.method).toBe('POST');
    expect(save.request.body.payload).toEqual({ ...shift, superadminId: '42' });
    save.flush({ responseCode: 200 });
    lookup().flush({ responseCode: 200, listPayload: [{ ...shift, workingHours: 7.5 }] });
    expect(component.visible).toBeFalse();
    expect(component.shifts[0].workingHours).toBe(7.5);
    expect(component.form.controls.shiftName.value).toBe('');
  });

  it('edits a shift without treating its own name as a duplicate', () => {
    const row = { id: 4, status: 'ACTIVE', shiftName: 'Night', shiftStartTime: '22:00', shiftEndTime: '06:00',
      breakMinutes: 30, graceMinutes: 10, workingHours: 7.5 };
    lookup().flush({ responseCode: 200, listPayload: [row] });
    component.openNew(row);
    component.form.patchValue({ graceMinutes: 8 });
    component.addShiftDetails();
    const edit = http.expectOne(Constant.Site_Url + 'updateShiftDetails');
    expect(edit.request.body.payload.id).toBe(4);
    expect(edit.request.body.payload.graceMinutes).toBe(8);
    edit.flush({ responseCode: 200 });
    lookup().flush({ responseCode: 204 });
  });

  it('blocks duplicate names, equal times and invalid break or grace minutes', () => {
    lookup().flush({ responseCode: 200, listPayload: [{ shiftName: 'General' }] });
    component.form.patchValue({ shiftName: ' general ' });
    component.addShiftDetails();
    expect(component.saveError).toBeTruthy();
    component.form.patchValue({ shiftName: 'Day', shiftEndTime: '09:00' });
    component.addShiftDetails();
    component.form.patchValue({ shiftEndTime: '10:00', breakMinutes: 60 });
    component.addShiftDetails();
    component.form.patchValue({ breakMinutes: 10, graceMinutes: 50 });
    component.addShiftDetails();
  });

  it('preserves the draft when the backend rejects a save', () => {
    lookup().flush({ responseCode: 204 });
    component.openNew();
    component.form.patchValue({ shiftName: 'Morning' });
    component.addShiftDetails();
    http.expectOne(Constant.Site_Url + 'addShiftDetails').flush({ responseCode: 400, responseMessage: 'Rejected' });
    expect(component.visible).toBeTrue();
    expect(component.saveError).toBe('Rejected');
    expect(component.form.controls.shiftName.value).toBe('Morning');
    expect(component.saving).toBeFalse();
  });
});
