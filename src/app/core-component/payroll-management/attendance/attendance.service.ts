import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Constant } from 'src/app/core/constant/constants';
import { CookieService } from 'ngx-cookie-service';
import type { AttendanceArea } from './attendance-geofence';

interface AttendanceResponse<T = { respCode: number; respMesg?: string; status?: string }> {
  responseCode: number;
  responseMessage?: string;
  payload?: T;
}

@Injectable({ providedIn: 'root' })
export class AttendanceService {
  constructor(
    private readonly http: HttpClient,
    private readonly cookieService: CookieService,
  ) {}

  getEnrollmentStatus(loginId: string) {
    return this.http.post<AttendanceResponse<boolean | { respCode: number; status: 'ENROLLED' | 'NOT_ENROLLED' }>>(
      Constant.Site_Url + 'getFaceEnrollmentStatus',
      {
        payload: {
          loginId,
          superadminId: this.cookieService.get('superadminId'),
        },
      },
    );
  }

  enroll(loginId: string, photos: readonly string[]) {
    return this.http.post<AttendanceResponse>(Constant.Site_Url + 'enrollUserAttendence', {
      payload: {
        loginId,
        userEnrollImagesRequest: photos.map(photo => ({
          userImage: photo.slice(photo.indexOf(',') + 1),
        })),
      },
    });
  }

  getUserAttendanceLocations(loginId: string) {
    return this.http.post<{ responseCode: number; listPayload?: AttendanceArea[] }>(
      Constant.Site_Url + 'getUserAttendanceLocations',
      { payload: { loginId, superadminId: this.cookieService.get('superadminId') } },
    );
  }

  markAttendance(photo: string, loginId: string, location: GeolocationCoordinates) {
    return this.http.post<AttendanceResponse>(Constant.Site_Url + 'markUserAttendance', {
      payload: {
        loginId,
        superadminId: this.cookieService.get('superadminId'),
        latitude: location.latitude,
        longitude: location.longitude,
        accuracyMeter: location.accuracy,
        clickImage: photo.slice(photo.indexOf(',') + 1),
      },
    });
  }
}
