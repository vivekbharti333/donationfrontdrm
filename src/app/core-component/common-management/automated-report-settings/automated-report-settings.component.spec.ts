import { AuthenticationService } from 'src/app/auth/authentication.service';
import { UserManagementService } from '../../user-management/user-management.service';
import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { CookieService } from 'ngx-cookie-service';
import { Constant } from 'src/app/core/constant/constants';
import { AutomatedReportSettingsComponent } from './automated-report-settings.component';
import { AutomatedReportSettingsService } from './automated-report-settings.service';

describe('AutomatedReportSettingsComponent', () => {
  const getUrl = Constant.Site_Url + 'getAutomatedReportSettings';
  const url = Constant.Site_Url + 'addAutomatedReportSettings';
  let http: HttpTestingController;
  let component: AutomatedReportSettingsComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AutomatedReportSettingsComponent, HttpClientTestingModule],
      providers: [
        { provide: CookieService, useValue: { get: (key: string) => key === 'service' ? 'DONATION' : 'ngo1' } },
        { provide: AuthenticationService, useValue: { getLoginUser: () => ({ roleType: 'SUPERADMIN' }) } },
        { provide: UserManagementService, useValue: {} }
      ]
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(AutomatedReportSettingsComponent);
    fixture.detectChanges();
    component = fixture.componentInstance;
  });

  afterEach(() => http.verify());

  it('requests the current month PDF for the supplied organisation', () => {
    http.expectOne(getUrl).flush({ responseCode: 204 });
    const service = TestBed.inject(AutomatedReportSettingsService);
    service.monthlyDonationReportPdf('9220208888').subscribe();
    const pdf = http.expectOne(Constant.Site_Url + 'monthlyDonationReportPdf');
    expect(pdf.request.responseType).toBe('blob');
    expect(pdf.request.body).toEqual({
      payload: { requestedFor: 'MONTH', roleType: 'SUPERADMIN', superadminId: '9220208888' }
    });
    pdf.flush(new Blob(['%PDF-'], { type: 'application/pdf' }));
  });

  it('keeps the same frequency independent across donation report types', () => {
    http.expectOne(getUrl).flush({ responseCode: 200, listPayload: [
      { reportType: 'DONATION', frequency: 'DAILY', reportFormat: 'PDF', status: 'ACTIVE' }
    ] });
    expect(component.groups.map(g => g.checked)).toEqual([true, false, false]);
    for (const group of component.groups.slice(1)) {
      component.toggleReport(group, true);
      group.schedules[0].selected = true;
    }
    component.addAutomatedReportSettings();
    for (const type of ['FUNDRAISING_OFFICER', 'PAYMENT_MODE']) {
      const save = http.expectOne(url);
      expect(save.request.body.payload.reportType).toBe(type);
      save.flush({ responseCode: 200 });
    }
  });

  it('checks active schedules and submits only new frequencies', () => {
    const load = http.expectOne(getUrl);
    expect(load.request.method).toBe('POST');
    expect(load.request.body).toEqual({ payload: { superadminId: 'ngo1' } });
    load.flush({ responseCode: 200, listPayload: [
      { reportType: 'DONATION', frequency: 'DAILY', reportFormat: 'PDF', status: 'ACTIVE', recipientEmail: 'admin@example.org' },
      { reportType: 'DONATION', frequency: 'WEEKLY', reportFormat: 'EXCEL', status: 'INACTIVE' }
    ] });
    expect(component.groups[0].schedules.map(item => item.selected)).toEqual([true, false, false]);
    expect(component.recipientEmail).toBe('admin@example.org');
    expect(component.selectedCount).toBe(0);
    component.schedules[2].selected = true;
    component.addAutomatedReportSettings();
    const save = http.expectOne(url);
    expect(save.request.body.payload.frequency).toBe('MONTHLY');
    save.flush({ responseCode: 200 });
    expect(component.schedules[2].selected).toBeTrue();
    expect(component.selectedCount).toBe(0);
  });

  it('blocks saving until a failed lookup is retried', () => {
    http.expectOne(getUrl).flush({ responseCode: 500 });
    component.schedules[0].selected = true;
    component.addAutomatedReportSettings();
    http.expectNone(url);
    component.getAutomatedReportSettings();
    http.expectOne(getUrl).flush({ responseCode: 204 });
    expect(component.loadError).toBe('');
  });

  it('skips an empty selection', () => {
    http.expectOne(getUrl).flush({ responseCode: 204 });
    component.addAutomatedReportSettings();
    http.expectNone(url);
  });

  it('saves sequentially and retries only failures', () => {
    http.expectOne(getUrl).flush({ responseCode: 204 });
    component.groups[0].schedules.forEach(item => item.selected = true);
    component.addAutomatedReportSettings();
    component.addAutomatedReportSettings();
    const daily = http.expectOne(url);
    expect(daily.request.method).toBe('POST');
    expect(daily.request.body.payload).toEqual({
      superadminId: 'ngo1', reportType: 'DONATION', frequency: 'DAILY', reportFormat: 'BOTH', status: 'ACTIVE'
    });
    daily.flush({ responseCode: 200 });
    http.expectOne(url).flush({ responseCode: 409 });
    http.expectOne(url).flush({}, { status: 500, statusText: 'Error' });
    expect(component.selectedCount).toBe(1);
    component.addAutomatedReportSettings();
    const retry = http.expectOne(url);
    expect(retry.request.body.payload.frequency).toBe('MONTHLY');
    retry.flush({ responseCode: 200 });
    expect(component.selectedCount).toBe(0);
    expect(component.saving).toBeFalse();
  });
});
