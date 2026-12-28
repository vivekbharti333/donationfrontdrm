import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { CookieService } from 'ngx-cookie-service';
import { AuthenticationService } from 'src/app/auth/authentication.service';
import { UserShiftMappingComponent } from './user-shift-mapping.component';

describe('UserShiftMappingComponent', () => {
  let component: UserShiftMappingComponent;
  let fixture: ComponentFixture<UserShiftMappingComponent>;
  let http: HttpTestingController;
  const user = { id: 7, firstName: 'Asha', roleType: 'ADMIN', status: 'ACTIVE', superadminId: '42' };
  const lookup = () => http.expectOne(req => req.url.endsWith('getUserShiftMapping'));

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [UserShiftMappingComponent, HttpClientTestingModule, NoopAnimationsModule],
      providers: [
        { provide: CookieService, useValue: {
          get: (key: string) => key === 'roleType' ? 'SUPERADMIN' : key === 'loginId' ? 'manager' : '42'
        } },
        { provide: AuthenticationService, useValue: { getLoginUser: () => ({}) } }
      ]
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(UserShiftMappingComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    const users = http.expectOne(req => req.url.endsWith('/getUserBySuperadminId'));
    expect(users.request.method).toBe('POST');
    expect(users.request.body.payload).toEqual({
      requestedFor: 'OPTION', roleType: 'SUPERADMIN', createdBy: 'manager',
      loginId: 'manager', superadminId: '42', token: '42'
    });
    users.flush({ responseCode: 200, listPayload: [user,
      { ...user, id: '7' }, { ...user, id: 8, status: 'Active' }, { ...user, id: 9, superadminId: '99' },
      { ...user, id: 10, status: 'INACTIVE' }, { ...user, id: 0 }
    ] });
    fixture.detectChanges();
  });

  function flushShifts(): void {
    const request = http.expectOne(req => req.url.endsWith('getShiftDetails'));
    expect(request.request.body.payload.status).toBe('ACTIVE');
    expect(request.request.body.payload.superadminId).toBe('42');
    request.flush({
      responseCode: 200, listPayload: [{ id: '1', shiftName: 'Day' }, { id: 2, shiftName: 'Night' }]
    });
  }

  afterEach(() => http.verify());

  const previous = { shiftId: 1, shiftName: 'Day', effectiveFrom: '2027-01-01', effectiveTo: null };

  it('reads the current role, login and organization cookies on refresh', () => {
    lookup().flush({ responseCode: 204 });
    const cookies: Record<string, string> = {
      roleType: 'MAINADMIN', loginId: 'main', superadminId: '99', token: 'new-token'
    };
    spyOn(TestBed.inject(CookieService), 'get').and.callFake(key => cookies[key]);
    component.loadEmployees();
    const request = http.expectOne(r => r.url.endsWith('/getUserBySuperadminId'));
    expect(request.request.body.payload).toEqual({
      requestedFor: 'OPTION', roleType: 'MAINADMIN', loginId: 'main', createdBy: 'main',
      superadminId: '99', token: 'new-token'
    });
    request.flush({ responseCode: 200, listPayload: [{ ...user, id: 11, superadminId: '99' }] });
    expect(component.employees.map(row => row.id)).toEqual([11]);
    const history = lookup();
    expect(history.request.body.payload).toEqual({ userId: 11, superadminId: '99' });
    history.flush({ responseCode: 204 });
  });

  it('clears employees when the dropdown API returns no records', () => {
    lookup().flush({ responseCode: 204 });
    component.loadEmployees();
    http.expectOne(r => r.url.endsWith('/getUserBySuperadminId')).flush({ responseCode: 204 });
    expect(component.employees).toEqual([]);
    expect(component.employee).toBeNull();
  });

  it('renders the full Users response in Add New and loads the chosen employee', async () => {
    lookup().flush({ responseCode: 204 });
    component.openNew();
    flushShifts();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const select: HTMLSelectElement = fixture.nativeElement.querySelector('.editor-user select');
    expect(select.options.length).toBe(5);
    expect(Array.from(select.options).every(item => !item.disabled)).toBeTrue();
    select.selectedIndex = 2;
    select.dispatchEvent(new Event('change'));
    expect(component.employee?.id).toBe(9);
    expect(component.canAssign).toBeFalse();
    fixture.detectChanges();
    const shift: HTMLSelectElement = fixture.nativeElement.querySelector('select[formControlName="shiftId"]');
    expect(shift.matches(':disabled')).toBeFalse();
    expect(shift.options.length).toBe(3);
    shift.selectedIndex = 1;
    shift.dispatchEvent(new Event('change'));
    expect(component.selectedShift?.id).toBe(1);
    select.selectedIndex = 1;
    select.dispatchEvent(new Event('change'));
    expect(component.selectedShift?.id).toBe(1);
    const request = lookup();
    expect(request.request.body.payload.userId).toBe(8);
    request.flush({ responseCode: 204 });
  });

  it('cancels stale lookups when switching employees', () => {
    expect(component.employees.length).toBe(5);
    expect(component.employees[1].active).toBeTrue();
    const first = lookup();
    component.selectEmployee(component.employees[1]);
    expect(first.cancelled).toBeTrue();
    const next = lookup();
    expect(next.request.body.payload).toEqual({ userId: 8, superadminId: '42' });
    next.flush({ responseCode: 204 });
    expect(component.history).toEqual([]);
  });

  it('keeps unavailable users visible and limits inactive employees to history', () => {
    lookup().flush({ responseCode: 204 });
    for (const option of [component.employees[2], component.employees[4]]) {
      component.selectEmployee(option);
      expect(component.employee).toBe(option);
      expect(component.assignmentNotice).toBeTruthy();
      expect(component.canAssign).toBeFalse();
    }
    component.selectEmployee(component.employees[3]);
    const history = lookup();
    expect(history.request.body.payload.userId).toBe(10);
    history.flush({ responseCode: 204 });
    component.form.patchValue({ shiftId: 1, effectiveFrom: '2027-01-01' });
    component.addUserShiftMapping();
    expect(component.saving).toBeFalse();
  });

  it('excludes the edited mapping from overlap checks', () => {
    const row = { ...previous, id: 12, userId: 7, status: 'ACTIVE', shiftStartTime: '08:00', shiftEndTime: '17:00' };
    lookup().flush({ responseCode: 200, listPayload: [row] });
    component.openNew(row);
    flushShifts();
    component.form.patchValue({ effectiveTo: '2027-01-31' });
    component.addUserShiftMapping();
    const edit = http.expectOne(req => req.url.endsWith('updateUserShiftMapping'));
    expect(edit.request.body.payload.id).toBe(12);
    edit.flush({ responseCode: 200 });
    lookup().flush({ responseCode: 204 });
  });

  it('blocks duplicate shifts and overlapping or reversed dates', () => {
    lookup().flush({ responseCode: 200, listPayload: [previous] });
    component.openNew();
    flushShifts();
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
    component.openNew();
    flushShifts();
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
