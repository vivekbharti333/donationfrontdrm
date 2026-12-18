import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { CookieService } from 'ngx-cookie-service';
import { of } from 'rxjs';
import { UserManagementService } from '../../user-management/user-management.service';
import { UserLeaveDetailsComponent } from './user-leave-details.component';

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
    component.selectEmployee(component.employees[0]);
  });

  afterEach(() => http.verify());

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
    component.form.patchValue({
      fromDate: '2026-12-31', toDate: '2026-12-31', halfDay: true, isPaid: false
    });
    component.addUserLeaveDetails();
    component.addUserLeaveDetails();
    const save = http.expectOne(req => req.url.endsWith('addUserLeaveDetails'));
    expect(save.request.method).toBe('POST');
    expect(save.request.body.payload).toEqual({
      userId: 7, superadminId: '42', leaveType: 'CASUAL_LEAVE', fromDate: '2026-12-31',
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
