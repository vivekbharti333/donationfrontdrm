import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { CookieService } from 'ngx-cookie-service';
import { of } from 'rxjs';
import { Constant } from 'src/app/core/constant/constants';
import { UserManagementService } from '../../user-management/user-management.service';
import { UserLeaveBalanceComponent } from './user-leave-balance.component';

describe('UserLeaveBalanceComponent', () => {
  let component: UserLeaveBalanceComponent;
  let http: HttpTestingController;
  const user = { id: 7, firstName: 'Asha', status: 'ACTIVE', superadminId: '42' };
  const type = { id: 3, active: true, leaveType: 'CL', leaveName: 'Casual', isPaid: true,
    carryForwardAllowed: true, annualQuota: 10 };
  const request = (name: string) => http.expectOne(Constant.Site_Url + name);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [UserLeaveBalanceComponent, HttpClientTestingModule, NoopAnimationsModule],
      providers: [
        { provide: CookieService, useValue: { get: (k: string) => k === 'roleType' ? 'SUPERADMIN' : '42' } },
        { provide: UserManagementService, useValue: { getUserListToGetDataForCall: () =>
          of({ responseCode: 200, listPayload: [user, { ...user, id: 8, superadminId: '99' },
            { ...user, id: 9, status: 'INACTIVE' }] }) } }
      ]
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(UserLeaveBalanceComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });
  afterEach(() => http.verify());

  function load(existing = false) {
    request('getLeaveTypeMaster').flush({ responseCode: 200, listPayload: [
      type, { ...type, id: 4, isPaid: false }, { ...type, id: 5, active: false }
    ] });
    request('getUserLeaveBalance').flush(existing ? { responseCode: 200,
      listPayload: [{ leaveTypeId: 3, allocatedDays: 10, usedDays: 4.5 }] } : { responseCode: 204 });
  }

  it('offers eligible types and uses automatic allocation once', () => {
    load();
    expect(component.employees.length).toBe(1);
    expect(component.rows.length).toBe(1);
    component.open(component.rows[0]);
    component.save();
    component.save();
    const req = request('addUserLeaveBalance');
    expect(req.request.body.payload).toEqual({ userId: 7, leaveYear: component.year, leaveTypeId: 3, superadminId: '42' });
    req.flush({ responseCode: 200 });
    load(true);
    expect(component.rows[0].balance?.allocatedDays).toBe(10);
  });

  it('cancels stale requests and requires a total before future carry-forward', () => {
    const types = request('getLeaveTypeMaster');
    const balances = request('getUserLeaveBalance');
    component.year++;
    component.load();
    expect(types.cancelled && balances.cancelled).toBeTrue();
    load();
    component.open(component.rows[0]);
    expect(component.automatic).toBeFalse();
    component.save();
    expect(component.amountError).toBeTruthy();
  });

  it('blocks invalid totals and keeps the draft on rejection', () => {
    load(true);
    component.open(component.rows[0]);
    for (const days of [4.49, 5.123, 100000]) {
      component.days = days;
      component.save();
      expect(component.amountError).toBeTruthy();
    }
    component.days = 4.5;
    component.save();
    request('updateUserLeaveBalance').flush({ responseCode: 409, responseMessage: 'Balance changed' });
    expect(component.saveError).toBe('Balance changed');
    expect(component.editor.nativeElement.open).toBeTrue();
  });
});
