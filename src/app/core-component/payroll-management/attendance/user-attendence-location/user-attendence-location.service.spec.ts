import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CookieService } from 'ngx-cookie-service';
import { Constant } from 'src/app/core/constant/constants';
import { UserAttendenceLocationService } from './user-attendence-location.service';

describe('UserAttendenceLocationService', () => {
  it('posts the organization and the selected IDs, including an explicit clear', () => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [{ provide: CookieService, useValue: { get: (key: string) => key === 'superadminId' ? 'org1' : '' } }],
    });
    const api = TestBed.inject(UserAttendenceLocationService);
    const http = TestBed.inject(HttpTestingController);
    const expectPost = (path: string, data: object) => {
      const request = http.expectOne(Constant.Site_Url + path);
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toEqual({ payload: { superadminId: 'org1', ...data } });
      request.flush({ responseCode: 200 });
    };
    api.getAssignedLocationsBySuperadminId().subscribe();
    expectPost('getAssignedLocationsBySuperadminId', {});
    api.assignUserAttendanceLocations('staff1', [1, 2]).subscribe();
    expectPost('assignUserAttendanceLocations', { loginId: 'staff1', locationIds: [1, 2] });
    api.updateUserAttendanceLocations('staff1', []).subscribe();
    expectPost('updateUserAttendanceLocations', { loginId: 'staff1', locationIds: [] });
    http.verify();
  });
});
