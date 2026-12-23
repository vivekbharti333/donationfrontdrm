import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { CookieService } from 'ngx-cookie-service';
import { Constant } from 'src/app/core/constant/constants';

export interface ShiftAssignment {
  shiftId: number;
  effectiveFrom: string;
  effectiveTo: string | null;
}

export interface ShiftMapping extends ShiftAssignment {
  id: number;
  userId: number;
  shiftName: string;
  shiftStartTime: string;
  shiftEndTime: string;
  status: string;
}

interface MappingResponse {
  responseCode: number;
  responseMessage: string;
  payload?: ShiftMapping;
  listPayload?: ShiftMapping[];
}

@Injectable({ providedIn: 'root' })
export class UserShiftMappingService {
  constructor(private http: HttpClient, private cookies: CookieService) { }

  getUserShiftMapping(userId: number) {
    const payload = { userId, superadminId: this.cookies.get('superadminId') };
    return this.http.post<MappingResponse>(Constant.Site_Url + 'getUserShiftMapping', { payload });
  }

  addUserShiftMapping(userId: number, assignment: ShiftAssignment, id?: number) {
    const payload = { ...assignment, ...(id ? { id } : {}), userId, superadminId: this.cookies.get('superadminId') };
    return this.http.post<MappingResponse>(Constant.Site_Url + (id ? 'updateUserShiftMapping' : 'addUserShiftMapping'), { payload });
  }
}
