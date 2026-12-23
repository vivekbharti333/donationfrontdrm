import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CookieService } from 'ngx-cookie-service';
import { of, Subject } from 'rxjs';
import { AttendenceLocationComponent } from './attendence-location.component';
import { AttendenceLocationService } from './attendence-location.service';

describe('AttendenceLocationComponent', () => {
  let fixture: ComponentFixture<AttendenceLocationComponent>;
  let component: AttendenceLocationComponent;
  let api: jasmine.SpyObj<AttendenceLocationService>;
  const office = { locationName: 'Office', latitude: 0, longitude: 77.5, radiusMeter: 50, address: '' };
  const saved = { ...office, id: 1, status: 'ACTIVE' };

  beforeEach(async () => {
    api = jasmine.createSpyObj('locations', ['getAttendanceLocationsBySuperadminId', 'addAttendanceLocation',
      'updateAttendenceLocation', 'updateAttendanceLocationStatus']);
    api.getAttendanceLocationsBySuperadminId.and.returnValue(of({ responseCode: 204 }));
    await TestBed.configureTestingModule({
      imports: [AttendenceLocationComponent],
      providers: [
        { provide: AttendenceLocationService, useValue: api },
        { provide: CookieService, useValue: { get: () => 'SUPERADMIN' } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(AttendenceLocationComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('confirms deactivation, prevents duplicate submissions and refreshes the status', () => {
    component.locations = [saved];
    fixture.detectChanges();
    const result = new Subject<{ responseCode: number }>();
    api.updateAttendanceLocationStatus.and.returnValue(result);
    spyOn(window, 'confirm').and.returnValues(false, true);
    const button = fixture.nativeElement.querySelector('.status-toggle');
    button.click();
    expect(api.updateAttendanceLocationStatus).not.toHaveBeenCalled();
    button.click();
    component.changeStatus(saved);
    expect(api.updateAttendanceLocationStatus).toHaveBeenCalledOnceWith(1, 'INACTIVE');
    fixture.detectChanges();
    expect(button.disabled).toBeTrue();
    api.getAttendanceLocationsBySuperadminId.and.returnValue(of({
      responseCode: 200, listPayload: [{ ...saved, status: 'INACTIVE' }]
    }));
    result.next({ responseCode: 200 });
    result.complete();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.status-toggle').textContent.trim()).toBe('Activate');
    expect(component.saving).toBeFalse();
  });

  it('keeps the inactive status when activation is rejected', () => {
    const location = { ...saved, status: 'INACTIVE' };
    component.locations = [location];
    spyOn(window, 'confirm').and.returnValue(true);
    api.updateAttendanceLocationStatus.and.returnValue(of({ responseCode: 404, responseMessage: 'Location not found' }));
    component.changeStatus(location);
    expect(api.updateAttendanceLocationStatus).toHaveBeenCalledOnceWith(1, 'ACTIVE');
    expect(component.statusError).toBe('Location not found');
    expect(component.locations[0].status).toBe('INACTIVE');
    expect(component.saving).toBeFalse();
  });

  it('opens the form, prevents duplicate saves and reloads the list', () => {
    const result = new Subject<{ responseCode: number }>();
    api.addAttendanceLocation.and.returnValue(result);
    fixture.nativeElement.querySelector('header button').click();
    expect(component.editor.nativeElement.open).toBeTrue();
    expect(component.form.controls.radiusMeter.value).toBe(50);
    component.form.setValue(office);
    component.save();
    component.save();
    expect(api.addAttendanceLocation).toHaveBeenCalledOnceWith(office);
    api.getAttendanceLocationsBySuperadminId.and.returnValue(of({ responseCode: 200, listPayload: [saved] }));
    result.next({ responseCode: 200 });
    result.complete();
    fixture.detectChanges();
    expect(component.editor.nativeElement.open).toBeFalse();
    expect(fixture.nativeElement.querySelector('tbody').textContent).toContain('Office');
  });

  it('opens a populated edit form and updates the existing location', () => {
    component.locations = [saved];
    fixture.detectChanges();
    fixture.nativeElement.querySelector('.edit-location').click();
    expect(component.form.getRawValue()).toEqual(office);
    component.form.patchValue({ radiusMeter: 80 });
    api.updateAttendenceLocation.and.returnValue(of({ responseCode: 200 }));
    component.save();
    expect(api.updateAttendenceLocation).toHaveBeenCalledOnceWith(1, { ...office, radiusMeter: 80 });
    expect(api.addAttendanceLocation).not.toHaveBeenCalled();
    component.openForm();
    expect(component.editingId).toBeNull();
    expect(component.form.controls.radiusMeter.value).toBe(50);
    component.closeForm();
  });

  it('rejects blank names, invalid coordinates and fractional radii', () => {
    component.openForm();
    for (const change of [{ locationName: '  ' }, { latitude: 91 }, { longitude: -181 }, { radiusMeter: 1.2 }]) {
      component.form.setValue({ ...office, ...change });
      component.save();
    }
    expect(api.addAttendanceLocation).not.toHaveBeenCalled();
    component.closeForm();
  });

  it('keeps form values after a failed save', () => {
    component.openForm();
    component.form.setValue(office);
    api.addAttendanceLocation.and.returnValue(of({ responseCode: 400, responseMessage: 'Check location' }));
    component.save();
    expect(component.saveError).toBe('Check location');
    expect(component.form.getRawValue()).toEqual(office);
    expect(component.editor.nativeElement.open).toBeTrue();
    component.closeForm();
  });
});
