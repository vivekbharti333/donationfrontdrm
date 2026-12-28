import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { CookieService } from 'ngx-cookie-service';
import { UserManagementService } from '../../../user-management/user-management.service';
import { UserAttendenceLogsComponent } from './user-attendence-logs.component';
import { UserAttendenceLogsService } from './user-attendence-logs.service';

describe('UserAttendenceLogsComponent', () => {
  let fixture: ComponentFixture<UserAttendenceLogsComponent>;
  let api: jasmine.Spy;
  let view: HTMLElement;

  beforeEach(async () => {
    api = jasmine.createSpy('getAttendanceLog');
    await TestBed.configureTestingModule({
      imports: [UserAttendenceLogsComponent],
      providers: [
        { provide: UserAttendenceLogsService, useValue: { getAttendanceLog: api } },
        { provide: CookieService, useValue: { get: (key: string) =>
          new Map([['roleType', 'SUPERADMIN'], ['loginId', 'staff1'], ['superadminId', 'org1']]).get(key) || '' } },
        { provide: UserManagementService, useValue: { getUserBySuperadminId: () => of({
          responseCode: 200, listPayload: [
            { loginId: 'staff2', firstName: 'Asha', lastName: 'Rao', superadminId: 'org1' },
            { loginId: 'staff3', superadminId: 'org2' },
          ],
        }) } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(UserAttendenceLogsComponent);
    view = fixture.nativeElement;
  });

  it('defaults to self and refreshes the selected user within the organization', () => {
    api.and.returnValue(of({ responseCode: 204 }));
    fixture.detectChanges();
    const select = view.querySelector('select')!;
    expect(select.value).toBe('staff1');
    expect(select.options.length).toBe(2);
    expect(select.options[1].text).toBe('Asha Rao (staff2)');
    select.value = 'staff2';
    select.dispatchEvent(new Event('change'));
    expect(api).toHaveBeenCalledWith('staff2');
    fixture.componentInstance.loadLogs();
    expect(api.calls.mostRecent().args).toEqual(['staff2']);
  });

  it('shows punch times, missing punch-outs and paged records', () => {
    const listPayload = Array.from({ length: 11 }, (_, id) => ({
      id, attendanceDate: '2026-12-12', punchInTime: '09:30:00.123', punchOutTime: id ? '18:00:00' : null,
    }));
    api.and.returnValue(of({ responseCode: 200, listPayload }));
    fixture.detectChanges();
    expect(view.querySelectorAll('tbody tr').length).toBe(10);
    expect(view.textContent).toContain('12 Dec 2026');
    expect(view.textContent).toContain('9:30:00 AM');
    expect(view.textContent).toContain('6:00:00 PM');
    expect(view.textContent).toContain('No punch-out');
    view.querySelector<HTMLButtonElement>('nav button:last-child')!.click();
    fixture.detectChanges();
    expect(view.querySelectorAll('tbody tr').length).toBe(1);
    expect(view.textContent).toContain('Complete');
  });

  it('shows the empty state after retrying a failed request', () => {
    api.and.returnValues(throwError(() => new Error('offline')), of({ responseCode: 204 }));
    fixture.detectChanges();
    view.querySelector<HTMLButtonElement>('[role="alert"] button')!.click();
    fixture.detectChanges();
    expect(view.textContent).toContain('No attendance records yet');
  });
});
