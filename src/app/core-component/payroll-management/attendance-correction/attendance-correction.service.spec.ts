import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CookieService } from 'ngx-cookie-service';
import { Constant } from 'src/app/core/constant/constants';
import { AttendanceCorrectionService } from './attendance-correction.service';

describe('AttendanceCorrectionService', () => {
  it('posts both punches and the reason for the signed-in organization', () => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [{ provide: CookieService, useValue: { get: () => '42' } }]
    });
    const http = TestBed.inject(HttpTestingController);
    const fields = { userId: 7, attendanceDate: '2024-02-29', punchIn: '09:00:00',
      punchOut: '18:00:00', reason: 'Missing punch' };
    TestBed.inject(AttendanceCorrectionService).correctUserAttendance(fields).subscribe();
    const req = http.expectOne(Constant.Site_Url + 'correctUserAttendance');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ payload: { ...fields, superadminId: '42' } });
    req.flush({ responseCode: 200 });
    http.verify();
  });
});
