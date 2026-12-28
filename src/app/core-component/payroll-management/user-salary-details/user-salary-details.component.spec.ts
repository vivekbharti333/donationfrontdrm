import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { CookieService } from 'ngx-cookie-service';
import { of } from 'rxjs';
import { UserManagementService } from '../../user-management/user-management.service';
import { UserSalaryDetailsComponent } from './user-salary-details.component';

describe('UserSalaryDetailsComponent', () => {
  let component: UserSalaryDetailsComponent;
  let fixture: ComponentFixture<UserSalaryDetailsComponent>;
  let http: HttpTestingController;
  const user = { id: 7, firstName: 'Asha', roleType: 'ADMIN', status: 'ACTIVE', superadminId: '42' };
  const salary = { monthlySalary: 25000, overtimeRate: 100, effectiveFrom: '2026-01-01', effectiveTo: null };
  const batch = () => http.expectOne(req => req.url.endsWith('getUserSalaryList'));
  const lookup = () => http.expectOne(req => req.url.endsWith('getUserSalaryHistory'));

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [UserSalaryDetailsComponent, HttpClientTestingModule, NoopAnimationsModule],
      providers: [
        { provide: CookieService, useValue: { get: (key: string) => key === 'roleType' ? 'SUPERADMIN' : '42' } },
        { provide: UserManagementService, useValue: {
          getUserBySuperadminId: () => of({ responseCode: 200, listPayload: [
            { ...user, service: 'SCHOOL', userPicture: 'Asha photo.jpg' },
            { ...user, id: 8 }, { ...user, id: 9, superadminId: '99' }, { ...user, status: 'INACTIVE' }
          ] })
        } }
      ]
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(UserSalaryDetailsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    const request = batch();
    expect(request.request.body.payload).toEqual({ superadminId: '42', userIds: [7, 8] });
    request.flush({ responseCode: 200, listPayload: [{ ...salary, userId: 7 }] });
    expect(component.rates[7]).toEqual({ ...salary, userId: 7, scheduled: false });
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

  it('shows the employee photo and falls back to an initial when unavailable', () => {
    lookup().flush({ responseCode: 204 });
    fixture.detectChanges();
    const avatar = document.querySelector<HTMLElement>('.salary-dialog .person .avatar')!;
    const image = avatar.querySelector('img')!;
    expect(image.src).toContain('/userImage/SCHOOL/42/Asha%20photo.jpg');
    image.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(avatar.querySelector('img')).toBeNull();
    expect(avatar.textContent?.trim()).toBe('A');
    component.selectEmployee(component.employees[1]);
    lookup().flush({ responseCode: 204 });
    fixture.detectChanges();
    expect(avatar.querySelector('img')).toBeNull();
  });

  it('maps out-of-order salary rows and labels scheduled rates', () => {
    lookup().flush({ responseCode: 204 });
    component.showPage(0);
    const next = { ...salary, userId: 7, monthlySalary: 60000, effectiveFrom: '2099-01-01' };
    batch().flush({ responseCode: 200, listPayload: [{ ...salary, userId: 8 }, next] });
    expect(component.rates[7]).toEqual({ ...next, scheduled: true });
    expect(component.rates[8]).toEqual({ ...salary, userId: 8, scheduled: false });
  });

  it('batches ten employees, cancels stale pages and skips empty searches', () => {
    lookup().flush({ responseCode: 204 });
    component.employees = Array.from({ length: 11 }, (_, i) => ({ ...component.employees[0], id: i + 1 }));
    component.showPage(0);
    const first = batch();
    expect(first.request.body.payload.userIds).toEqual([1,2,3,4,5,6,7,8,9,10]);
    component.showPage(1);
    expect(first.cancelled).toBeTrue();
    const last = batch();
    expect(last.request.body.payload.userIds).toEqual([11]);
    last.flush({ responseCode: 204 });
    expect(component.rates[11]).toBeNull();
    component.search = 'no match';
    component.showPage(0);
    http.expectNone(req => req.url.endsWith('getUserSalaryList'));
  });

  it('distinguishes failed batches from missing salaries', () => {
    lookup().flush({ responseCode: 204 });
    component.showPage(0);
    batch().flush({}, { status: 500, statusText: 'Error' });
    expect(component.rates[7]).toBe('error');
    expect(component.rates[8]).toBe('error');
  });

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
    fixture.detectChanges();
    const submit = document.querySelector<HTMLButtonElement>('.salary-footer button[type="submit"]')!;
    expect(submit.form?.id).toBe('salary-period');
    submit.click();
    component.addUserSalaryDetails();
    const save = http.expectOne(req => req.url.endsWith('addUserSalaryDetails'));
    expect(save.request.method).toBe('POST');
    expect(save.request.body.payload).toEqual({ ...salary, userId: 7, superadminId: '42', salaryType: 'MONTHLY' });
    save.flush({ responseCode: 200 });
    expect(component.visible).toBeFalse();
    batch().flush({ responseCode: 200, listPayload: [{ ...salary, userId: 7 }] });
    expect(component.rates[7]).toEqual({ ...salary, userId: 7, scheduled: false });
  });

  it('opens the stored current salary and updates it without creating a new period', () => {
    component.today = '2026-12-28';
    const row = { ...salary, id: 14, status: 'ACTIVE' };
    lookup().flush({ responseCode: 200, listPayload: [row] });
    expect(component.form.controls.effectiveFrom.value).toBe(row.effectiveFrom);
    expect(component.form.controls.effectiveTo.value).toBe('');
    component.form.patchValue({ monthlySalary: 26000 });
    component.addUserSalaryDetails();
    const save = http.expectOne(req => req.url.endsWith('updateUserSalaryDetails'));
    expect(save.request.body.payload.id).toBe(14);
    expect(save.request.body.payload.monthlySalary).toBe(26000);
    save.flush({ responseCode: 409, responseMessage: 'Locked' });
    expect(component.saveError).toBe('Locked');
  });

  it('displays the nearest scheduled dates and saves date changes on that same record', () => {
    component.today = '2026-12-28';
    const next = { ...salary, id: 15, status: 'ACTIVE', effectiveFrom: '2026-12-29', effectiveTo: '2027-01-31' };
    lookup().flush({ responseCode: 200, listPayload: [
      { ...next, id: 16, effectiveFrom: '2027-02-01', effectiveTo: null }, next
    ] });
    fixture.detectChanges();
    const date = (name: string) => document.querySelector<HTMLInputElement>(
      '#salary-period input[formControlName="' + name + '"]')!.value;
    expect(date('effectiveFrom')).toBe('2026-12-29');
    expect(date('effectiveTo')).toBe('2027-01-31');
    expect(component.editing?.id).toBe(15);
    const start = document.querySelector<HTMLInputElement>('#salary-period input[formControlName="effectiveFrom"]')!;
    start.value = '2026-12-30';
    start.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    document.querySelector<HTMLButtonElement>('.salary-footer button[type="submit"]')!.click();
    const update = http.expectOne(req => req.url.endsWith('updateUserSalaryDetails'));
    expect(update.request.body.payload).toEqual(jasmine.objectContaining({
      id: 15, effectiveFrom: '2026-12-30', effectiveTo: '2027-01-31'
    }));
    update.flush({ responseCode: 200 });
    batch().flush({ responseCode: 204 });
  });

  it('prefers the current salary over a later revision', () => {
    component.today = '2026-12-28';
    lookup().flush({ responseCode: 200, listPayload: [
      { ...salary, id: 16, status: 'ACTIVE', effectiveFrom: '2026-12-29' },
      { ...salary, id: 15, status: 'ACTIVE', effectiveTo: '2026-12-28' }
    ] });
    expect(component.editing?.id).toBe(15);
    expect(component.form.controls.effectiveTo.value).toBe('2026-12-28');
  });

  it('respects the deactivated end date while prefilling only active amounts', () => {
    component.today = '2026-12-28';
    lookup().flush({ responseCode: 200, listPayload: [
      { ...salary, id: 2, status: 'INACTIVE', monthlySalary: 60000, effectiveFrom: '2026-02-01', effectiveTo: '2026-02-28' },
      { ...salary, id: 1, status: 'ACTIVE', effectiveTo: '2026-01-31' }
    ] });
    expect(component.form.value.monthlySalary).toBe(25000);
    component.form.patchValue({ effectiveFrom: '2026-02-28' });
    expect(component.periodError).toContain('2026-02-28');
    component.addUserSalaryDetails();
    http.expectNone(req => req.url.endsWith('addUserSalaryDetails'));
    component.form.patchValue({ effectiveFrom: '2026-03-01' });
    expect(component.periodError).toBe('');
  });

  it('allows a new period after an ongoing deactivated salary starts', () => {
    lookup().flush({ responseCode: 200, listPayload: [{ ...salary, id: 1, status: 'INACTIVE' }] });
    expect(component.form.value.monthlySalary).toBeNull();
    component.form.patchValue({ effectiveFrom: '2026-01-01' });
    expect(component.periodError).toBeTruthy();
    component.form.patchValue({ effectiveFrom: '2026-01-02' });
    expect(component.periodError).toBe('');
  });

  it('excludes the edited period itself but blocks overlap with an inactive period', () => {
    const row = { ...salary, id: 1, status: 'ACTIVE', effectiveTo: '2026-01-31' };
    lookup().flush({ responseCode: 200, listPayload: [
      { ...salary, id: 2, status: 'INACTIVE', effectiveFrom: '2026-02-01' }, row
    ] });
    component.edit(row);
    expect(component.periodError).toBe('');
    for (const effectiveTo of ['2026-02-01', '']) {
      component.form.patchValue({ effectiveTo });
      expect(component.periodError).toBeTruthy();
      component.addUserSalaryDetails();
    }
    http.expectNone(req => req.url.endsWith('updateUserSalaryDetails'));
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


