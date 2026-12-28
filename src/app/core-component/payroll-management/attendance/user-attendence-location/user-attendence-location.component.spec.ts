import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CookieService } from 'ngx-cookie-service';
import { of, throwError } from 'rxjs';
import { UserManagementService } from '../../../user-management/user-management.service';
import { AttendenceLocationService } from '../attendence-location/attendence-location.service';
import { UserAttendenceLocationComponent } from './user-attendence-location.component';
import { UserAttendenceLocationService } from './user-attendence-location.service';

describe('UserAttendenceLocationComponent', () => {
  let fixture: ComponentFixture<UserAttendenceLocationComponent>;
  let component: UserAttendenceLocationComponent;
  const person = { loginId: 'staff1', firstName: 'Asha', lastName: 'Rao', superadminId: 'org1' };
  const api = {
    getAssignedLocationsBySuperadminId: jasmine.createSpy(),
    assignUserAttendanceLocations: jasmine.createSpy(),
    updateUserAttendanceLocations: jasmine.createSpy(),
  };

  beforeEach(async () => {
    api.getAssignedLocationsBySuperadminId.and.returnValue(of({
      responseCode: 200, listPayload: [1, 2].map(id => ({
        ...person, id, locationId: id, locationName: 'Office ' + id, locationStatus: 'ACTIVE', radiusMeter: 50,
      })),
    }));
    api.assignUserAttendanceLocations.calls.reset();
    api.updateUserAttendanceLocations.calls.reset();
    api.assignUserAttendanceLocations.and.returnValue(of({ responseCode: 200 }));
    api.updateUserAttendanceLocations.and.returnValue(of({ responseCode: 200 }));
    await TestBed.configureTestingModule({
      imports: [UserAttendenceLocationComponent],
      providers: [
        { provide: UserAttendenceLocationService, useValue: api },
        { provide: CookieService, useValue: { get: (key: string) => key === 'roleType' ? 'SUPERADMIN' : 'org1' } },
        { provide: UserManagementService, useValue: { getUserBySuperadminId: () => of({ responseCode: 200, listPayload: [person] }) } },
        { provide: AttendenceLocationService, useValue: { getAttendanceLocationsBySuperadminId: () => of({
          responseCode: 200, listPayload: [1, 2, 3].map(id => ({ id, status: 'ACTIVE', locationName: 'Office ' + id })),
        }) } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(UserAttendenceLocationComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('allows adding locations after a failed list request without editing stale assignments', () => {
    const stale = component.assignments.get('staff1');
    api.getAssignedLocationsBySuperadminId.and.returnValue(throwError(() => ({ status: 0 })));
    component.loadAssignments();
    fixture.detectChanges();
    expect(component.listError).toBeTruthy();
    expect(component.assignments.size).toBe(0);
    component.openForm(stale);
    expect(component.editor.nativeElement.open).toBeFalse();
    fixture.nativeElement.querySelector('button.btn-primary').click();
    expect(component.editor.nativeElement.open).toBeTrue();
    expect(component.users.get('staff1')).toBe('Asha Rao');
    expect(component.locations.length).toBe(3);
    component.selectUser('staff1');
    component.toggle(3, true);
    component.save();
    expect(api.assignUserAttendanceLocations).toHaveBeenCalledOnceWith('staff1', [3]);
    expect(api.updateUserAttendanceLocations).not.toHaveBeenCalled();
  });

  it('groups the list and adds only newly checked IDs', () => {
    expect(fixture.nativeElement.querySelectorAll('tbody tr').length).toBe(1);
    component.openForm();
    component.selectUser('staff1');
    expect(component.hasChanges).toBeFalse();
    component.toggle(3, true);
    component.save();
    expect(api.assignUserAttendanceLocations).toHaveBeenCalledOnceWith('staff1', [3]);
  });

  it('preselects the full set for editing and replaces it', () => {
    component.openForm(component.assignments.get('staff1'));
    expect([...component.selected]).toEqual([1, 2]);
    component.toggle(1, false);
    component.toggle(3, true);
    component.save();
    expect(api.updateUserAttendanceLocations).toHaveBeenCalledOnceWith('staff1', [2, 3]);
  });

  it('requires confirmation before clearing all assignments', () => {
    component.openForm(component.assignments.get('staff1'));
    component.toggle(1, false);
    component.toggle(2, false);
    component.save();
    expect(api.updateUserAttendanceLocations).not.toHaveBeenCalled();
    component.save();
    expect(api.updateUserAttendanceLocations).toHaveBeenCalledOnceWith('staff1', []);
  });
});
