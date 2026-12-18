import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { CookieService } from 'ngx-cookie-service';
import { Constant } from 'src/app/core/constant/constants';

export interface ShiftDetails {
  shiftName: string;
  shiftStartTime: string;
  shiftEndTime: string;
  breakMinutes: number;
  graceMinutes: number;
}

export interface ShiftRecord extends ShiftDetails {
  id: number;
  workingHours: number;
  status: string;
}

interface ShiftResponse {
  responseCode: number;
  responseMessage: string;
  payload?: ShiftRecord;
  listPayload?: ShiftRecord[];
}

@Injectable({ providedIn: 'root' })
export class ShiftDetailsService {
  constructor(private http: HttpClient, private cookies: CookieService) { }

  getShiftDetails(id?: number) {
    const payload = { superadminId: this.cookies.get('superadminId'), id };
    return this.http.post<ShiftResponse>(Constant.Site_Url + 'getShiftDetails', { payload });
  }

  addShiftDetails(details: ShiftDetails) {
    const payload = { ...details, superadminId: this.cookies.get('superadminId') };
    return this.http.post<ShiftResponse>(Constant.Site_Url + 'addShiftDetails', { payload });
  }
}
