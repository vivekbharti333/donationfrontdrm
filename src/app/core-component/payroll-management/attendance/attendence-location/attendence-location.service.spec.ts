import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CookieService } from 'ngx-cookie-service';
import { Constant } from 'src/app/core/constant/constants';
import { AttendenceLocationService } from './attendence-location.service';

describe('AttendenceLocationService', () => {
  it('posts the signed-in organization when listing, adding and updating locations', () => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [{ provide: CookieService, useValue: { get: (key: string) => key === 'superadminId' ? 'org1' : '' } }],
    });
    const service = TestBed.inject(AttendenceLocationService);
    const http = TestBed.inject(HttpTestingController);
    service.getAttendanceLocationsBySuperadminId().subscribe();
    const list = http.expectOne(Constant.Site_Url + 'getAttendanceLocationsBySuperadminId');
    expect(list.request.method).toBe('POST');
    expect(list.request.body).toEqual({ payload: { superadminId: 'org1' } });
    list.flush({ responseCode: 204 });
    const location = { locationName: 'Office', address: '', latitude: 0, longitude: 77, radiusMeter: 50 };
    service.addAttendanceLocation(location).subscribe();
    const add = http.expectOne(Constant.Site_Url + 'addAttendanceLocation');
    expect(add.request.method).toBe('POST');
    expect(add.request.body).toEqual({ payload: { ...location, superadminId: 'org1' } });
    add.flush({ responseCode: 200 });
    const changes = { ...location, radiusMeter: 100 };
    service.updateAttendenceLocation(12, changes).subscribe();
    const update = http.expectOne(Constant.Site_Url + 'updateAttendenceLocation');
    expect(update.request.method).toBe('POST');
    expect(update.request.body).toEqual({ payload: { ...changes, id: 12, superadminId: 'org1' } });
    update.flush({ responseCode: 200 });
    for (const status of ['INACTIVE', 'ACTIVE'] as const) {
      service.updateAttendanceLocationStatus(12, status).subscribe();
      const change = http.expectOne(Constant.Site_Url + 'updateAttendanceLocationStatus');
      expect(change.request.method).toBe('POST');
      expect(change.request.body).toEqual({ payload: { id: 12, status, superadminId: 'org1' } });
      change.flush({ responseCode: 200 });
    }
    http.verify();
  });
});
