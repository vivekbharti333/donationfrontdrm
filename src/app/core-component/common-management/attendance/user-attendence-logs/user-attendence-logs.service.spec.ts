import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CookieService } from 'ngx-cookie-service';
import { Constant } from 'src/app/core/constant/constants';
import { UserAttendenceLogsService } from './user-attendence-logs.service';

describe('UserAttendenceLogsService', () => {
  it('uses the selected login and signed-in organization for logs and photos', () => {
    const cookies: Record<string, string> = { loginId: 'staff1', superadminId: 'org1' };
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [{ provide: CookieService, useValue: { get: (key: string) => cookies[key] } }],
    });
    const http = TestBed.inject(HttpTestingController);
    const service = TestBed.inject(UserAttendenceLogsService);
    service.getAttendanceLog('staff2').subscribe();
    const request = http.expectOne(Constant.Site_Url + 'getAttendanceLog');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ payload: { loginId: 'staff2', superadminId: 'org1' } });
    request.flush({ responseCode: 204 });
    service.getAttendancePhoto(12, 'OUT', 'staff2').subscribe();
    const photo = http.expectOne(Constant.Site_Url + 'getAttendancePhoto');
    expect(photo.request.body.payload).toEqual({ id: 12, requestFor: 'OUT', loginId: 'staff2', superadminId: 'org1' });
    photo.flush({ responseCode: 204 });
    http.verify();
  });
});
