import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CookieService } from 'ngx-cookie-service';
import { Constant } from 'src/app/core/constant/constants';
import { AttendanceSummaryService } from './attendance-summary.service';

describe('AttendanceSummaryService', () => {
  let service: AttendanceSummaryService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [{ provide: CookieService, useValue: { get: () => '42' } }]
    });
    service = TestBed.inject(AttendanceSummaryService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function check(endpoint: string, fields: object) {
    const req = http.expectOne(Constant.Site_Url + endpoint);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ payload: { ...fields, userId: 7, superadminId: '42' } });
    req.flush({ responseCode: 200 });
  }

  it('uses salary year and month for both monthly reads', () => {
    const month = { salaryYear: 2024, salaryMonth: 2 };
    service.getDailyAttendanceSummary(7, month).subscribe();
    check('getDailyAttendanceSummary', month);
    service.getMonthlyAttendanceSummary(7, month).subscribe();
    check('getMonthlyAttendanceSummary', month);
  });

  it('distinguishes generating missing days from replacing existing records', () => {
    const day = { attendanceDate: '2024-02-29' };
    const range = { fromDate: '2024-02-01', toDate: '2024-02-29' };
    service.generateDailyAttendanceSummary(7, day).subscribe();
    check('generateDailyAttendanceSummary', day);
    service.recalculateAttendanceSummary(7, range).subscribe();
    check('recalculateAttendanceSummary', range);
  });
});
