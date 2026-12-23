import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CookieService } from 'ngx-cookie-service';
import { Constant } from 'src/app/core/constant/constants';
import { HolidayDetailsService } from './holiday-details.service';

describe('HolidayDetailsService', () => {
  let service: HolidayDetailsService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [{ provide: CookieService, useValue: { get: () => '42' } }]
    });
    service = TestBed.inject(HolidayDetailsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function check(endpoint: string, fields: object) {
    const req = http.expectOne(Constant.Site_Url + endpoint);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ payload: { ...fields, superadminId: '42' } });
    req.flush({ responseCode: 200 });
  }

  it('sends either year and optional month or a date range', () => {
    const range = { fromDate: '2026-12-01', toDate: '2027-01-31' };
    for (const period of [{ year: 2026 }, { year: 2026, month: 12 }, range]) {
      service.getHolidayDetails(period).subscribe();
      check('getHolidayDetails', period);
    }
  });

  it('omits IDs on creation and preserves false on update', () => {
    const fields = { holidayName: 'Office closure', holidayDate: '2026-12-30', isPaid: false };
    service.addHolidayDetails(fields).subscribe();
    check('addHolidayDetails', fields);
    service.updateHolidayDetails(8, fields).subscribe();
    check('updateHolidayDetails', { ...fields, id: 8 });
    service.deleteHolidayDetails(8).subscribe();
    check('deleteHolidayDetails', { id: 8 });
  });
});
