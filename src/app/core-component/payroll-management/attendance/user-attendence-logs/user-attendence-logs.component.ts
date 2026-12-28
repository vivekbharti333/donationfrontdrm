import { DatePipe } from '@angular/common';
import { Component, DestroyRef, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription, timeout } from 'rxjs';
import { CookieService } from 'ngx-cookie-service';
import { Constant } from 'src/app/core/constant/constants';
import { UserManagementService } from '../../../user-management/user-management.service';
import { AttendanceLog, PunchType, UserAttendenceLogsService } from './user-attendence-logs.service';

@Component({
  selector: 'app-user-attendence-logs',
  standalone: true,
  imports: [DatePipe],
  templateUrl: './user-attendence-logs.component.html',
  styleUrl: './user-attendence-logs.component.scss',
})
export class UserAttendenceLogsComponent implements OnInit {
  readonly canSelectUser: boolean;
  readonly users = new Map<string, string>();
  loginId: string;
  userListState: 'loading' | 'ready' | 'error' = 'ready';
  private logRequest?: Subscription;
  logs: AttendanceLog[] = [];
  selected?: { log: AttendanceLog; type: PunchType };
  photoUrl = '';
  photoError = '';
  private photoRequest?: Subscription;
  readonly pageSize = 10;
  page = 0;
  state: 'loading' | 'ready' | 'error' = 'loading';

  constructor(
    private readonly logsService: UserAttendenceLogsService,
    private readonly destroyRef: DestroyRef,
    private readonly userManagement: UserManagementService,
    private readonly cookies: CookieService,
  ) {
    this.loginId = cookies.get('loginId').trim();
    this.canSelectUser = cookies.get('roleType') === Constant.superAdmin;
    this.users.set(this.loginId, this.userLabel(this.loginId, cookies.get('firstName'), cookies.get('lastName')));
  }

  ngOnInit(): void {
    if (this.canSelectUser) this.loadUsers();
    this.loadLogs();
  }

  private userLabel(loginId: string, firstName?: string, lastName?: string): string {
    const name = [firstName, lastName].filter(Boolean).join(' ').trim();
    return name ? name + ' (' + loginId + ')' : loginId;
  }

  loadUsers(): void {
    this.userListState = 'loading';
    const organization = this.cookies.get('superadminId');
    this.userManagement.getUserBySuperadminId().pipe(
      timeout(15000),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: response => {
        const code = Number(response?.responseCode);
        if (code === 200 && Array.isArray(response.listPayload)) {
          for (const user of response.listPayload) {
            if (!user?.loginId || (user.superadminId && user.superadminId !== organization)) continue;
            this.users.set(user.loginId, this.userLabel(user.loginId, user.firstName, user.lastName));
          }
        } else if (code !== 204) {
          this.userListState = 'error';
          return;
        }
        this.userListState = 'ready';
      },
      error: () => { this.userListState = 'error'; },
    });
  }

  selectUser(loginId: string): void {
    if (!this.canSelectUser || !this.users.has(loginId) || loginId === this.loginId) return;
    this.loginId = loginId;
    this.loadLogs();
  }

  loadLogs(): void {
    this.logRequest?.unsubscribe();
    this.clearPhoto();
    this.state = 'loading';
    this.page = 0;
    this.logs = [];
    this.logRequest = this.logsService.getAttendanceLog(this.loginId).pipe(
      timeout(20000),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: response => {
        if (response?.responseCode === 200 && Array.isArray(response.listPayload)) {
          this.logs = response.listPayload;
        } else if (response?.responseCode !== 204) {
          this.state = 'error';
          return;
        }
        this.state = 'ready';
      },
      error: () => { this.state = 'error'; },
    });
  }

  showPhoto(dialog: HTMLDialogElement, log: AttendanceLog, type: PunchType): void {
    this.clearPhoto();
    this.selected = { log, type };
    dialog.showModal();
    this.photoRequest = this.logsService.getAttendancePhoto(log.id, type, this.loginId).pipe(
      timeout(20000),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: response => {
        const data = response?.payload?.replace(/^data:image\/(jpeg|png);base64,/i, '').trim();
        if (response?.responseCode !== 200 && response?.responseCode !== 204) {
          this.photoError = 'Couldn’t load this photo. Please try again.';
          return;
        }
        if (response?.responseCode !== 200 || !data) {
          this.photoError = 'No photo is available for this punch.';
          return;
        }
        const mime = data.startsWith('iVBOR') ? 'image/png' : 'image/jpeg';
        this.photoUrl = 'data:' + mime + ';base64,' + data;
      },
      error: () => { this.photoError = 'Couldn’t load this photo. Please try again.'; },
    });
  }

  clearPhoto(): void {
    this.photoRequest?.unsubscribe();
    this.selected = undefined;
    this.photoUrl = '';
    this.photoError = '';
  }

  get pageRows(): AttendanceLog[] {
    const start = this.page * this.pageSize;
    return this.logs.slice(start, start + this.pageSize);
  }

  workingHours(log: AttendanceLog): string {
    const seconds = (time: string | null) => {
      const parts = time?.match(/^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d)(?:\.\d+)?)?$/);
      return parts ? Number(parts[1]) * 3600 + Number(parts[2]) * 60 + Number(parts[3] ?? 0) : NaN;
    };
    const elapsed = seconds(log.punchOutTime) - seconds(log.punchInTime);
    if (!Number.isFinite(elapsed) || elapsed < 0) return '—';
    const minutes = Math.floor(elapsed / 60);
    return Math.floor(minutes / 60) + 'h ' + String(minutes % 60).padStart(2, '0') + 'm';
  }

  // The API supplies local clock times, sometimes with fractional seconds.
  formatTime(value: string | null): string {
    if (!value) return '—';
    const [hours, minutes, seconds] = value.split('.')[0].split(':');
    const hour = Number(hours);
    return (hour % 12 || 12) + ':' + minutes + (seconds ? ':' + seconds : '') + (hour < 12 ? ' AM' : ' PM');
  }
}
