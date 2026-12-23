import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CookieService } from 'ngx-cookie-service';
import { Constant } from 'src/app/core/constant/constants';
import { UserLeaveBalanceService } from './user-leave-balance.service';

describe('UserLeaveBalanceService', () => {
  let service: UserLeaveBalanceService;
  let http: HttpTestingController;
  const key = { userId: 7, leaveYear: 2026, leaveTypeId: 3 };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [{ provide: CookieService, useValue: { get: () => '42' } }]
    });
    service = TestBed.inject(UserLeaveBalanceService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  function check(endpoint: string, fields: object) {
    const request = http.expectOne(Constant.Site_Url + endpoint);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ payload: { ...fields, superadminId: '42' } });
    request.flush({ responseCode: 200 });
  }

  it('supports both yearly and single-type lookups', () => {
    service.getUserLeaveBalance(7, 2026).subscribe();
    check('getUserLeaveBalance', { userId: 7, leaveYear: 2026 });
    service.getUserLeaveBalance(7, 2026, 3).subscribe();
    check('getUserLeaveBalance', key);
  });

  it('distinguishes automatic allocation from an explicit zero', () => {
    service.addUserLeaveBalance(key).subscribe();
    check('addUserLeaveBalance', key);
    service.addUserLeaveBalance(key, 0).subscribe();
    check('addUserLeaveBalance', { ...key, allocatedDays: 0 });
  });

  it('updates by employee, type and year with the full allocation', () => {
    service.updateUserLeaveBalance(key, 12.5).subscribe();
    check('updateUserLeaveBalance', { ...key, allocatedDays: 12.5 });
  });
});
