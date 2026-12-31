import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { CookieService } from 'ngx-cookie-service';
import { Constant } from 'src/app/core/constant/constants';

export interface HolidayFields {
  holidayName: string;
  holidayDate: string;
  isPaid: boolean;
}

export interface Holiday extends HolidayFields {
  id: number;
}

export type HolidayPeriod = { year: number; month?: number } | { fromDate: string; toDate?: string };

interface HolidayResponse {
  responseCode: number;
  responseMessage?: string;
  listPayload?: Holiday[];
  payload?: Holiday;
}

@Injectable({ providedIn: 'root' })
export class HolidayDetailsService {
  private readonly http = inject(HttpClient);
  private readonly cookies = inject(CookieService);

  private post(endpoint: string, fields: object) {
    const payload = { ...fields, superadminId: this.cookies.get('superadminId') };
    return this.http.post<HolidayResponse>(Constant.Site_Url + endpoint, { payload });
  }

  getHolidayDetails(period: HolidayPeriod) {
    return this.post('getHolidayDetails', period);
  }

  addHolidayDetails({ holidayName, holidayDate, isPaid }: HolidayFields) {
    return this.post('addHolidayDetails', { holidayName, holidayDate, isPaid });
  }

  updateHolidayDetails(id: number, fields: HolidayFields) {
    return this.post('updateHolidayDetails', { ...fields, id });
  }

  deleteHolidayDetails(id: number) {
    return this.post('deleteHolidayDetails', { id });
  }
}
