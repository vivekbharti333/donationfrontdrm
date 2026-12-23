import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { CookieService } from 'ngx-cookie-service';
import { Constant } from 'src/app/core/constant/constants';

export interface LocationAssignment {
  id: number;
  superadminId: string;
  loginId: string;
  firstName?: string;
  lastName?: string;
  locationId: number;
  locationName: string;
  radiusMeter: number;
  locationStatus: string;
}

interface AssignmentResponse {
  responseCode: number;
  responseMessage?: string;
  listPayload?: LocationAssignment[];
  payload?: { superadminId: string; loginId: string; locationIds: number[] };
}

@Injectable({ providedIn: 'root' })
export class UserAttendenceLocationService {
  constructor(private http: HttpClient, private cookies: CookieService) {}

  getAssignedLocationsBySuperadminId() {
    return this.post('getAssignedLocationsBySuperadminId');
  }

  assignUserAttendanceLocations(loginId: string, locationIds: number[]) {
    return this.post('assignUserAttendanceLocations', { loginId, locationIds });
  }

  updateUserAttendanceLocations(loginId: string, locationIds: number[]) {
    return this.post('updateUserAttendanceLocations', { loginId, locationIds });
  }

  private post(path: string, selection?: { loginId: string; locationIds: number[] }) {
    return this.http.post<AssignmentResponse>(Constant.Site_Url + path, {
      payload: { ...selection, superadminId: this.cookies.get('superadminId') },
    });
  }
}
