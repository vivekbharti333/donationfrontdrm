import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Constant } from 'src/app/core/constant/constants';

export type ReportType = 'DONATION' | 'FUNDRAISING_OFFICER' | 'PAYMENT_MODE';
export type ReportFrequency = 'DAILY' | 'WEEKLY' | 'MONTHLY';
export type ReportFormat = 'PDF' | 'EXCEL' | 'BOTH';

export interface ReportSetting {
  id: number;
  superadminId: string;
  frequency: ReportFrequency;
  reportType: string;
  reportFormat: ReportFormat;
  recipientEmail: string;
  status: 'ACTIVE' | 'INACTIVE';
}

interface SettingsResponse {
  listPayload?: ReportSetting[];
  responseCode: number | string;
  responseMessage: string;
  payload?: ReportSetting;
}

@Injectable({ providedIn: 'root' })
export class AutomatedReportSettingsService {
  constructor(private http: HttpClient) { }

  monthlyDonationReportPdf(superadminId: string) {
    const payload = { requestedFor: 'MONTH', roleType: 'SUPERADMIN', superadminId };
    return this.http.post(Constant.Site_Url + 'monthlyDonationReportPdf', { payload }, { responseType: 'blob' });
  }

  getAutomatedReportSettings(superadminId: string) {
    const payload = { superadminId };
    return this.http.post<SettingsResponse>(Constant.Site_Url + 'getAutomatedReportSettings', { payload });
  }

  addAutomatedReportSettings(superadminId: string, reportType: ReportType, frequency: ReportFrequency, reportFormat: ReportFormat) {
    const payload = {
      superadminId,
      reportType,
      frequency,
      reportFormat,
      status: 'ACTIVE'
    };
    return this.http.post<SettingsResponse>(Constant.Site_Url + 'addAutomatedReportSettings', { payload });
  }

  updateAutomatedReportSettings(superadminId: string, id: number, reportType: ReportType, frequency: ReportFrequency,
    reportFormat: ReportFormat, status: 'ACTIVE' | 'INACTIVE') {
    const payload = { id, superadminId, reportType, frequency, reportFormat, status };
    return this.http.post<SettingsResponse>(Constant.Site_Url + 'updateAutomatedReportSettings', { payload });
  }
}
