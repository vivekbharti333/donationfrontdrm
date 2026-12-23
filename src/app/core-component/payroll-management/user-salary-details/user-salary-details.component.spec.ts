import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { CookieService } from 'ngx-cookie-service';
import { of } from 'rxjs';
import { UserManagementService } from '../../user-management/user-management.service';
import { UserSalaryDetailsComponent } from './user-salary-details.component';

describe('UserSalaryDetailsComponent', () => {
  let component: UserSalaryDetailsComponent;
  let http: HttpTestingController;
  const user = { id: 7, firstName: 'Asha', roleType: 'ADMIN', status: 'ACTIVE', superadminId: '42' };
  const salary = { monthlySalary: 25000, overtimeRate: 100, effectiveFrom: '2026-01-01', effectiveTo: null };
  const lookup = () => http.expectOne(req => req.url.endsWith('getUserSalaryHistory'));

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [UserSalaryDetailsComponent, HttpClientTestingModule, NoopAnimationsModule],
      providers: [
        { provide: CookieService, useValue: { get: (key: string) => key === 'roleType' ? 'SUPERADMIN' : '42' } },
        { provide: UserManagementService, useValue: {
          getUserListToGetDataForCall: () => of({ responseCode: 200, listPayload: [
            user, { ...user, id: 8 }, { ...user, id: 9, superadminId: '99' }, { ...user, status: 'INACTIVE' }
          ] })
        } }
      ]
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(UserSalaryDetailsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    const requests = http.match(req => req.url.endsWith("getUserSalaryDetails"));
    expect(requests.map(req => req.request.body.payload.userId)).toEqual([7, 8]);
    requests[0].flush({ responseCode: 200, payload: salary });
    requests[1].flush({ responseCode: 204 });
    expect(component.rates[7]).toEqual(salary);
    expect(component.rates[8]).toBeNull();
    fixture.detectChanges();
    expect(component.visible).toBeFalse();
    const add = fixture.nativeElement.querySelector(".page-btn button");
    expect(add.textContent.trim()).toBe("Add New");
    add.click();
    fixture.detectChanges();
    expect(component.visible).toBeTrue();
    expect(component.employee).toBeNull();
    component.selectEmployee(component.employees[0]);
  });

  afterEach(() => http.verify());

  it('cancels stale lookups and shows only active employees in this organisation', () => {
    expect(component.employees.length).toBe(2);
    const first = lookup();
    component.selectEmployee(component.employees[1]);
    expect(first.cancelled).toBeTrue();
    const next = lookup();
    expect(next.request.body.payload).toEqual({ userId: 8, superadminId: '42' });
    next.flush({ responseCode: 200, listPayload: [{ ...salary, status: 'ACTIVE' }] });
    expect(component.form.value.monthlySalary).toBe(25000);
  });

  it('saves a first salary once and refreshes the active period', () => {
    lookup().flush({ responseCode: 204 });
    component.form.patchValue({ ...salary, effectiveTo: '' });
    component.addUserSalaryDetails();
    component.addUserSalaryDetails();
    const save = http.expectOne(req => req.url.endsWith('addUserSalaryDetails'));
    expect(save.request.method).toBe('POST');
    expect(save.request.body.payload).toEqual({ ...salary, userId: 7, superadminId: '42', salaryType: 'MONTHLY' });
    save.flush({ responseCode: 200 });
    expect(component.visible).toBeFalse();
    http.expectOne(req => req.body.payload.userId === 8).flush({ responseCode: 204 });
    http.expectOne(req => req.url.endsWith('getUserSalaryDetails')).flush({ responseCode: 200, payload: salary });
    expect(component.rates[7]).toEqual(salary);
  });

  it('updates the selected salary without creating a new period', () => {
    const row = { ...salary, id: 14, status: 'ACTIVE' };
    lookup().flush({ responseCode: 200, listPayload: [row] });
    component.edit(row);
    component.form.patchValue({ monthlySalary: 26000 });
    component.addUserSalaryDetails();
    const save = http.expectOne(req => req.url.endsWith('updateUserSalaryDetails'));
    expect(save.request.body.payload.id).toBe(14);
    expect(save.request.body.payload.monthlySalary).toBe(26000);
    save.flush({ responseCode: 409, responseMessage: 'Locked' });
    expect(component.saveError).toBe('Locked');
  });

  it('blocks an overlapping period or invalid amount', () => {
    lookup().flush({ responseCode: 200, listPayload: [{ ...salary, status: 'ACTIVE' }] });
    component.form.patchValue({ effectiveFrom: salary.effectiveFrom });
    component.addUserSalaryDetails();
    expect(component.periodError).toBeTruthy();
    component.form.patchValue({ effectiveFrom: '2026-02-01', monthlySalary: -1 });
    component.addUserSalaryDetails();
    expect(component.form.invalid).toBeTrue();
  });
});


