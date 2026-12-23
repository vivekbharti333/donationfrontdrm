import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { CookieService } from 'ngx-cookie-service';
import { Constant } from 'src/app/core/constant/constants';

export interface LocationInput {
  locationName: string;
  address: string;
  latitude: number;
  longitude: number;
  radiusMeter: number;
}

export interface AttendanceLocation extends LocationInput {
  id: number;
  status: string;
}

interface LocationResponse {
  responseCode: number;
  responseMessage?: string;
  payload?: AttendanceLocation;
  listPayload?: AttendanceLocation[];
}

@Injectable({ providedIn: 'root' })
export class AttendenceLocationService {
  constructor(private http: HttpClient, private cookies: CookieService) {}

  getAttendanceLocationsBySuperadminId() {
    return this.http.post<LocationResponse>(Constant.Site_Url + 'getAttendanceLocationsBySuperadminId', {
      payload: { superadminId: this.cookies.get('superadminId') },
    });
  }

  updateAttendanceLocationStatus(id: number, status: 'ACTIVE' | 'INACTIVE') {
    return this.http.post<LocationResponse>(Constant.Site_Url + 'updateAttendanceLocationStatus', {
      payload: { id, status, superadminId: this.cookies.get('superadminId') },
    });
  }

  updateAttendenceLocation(id: number, location: LocationInput) {
    return this.http.post<LocationResponse>(Constant.Site_Url + 'updateAttendenceLocation', {
      payload: { ...location, id, superadminId: this.cookies.get('superadminId') },
    });
  }

  addAttendanceLocation(location: LocationInput) {
    return this.http.post<LocationResponse>(Constant.Site_Url + 'addAttendanceLocation', {
      payload: { ...location, superadminId: this.cookies.get('superadminId') },
    });
  }
}
