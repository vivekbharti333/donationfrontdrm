import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Constant } from 'src/app/core/constant/constants';

interface AttendanceResponse {
  responseCode: number;
  responseMessage?: string;
  payload?: { respCode: number; respMesg?: string; status?: string };
}

@Injectable({ providedIn: 'root' })
export class AttendanceService {
  constructor(private readonly http: HttpClient) {}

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

  markAttendance(photo: string) {
    return this.http.post<AttendanceResponse>(Constant.Site_Url + 'markUserAttendance', {
      payload: { clickImage: photo.slice(photo.indexOf(',') + 1) },
    });
  }
}
