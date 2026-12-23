import { Component, DestroyRef, ElementRef, OnInit, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize, timeout } from 'rxjs';
import { CookieService } from 'ngx-cookie-service';
import { Constant } from 'src/app/core/constant/constants';
import { AttendanceLocation, AttendenceLocationService } from './attendence-location.service';

@Component({
  selector: 'app-attendence-location',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './attendence-location.component.html',
  styleUrl: './attendence-location.component.scss',
})
export class AttendenceLocationComponent implements OnInit {
  @ViewChild('editor') editor!: ElementRef<HTMLDialogElement>;
  readonly canManage: boolean;
  locations: AttendanceLocation[] = [];
  loading = false;
  saving = false;
  changingId: number | null = null;
  statusError = '';
  editingId: number | null = null;
  locating = false;
  listError = '';
  saveError = '';
  gpsError = '';
  confirmation = '';
  private gpsRequest = 0;

  readonly form = new FormGroup({
    locationName: new FormControl('', { nonNullable: true, validators: [
      Validators.required, Validators.pattern(/\S/), Validators.maxLength(255),
    ] }),
    address: new FormControl('', { nonNullable: true, validators: Validators.maxLength(500) }),
    latitude: new FormControl<number | null>(null, [Validators.required, Validators.min(-90), Validators.max(90)]),
    longitude: new FormControl<number | null>(null, [Validators.required, Validators.min(-180), Validators.max(180)]),
    radiusMeter: new FormControl(50, { nonNullable: true, validators: [
      Validators.required, Validators.min(1), Validators.max(2147483647), Validators.pattern(/^\d+$/),
    ] }),
  });

  constructor(
    private api: AttendenceLocationService,
    private destroyRef: DestroyRef,
    cookies: CookieService,
  ) {
    this.canManage = cookies.get('roleType') === Constant.superAdmin;
  }

  ngOnInit(): void {
    if (this.canManage) this.loadLocations();
  }

  loadLocations(): void {
    if (!this.canManage || this.loading) return;
    this.loading = true;
    this.listError = '';
    this.api.getAttendanceLocationsBySuperadminId().pipe(
      timeout(20000), takeUntilDestroyed(this.destroyRef), finalize(() => this.loading = false),
    ).subscribe({
      next: result => {
        if (result?.responseCode === 204) this.locations = [];
        else if (result?.responseCode === 200 && Array.isArray(result.listPayload)) this.locations = result.listPayload;
        else this.listError = result?.responseMessage || 'Could not load attendance locations.';
      },
      error: () => this.listError = 'Could not load attendance locations. Check your connection and try again.',
    });
  }

  changeStatus(location: AttendanceLocation): void {
    if (!this.canManage || this.loading || this.saving || !(location.id > 0)) return;
    if (location.status !== 'ACTIVE' && location.status !== 'INACTIVE') return;
    const status = location.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    const action = status === 'ACTIVE' ? 'Activate' : 'Deactivate';
    if (!confirm(action + ' attendance location “' + location.locationName + '”?')) return;

    this.confirmation = this.statusError = '';
    this.changingId = location.id;
    this.saving = true;
    this.api.updateAttendanceLocationStatus(location.id, status).pipe(
      timeout(20000), takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        this.saving = false;
        this.changingId = null;
      }),
    ).subscribe({
      next: result => {
        if (result?.responseCode !== 200) {
          this.statusError = result?.responseMessage || 'Could not change location status.';
          return;
        }
        this.confirmation = location.locationName + (status === 'ACTIVE' ? ' was activated.' : ' was deactivated.');
        this.loadLocations();
      },
      error: () => this.listError = 'Status change could not be confirmed. Reload the list to verify.',
    });
  }

  openForm(location?: AttendanceLocation): void {
    if (!this.canManage || this.saving || this.loading) return;
    this.editingId = location ? location.id : null;
    this.form.reset();
    if (location) {
      const { locationName, latitude, longitude, radiusMeter, address } = location;
      this.form.setValue({ locationName, latitude, longitude, radiusMeter, address: address ?? '' });
    }
    this.confirmation = this.statusError = this.saveError = this.gpsError = '';
    this.editor.nativeElement.showModal();
  }

  closeForm(): void {
    this.gpsRequest++;
    this.locating = false;
    this.editor.nativeElement.close();
  }

  useCurrentLocation(): void {
    if (this.locating || this.saving) return;
    if (!navigator.geolocation) {
      this.gpsError = 'Location is unavailable on this device. Enter the coordinates manually.';
      return;
    }
    this.gpsError = '';
    this.locating = true;
    const request = ++this.gpsRequest;
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (request !== this.gpsRequest) return;
      this.locating = false;
      this.form.patchValue({
        latitude: Number(coords.latitude.toFixed(7)),
        longitude: Number(coords.longitude.toFixed(7)),
      });
    }, () => {
      if (request !== this.gpsRequest) return;
      this.locating = false;
      this.gpsError = 'Could not get your location. Allow location access or enter coordinates manually.';
    }, { enableHighAccuracy: true, timeout: 12000 });
  }

  save(): void {
    if (!this.canManage || this.saving || this.locating) return;
    this.form.markAllAsTouched();
    const { locationName, address, latitude, longitude, radiusMeter } = this.form.getRawValue();
    if (this.form.invalid || latitude === null || longitude === null) return;
    this.saving = true;
    this.saveError = '';
    const fields = { locationName: locationName.trim(), address: address.trim(), latitude, longitude, radiusMeter };
    const id = this.editingId;
    const request = id === null
      ? this.api.addAttendanceLocation(fields)
      : this.api.updateAttendenceLocation(id, fields);
    request.pipe(
      timeout(20000), takeUntilDestroyed(this.destroyRef), finalize(() => this.saving = false),
    ).subscribe({
      next: result => {
        if (result?.responseCode !== 200) {
          this.saveError = result?.responseMessage || 'Could not save this location.';
          return;
        }
        this.closeForm();
        this.confirmation = fields.locationName + (id === null ? ' was added.' : ' was updated.');
        this.loadLocations();
      },
      error: () => this.saveError = 'Could not confirm the save. Check the list before trying again.',
    });
  }
}
