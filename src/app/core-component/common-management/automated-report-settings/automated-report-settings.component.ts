import { CommonModule } from '@angular/common';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { AuthenticationService } from 'src/app/auth/authentication.service';
import { CookieService } from 'ngx-cookie-service';
import { DropdownModule } from 'primeng/dropdown';
import { Constant } from 'src/app/core/constant/constants';
import { UserManagementService } from '../../user-management/user-management.service';
import { Subscription, catchError, concatMap, defaultIfEmpty, finalize, from, map, of } from 'rxjs';
import { AutomatedReportSettingsService, ReportFormat, ReportFrequency, ReportType, ReportSetting } from './automated-report-settings.service';

interface Account {
  loginId: string;
  service?: string;
  superadminId?: string;
  roleType: string;
  firstName?: string;
  lastName?: string;
}

interface ReportOption {
  label: string;
  owner: string;
}

interface Schedule {
  reportType: ReportType;
  frequency: ReportFrequency;
  label: string;
  icon: string;
  selected: boolean;
  saved?: ReportSetting;
  format: ReportFormat;
  result?: 'saved' | 'exists' | 'error';
  message?: string;
}

@Component({
  selector: 'app-automated-report-settings',
  standalone: true,
  imports: [CommonModule, FormsModule, DropdownModule],
  templateUrl: './automated-report-settings.component.html',
  styleUrl: './automated-report-settings.component.scss'
})
export class AutomatedReportSettingsComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly cookies = inject(CookieService);
  private readonly users = inject(UserManagementService);
  private lookup?: Subscription;
  private readonly login = inject(AuthenticationService).getLoginUser();
  readonly isMainAdmin = (this.login?.roleType || this.cookies.get('roleType')) === Constant.mainAdmin;
  readonly loginOwner = this.cookies.get('superadminId') || this.login?.superadminId;
  accounts: ReportOption[] = [];
  selectedAccount: ReportOption | null = null;
  loadingAccounts = false;
  accountsError = '';

  get owner(): string | undefined {
    return this.isMainAdmin ? this.selectedAccount?.owner : this.loginOwner;
  }

  readonly donationService = String(this.cookies.get('service') || this.login?.service || '').trim().toUpperCase() === 'DONATION';
  readonly reports = [
    { type: 'DONATION', label: 'Donation Report', icon: 'heart', description: 'Donation totals and receipts' },
    { type: 'FUNDRAISING_OFFICER', label: 'Fundraising Officer Reports', icon: 'user-check', description: 'Collections by officer' },
    { type: 'PAYMENT_MODE', label: 'Payment Mode Report', icon: 'credit-card', description: 'Collections by payment method' }
  ] as const;
  readonly schedules: Schedule[] = this.reports.flatMap(({ type }): Schedule[] => [
    { reportType: type, frequency: 'DAILY', label: 'Daily', icon: 'sun', selected: false, format: 'BOTH' },
    { reportType: type, frequency: 'WEEKLY', label: 'Weekly', icon: 'calendar', selected: false, format: 'BOTH' },
    { reportType: type, frequency: 'MONTHLY', label: 'Monthly', icon: 'bar-chart-2', selected: false, format: 'BOTH' }
  ]);
  readonly formats: { value: ReportFormat; label: string }[] = [
    { value: 'PDF', label: 'PDF' },
    { value: 'EXCEL', label: 'Excel' },
    { value: 'BOTH', label: 'PDF + Excel' }
  ];
  readonly groups = this.reports.map(report => ({
    ...report, checked: false, schedules: this.schedules.filter(item => item.reportType === report.type)
  }));
  reportFormat: ReportFormat = 'BOTH';
  loading = false;
  loadError = '';
  saving = false;
  feedback = '';
  recipientEmail = '';

  private readonly sanitizer = inject(DomSanitizer);
  private previewRequest?: Subscription;
  previewUrl = '';
  previewSource?: SafeResourceUrl;
  previewLoading = false;
  previewError = '';

  constructor(private service: AutomatedReportSettingsService) {
    this.destroyRef.onDestroy(() => this.closePreview());
  }

  closePreview(): void {
    this.previewRequest?.unsubscribe();
    if (this.previewUrl) URL.revokeObjectURL(this.previewUrl);
    this.previewUrl = this.previewError = '';
    this.previewSource = undefined;
  }

  previewMonthlyDonations(): void {
    const owner = this.owner;
    if (!owner || this.previewLoading || this.loading || this.loadError) return;
    this.closePreview();
    this.previewLoading = true;
    const failed = 'Unable to load the monthly donation PDF. Please try again.';
    this.previewRequest = this.service.monthlyDonationReportPdf(owner).pipe(
      defaultIfEmpty(null),
      finalize(() => this.previewLoading = false)
    ).subscribe({
      next: pdf => {
        if (!pdf?.size || pdf.type.split(';')[0] !== 'application/pdf') {
          this.previewError = failed;
          return;
        }
        this.previewUrl = URL.createObjectURL(pdf);
        this.previewSource = this.sanitizer.bypassSecurityTrustResourceUrl(this.previewUrl);
      },
      error: error => this.previewError = error.status === 403
        ? 'You do not have access to this account’s donation report.' : failed
    });
  }

  ngOnInit(): void {
    if (this.isMainAdmin) {
      this.loadAccounts();
    } else if (this.donationService) {
      this.getAutomatedReportSettings();
    }
  }

  loadAccounts(): void {
    if (this.loadingAccounts || !this.isMainAdmin) return;
    this.loadingAccounts = true;
    this.accountsError = '';
    const errorMessage = 'Unable to load accounts.';
    this.users.getUserDetailsList().pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loadingAccounts = false)
    ).subscribe({
      next: response => {
        if (Number(response?.responseCode) === 204) return;
        if (Number(response?.responseCode) !== 200 || !Array.isArray(response.listPayload)) {
          this.accountsError = response?.responseMessage || errorMessage;
          return;
        }
        this.accounts = response.listPayload
          .filter((user: Account) => user.roleType === Constant.superAdmin
            && String(user.service || '').trim().toUpperCase() === 'DONATION')
          .map((user: Account) => {
          const name = [user.firstName, user.lastName].filter(Boolean).join(' ').trim();
          return {
            label: name ? name + ' (' + user.loginId + ')' : user.loginId,
            owner: String(user.loginId || '').trim()
          };
        }).filter((account: ReportOption) => account.owner && account.label);
      },
      error: () => this.accountsError = errorMessage
    });
  }

  selectAccount(account: ReportOption | null): void {
    if (this.saving || !this.isMainAdmin) return;
    this.closePreview();
    this.selectedAccount = account;
    this.lookup?.unsubscribe();
    this.groups.forEach(group => group.checked = false);
    this.feedback = this.loadError = this.recipientEmail = '';
    this.reportFormat = 'BOTH';
    for (const item of this.schedules) {
      item.selected = false;
      item.saved = undefined;
      item.format = 'BOTH';
      item.result = undefined;
      item.message = '';
    }
    if (this.owner) this.getAutomatedReportSettings();
  }

  getAutomatedReportSettings(): void {
    const owner = this.owner;
    if (this.loading || this.saving || (!this.isMainAdmin && !this.donationService)) return;
    if (!owner) {
      this.loadError = 'Organisation ID is missing. Please sign in again.';
      return;
    }
    this.loading = true;
    this.loadError = '';
    const errorMessage = 'Unable to load report settings.';
    this.lookup = this.service.getAutomatedReportSettings(owner).pipe(
      defaultIfEmpty(null),
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading = false)
    ).subscribe({
      next: response => {
        if (Number(response?.responseCode) === 204) {
          this.applySettings([]);
        } else if (Number(response?.responseCode) === 200 && Array.isArray(response?.listPayload)) {
          this.applySettings(response.listPayload);
        } else {
          this.loadError = response?.responseMessage || errorMessage;
        }
      },
      error: () => this.loadError = errorMessage
    });
  }

  private applySettings(settings: ReportSetting[]): void {
    const reports = settings.filter(row => this.reports.some(report => report.type === row.reportType));
    if (this.isMainAdmin && reports.some(row => !row.id || row.superadminId !== this.owner)) {
      this.loadError = 'Unable to verify the selected organisation. Reload its settings.';
      return;
    }
    this.recipientEmail = reports[0]?.recipientEmail || '';
    const formats = new Set(reports.map(row => row.reportFormat));
    if (formats.size === 1) this.reportFormat = reports[0].reportFormat;

    for (const item of this.schedules) {
      const row = reports.find(report => report.reportType === item.reportType && report.frequency === item.frequency);
      item.saved = row;
      item.format = row?.reportFormat || 'BOTH';
      if (!row) {
        if (item.result !== 'error') {
          item.selected = false;
          item.result = undefined;
          item.message = '';
        }
        continue;
      }
      const format = this.formats.find(option => option.value === row.reportFormat)?.label;
      item.selected = row.status === 'ACTIVE';
      item.result = item.selected ? 'saved' : 'exists';
      item.message = (item.selected ? 'Active' : 'Inactive') + ' - ' + format;
    }
    this.groups.forEach(group => group.checked = group.schedules.some(item => item.selected));
  }

  toggleReport(group: typeof this.groups[number], checked: boolean): void {
    group.checked = checked;
    this.feedback = '';
    for (const item of group.schedules) {
      item.selected = checked && item.saved?.status === 'ACTIVE';
      if (item.result === 'error') {
        item.result = undefined;
        item.message = '';
      }
    }
  }

  hasActiveSchedule(items: Schedule[]): boolean {
    return items.some(item => item.saved?.status === 'ACTIVE' || item.result === 'saved');
  }

  get needsFrequency(): boolean {
    return this.groups.some(group => group.checked && !group.schedules.some(item => item.selected));
  }

  isChanged(item: Schedule): boolean {
    if (!item.saved) return item.selected && item.result !== 'saved' && item.result !== 'exists';
    return this.isMainAdmin && (item.selected !== (item.saved.status === 'ACTIVE')
      || (item.selected && item.format !== item.saved.reportFormat));
  }

  get selectedCount(): number {
    return this.schedules.filter(item => this.isChanged(item)).length;
  }

  addAutomatedReportSettings(): void {
    const owner = this.owner;
    const pending = this.schedules.filter(item => this.isChanged(item));
    if ((!this.isMainAdmin && !this.donationService) || this.needsFrequency || !owner || this.loading || this.loadError || this.saving || !pending.length) return;

    this.saving = true;
    this.feedback = '';
    const unknown = 'Save could not be confirmed. Reload settings before retrying.';
    from(pending).pipe(
      concatMap(item => {
        const format = this.isMainAdmin ? item.format : this.reportFormat;
        const request = item.saved
          ? this.service.updateAutomatedReportSettings(owner, item.saved.id, item.reportType, item.frequency,
              item.selected ? format : item.saved.reportFormat, item.selected ? 'ACTIVE' : 'INACTIVE')
          : this.service.addAutomatedReportSettings(owner, item.reportType, item.frequency, format);

        return request.pipe(
          defaultIfEmpty(null),
          map(response => ({
            item, format, code: Number(response?.responseCode), message: response?.responseMessage,
            saved: response?.payload
          })),
          catchError(error => of({
            item, format, code: Number(error.status), message: error.error?.responseMessage, saved: undefined
          }))
        );
      }),
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.saving = false)
    ).subscribe(({ item, format, code, message, saved }) => {
      if (code === 200 && (!this.isMainAdmin || (saved?.id && saved.superadminId === owner
          && saved.reportType === item.reportType && saved.frequency === item.frequency))) {
        item.saved = saved;
        item.format = saved?.reportFormat || format;
        item.selected = saved?.status !== 'INACTIVE';
        item.result = item.selected ? 'saved' : 'exists';
        const label = this.formats.find(option => option.value === item.format)?.label;
        item.message = (item.selected ? 'Active' : 'Inactive') + ' - ' + label;
        if (saved?.recipientEmail) this.recipientEmail = saved.recipientEmail;
      } else if (code === 409 && !item.saved) {
        item.selected = false;
        item.result = 'exists';
        item.message = 'Already configured. Reload settings to view.';
      } else {
        item.result = 'error';
        item.message = code === 200 ? unknown : message || unknown;
      }
      this.feedback += item.reportType + ' ' + item.label + ' - ' + item.message + ' ';
    });
  }
}
