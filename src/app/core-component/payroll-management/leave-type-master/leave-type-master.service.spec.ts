import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CookieService } from 'ngx-cookie-service';
import { Constant } from 'src/app/core/constant/constants';
import { LeaveTypeMasterService } from './leave-type-master.service';

describe('LeaveTypeMasterService', () => {
  let http: HttpTestingController;
  let service: LeaveTypeMasterService;
  const fields = { leaveName: 'Casual Leave', isPaid: true, annualQuota: 12.5, carryForwardAllowed: false };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [{ provide: CookieService, useValue: { get: () => '42' } }]
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(LeaveTypeMasterService);
  });

  afterEach(() => http.verify());

  function check(endpoint: string, fields: object) {
    const req = http.expectOne(Constant.Site_Url + endpoint);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ payload: { ...fields, superadminId: '42' } });
    req.flush({ responseCode: 200 });
  }

  it('distinguishes all types from the active-only employee lookup', () => {
    service.getLeaveTypeMaster().subscribe();
    check('getLeaveTypeMaster', {});
    service.getLeaveTypeMaster(true).subscribe();
    check('getLeaveTypeMaster', { active: true });
  });

  it('creates without an ID and updates without changing code or status', () => {
    service.addLeaveTypeMaster('CL', fields).subscribe();
    check('addLeaveTypeMaster', { ...fields, leaveType: 'CL', active: true });
    service.updateLeaveTypeMaster(7, fields).subscribe();
    check('updateLeaveTypeMaster', { ...fields, id: 7 });
  });

  it('sends explicit false and true for status changes', () => {
    for (const active of [false, true]) {
      service.updateLeaveTypeStatus(7, active).subscribe();
      check('updateLeaveTypeStatus', { id: 7, active });
    }
  });
});
