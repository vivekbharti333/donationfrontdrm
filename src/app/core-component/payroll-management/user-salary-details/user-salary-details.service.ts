import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { CookieService } from 'ngx-cookie-service';
import { Constant } from 'src/app/core/constant/constants';

export interface SalaryDetails {
  monthlySalary: number;
  overtimeRate: number;
  effectiveFrom: string;
  effectiveTo: string | null;
}

interface SalaryResponse {
  responseCode: number;
  responseMessage: string;
  payload?: SalaryDetails;
}

@Injectable({ providedIn: 'root' })
export class UserSalaryDetailsService {
  constructor(private http: HttpClient, private cookies: CookieService) { }

  getUserSalaryDetails(userId: number) {
    const payload = { userId, superadminId: this.cookies.get('superadminId') };
    return this.http.post<SalaryResponse>(Constant.Site_Url + 'getUserSalaryDetails', { payload });
  }

  addUserSalaryDetails(userId: number, details: SalaryDetails) {
    const payload = {
      ...details,
      userId,
      superadminId: this.cookies.get('superadminId'),
      salaryType: 'MONTHLY'
    };
    return this.http.post<SalaryResponse>(Constant.Site_Url + 'addUserSalaryDetails', { payload });
  }
}
