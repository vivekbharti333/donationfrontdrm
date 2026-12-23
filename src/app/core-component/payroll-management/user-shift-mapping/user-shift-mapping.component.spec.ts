import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { CookieService } from 'ngx-cookie-service';
import { of } from 'rxjs';
import { UserManagementService } from '../../user-management/user-management.service';
import { UserShiftMappingComponent } from './user-shift-mapping.component';

describe('UserShiftMappingComponent', () => {
  let component: UserShiftMappingComponent;
  let http: HttpTestingController;
  const user = { id: 7, firstName: 'Asha', roleType: 'ADMIN', status: 'ACTIVE', superadminId: '42' };
  const lookup = () => http.expectOne(req => req.url.endsWith('getUserShiftMapping'));

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [UserShiftMappingComponent, HttpClientTestingModule, NoopAnimationsModule],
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
    const fixture = TestBed.createComponent(UserShiftMappingComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    http.expectOne(req => req.url.endsWith('getShiftDetails')).flush({
      responseCode: 200, listPayload: [{ id: 1, shiftName: 'Day' }, { id: 2, shiftName: 'Night' }]
    });
  });

  afterEach(() => http.verify());

  const previous = { shiftId: 1, shiftName: 'Day', effectiveFrom: '2027-01-01', effectiveTo: null };

  it('cancels stale lookups when switching employees', () => {
    expect(component.employees.length).toBe(2);
    const first = lookup();
    component.selectEmployee(component.employees[1]);
    expect(first.cancelled).toBeTrue();
    const next = lookup();
    expect(next.request.body.payload).toEqual({ userId: 8, superadminId: '42' });
    next.flush({ responseCode: 204 });
    expect(component.history).toEqual([]);
  });

  it('excludes the edited mapping from overlap checks', () => {
    const row = { ...previous, id: 12, userId: 7, status: 'ACTIVE', shiftStartTime: '08:00', shiftEndTime: '17:00' };
    lookup().flush({ responseCode: 200, listPayload: [row] });
    component.openNew(row);
    component.form.patchValue({ effectiveTo: '2027-01-31' });
    component.addUserShiftMapping();
    const edit = http.expectOne(req => req.url.endsWith('updateUserShiftMapping'));
    expect(edit.request.body.payload.id).toBe(12);
    edit.flush({ responseCode: 200 });
    lookup().flush({ responseCode: 204 });
  });

  it('blocks duplicate shifts and overlapping or reversed dates', () => {
    lookup().flush({ responseCode: 200, listPayload: [previous] });
    component.form.patchValue({ shiftId: 1, effectiveFrom: '2027-02-01' });
    component.addUserShiftMapping();
    expect(component.periodError).toBeTruthy();
    component.form.patchValue({ shiftId: 2, effectiveFrom: '2027-01-01' });
    component.addUserShiftMapping();
    expect(component.periodError).toBeTruthy();
    component.form.patchValue({ effectiveTo: '2026-12-31' });
    component.addUserShiftMapping();
    expect(component.periodError).toBeTruthy();
  });

  it('saves a replacement once and refreshes the history', () => {
    lookup().flush({ responseCode: 200, listPayload: [previous] });
    component.form.patchValue({ shiftId: 2, effectiveFrom: '2027-02-01' });
    expect(component.previousShift?.shiftName).toBe('Day');
    component.addUserShiftMapping();
    component.addUserShiftMapping();
    const save = http.expectOne(req => req.url.endsWith('addUserShiftMapping'));
    expect(save.request.method).toBe('POST');
    expect(save.request.body.payload).toEqual({
      superadminId: '42', userId: 7, shiftId: 2, effectiveFrom: '2027-02-01', effectiveTo: null
    });
    save.flush({ responseCode: 200 });
    lookup().flush({ responseCode: 200, listPayload: [
      { ...save.request.body.payload, shiftName: 'Night' }, { ...previous, effectiveTo: '2027-01-31' }
    ] });
    expect(component.history.length).toBe(2);
    expect(component.form.controls.shiftId.value).toBe(0);
  });
});
