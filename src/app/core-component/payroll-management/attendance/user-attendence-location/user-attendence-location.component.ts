import { Component, DestroyRef, ElementRef, OnInit, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CookieService } from 'ngx-cookie-service';
import { finalize, forkJoin, of, Subscription, timeout } from 'rxjs';
import { Constant } from 'src/app/core/constant/constants';
import { UserManagementService } from '../../../user-management/user-management.service';
import { AttendanceLocation, AttendenceLocationService } from '../attendence-location/attendence-location.service';
import { LocationAssignment, UserAttendenceLocationService } from './user-attendence-location.service';

interface User {
  loginId: string;
  firstName?: string;
  lastName?: string;
  superadminId?: string;
  status?: string;
}

interface UserRow {
  loginId: string;
  name: string;
  locations: LocationAssignment[];
}

@Component({
  selector: 'app-user-attendence-location',
  standalone: true,
  templateUrl: './user-attendence-location.component.html',
  styleUrl: './user-attendence-location.component.scss',
})
export class UserAttendenceLocationComponent implements OnInit {
  @ViewChild('editor') editor!: ElementRef<HTMLDialogElement>;
  readonly canManage: boolean;
  readonly assignments = new Map<string, UserRow>();
  readonly users = new Map<string, string>();
  locations: AttendanceLocation[] = [];
  selected = new Set<number>();
  existing = new Set<number>();
  unavailable: LocationAssignment[] = [];
  loginId = '';
  editing = false;
  loading = false;
  loadingOptions = false;
  saving = false;
  confirmClear = false;
  listError = '';
  optionsError = '';
  saveError = '';
  confirmation = '';
  filter = '';
  private optionsRequest?: Subscription;

  constructor(
    private api: UserAttendenceLocationService,
    private locationApi: AttendenceLocationService,
    private userApi: UserManagementService,
    private cookies: CookieService,
    private destroyRef: DestroyRef,
  ) {
    this.canManage = cookies.get('roleType') === Constant.superAdmin;
  }

  ngOnInit(): void {
    if (this.canManage) this.loadAssignments();
  }

  private name(user: User): string {
    return [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || user.loginId;
  }

  get visibleRows(): UserRow[] {
    const term = this.filter.trim().toLowerCase();
    const rows = [...this.assignments.values()];
    return term ? rows.filter(row => [row.loginId, row.name, ...row.locations.map(l => l.locationName)]
      .some(value => value.toLowerCase().includes(term))) : rows;
  }

  loadAssignments(): void {
    if (!this.canManage || this.loading) return;
    this.loading = true;
    this.listError = '';
    this.assignments.clear();
    this.api.getAssignedLocationsBySuperadminId().pipe(
      timeout(20000), takeUntilDestroyed(this.destroyRef), finalize(() => this.loading = false),
    ).subscribe({
      next: response => {
        if (response?.responseCode === 204) return;
        if (response?.responseCode !== 200 || !Array.isArray(response.listPayload)) {
          this.listError = response?.responseMessage || 'Could not load assignments.';
          return;
        }
        for (const item of response.listPayload) {
          const row = this.assignments.get(item.loginId);
          if (row) row.locations.push(item);
          else this.assignments.set(item.loginId, {
            loginId: item.loginId, name: this.name(item), locations: [item],
          });
        }
      },
      error: error => {
        this.listError = error.status === 0 || error.status === 404
          ? 'The attendance assignment service is unavailable. Check the server connection and try again.'
          : 'Could not load assigned locations. Please try again.';
      },
    });
  }

  openForm(row?: UserRow): void {
    if (!this.canManage || this.loading || (row && this.listError) || this.saving) return;
    this.editing = !!row;
    this.loginId = row?.loginId ?? '';
    this.confirmation = this.saveError = '';
    this.confirmClear = false;
    this.editor.nativeElement.showModal();
    this.loadOptions();
  }

  loadOptions(): void {
    if (!this.canManage || this.loadingOptions) return;
    this.loadingOptions = true;
    this.optionsError = '';
    this.users.clear();
    this.locations = [];
    this.optionsRequest = forkJoin({
      branches: this.locationApi.getAttendanceLocationsBySuperadminId(),
      people: this.editing ? of({ responseCode: 204 }) : this.userApi.getUserBySuperadminId(),
    }).pipe(
      timeout(20000), takeUntilDestroyed(this.destroyRef), finalize(() => this.loadingOptions = false),
    ).subscribe({
      next: ({ branches, people }) => {
        if ((branches?.responseCode !== 204 && (branches?.responseCode !== 200 || !Array.isArray(branches.listPayload))) ||
            (Number(people?.responseCode) !== 204 && (Number(people?.responseCode) !== 200 || !Array.isArray(people.listPayload)))) {
          this.optionsError = 'Could not load users or locations.';
          return;
        }
        this.locations = (branches.listPayload ?? []).filter(location => location.status === 'ACTIVE');
        if (!this.editing) {
          const owner = this.cookies.get('superadminId');
          const self = this.cookies.get('loginId');
          if (self) this.users.set(self, this.name({ loginId: self, firstName: this.cookies.get('firstName'),
            lastName: this.cookies.get('lastName') }));
          for (const user of (people.listPayload ?? []) as User[]) {
            if (!user?.loginId || (user.superadminId && user.superadminId !== owner) ||
                (user.status && user.status !== 'ACTIVE')) continue;
            this.users.set(user.loginId, this.name(user));
          }
        }
        this.selectUser(this.loginId);
      },
      error: () => this.optionsError = 'Could not load users or locations. Please try again.',
    });
  }

  selectUser(loginId: string): void {
    this.loginId = loginId;
    const assigned = this.assignments.get(loginId)?.locations ?? [];
    this.existing = new Set(assigned.map(item => item.locationId));
    this.selected = new Set(this.locations.filter(l => this.existing.has(l.id)).map(l => l.id));
    this.unavailable = assigned.filter(item => !this.selected.has(item.locationId));
    this.confirmClear = false;
    this.saveError = '';
  }

  toggle(id: number, checked: boolean): void {
    if (checked) this.selected.add(id);
    else this.selected.delete(id);
    this.confirmClear = false;
    this.saveError = '';
  }

  get hasChanges(): boolean {
    if (!this.loginId || this.saving || this.loadingOptions || this.optionsError) return false;
    return (this.editing && this.selected.size !== this.existing.size) ||
      [...this.selected].some(id => !this.existing.has(id));
  }

  closeForm(): void {
    this.optionsRequest?.unsubscribe();
    this.editor.nativeElement.close();
  }

  save(): void {
    if (!this.canManage || !this.hasChanges) return;
    if (this.editing && !this.selected.size && !this.confirmClear) {
      this.confirmClear = true;
      return;
    }
    const ids = [...this.selected];
    const login = this.loginId;
    const request = this.editing
      ? this.api.updateUserAttendanceLocations(login, ids)
      : this.api.assignUserAttendanceLocations(login, ids.filter(id => !this.existing.has(id)));
    this.saving = true;
    this.saveError = '';
    request.pipe(
      timeout(20000), takeUntilDestroyed(this.destroyRef), finalize(() => this.saving = false),
    ).subscribe({
      next: response => {
        if (response?.responseCode !== 200) {
          this.saveError = response?.responseMessage || 'Could not save assignments.';
          return;
        }
        this.closeForm();
        this.confirmation = ids.length ? 'Locations saved for ' + login + '.' : 'All locations removed for ' + login + '.';
        this.filter = '';
        this.loadAssignments();
      },
      error: () => this.saveError = 'Could not confirm the save. Check the list before trying again.',
    });
  }
}
