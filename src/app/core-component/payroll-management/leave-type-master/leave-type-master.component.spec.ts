import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CookieService } from 'ngx-cookie-service';
import { Constant } from 'src/app/core/constant/constants';
import { LeaveTypeMasterComponent } from './leave-type-master.component';

describe('LeaveTypeMasterComponent', () => {
  let fixture: ComponentFixture<LeaveTypeMasterComponent>;
  let component: LeaveTypeMasterComponent;
  let http: HttpTestingController;
  const row = { id: 5, leaveType: 'CL', leaveName: 'Casual Leave', isPaid: true,
    annualQuota: 10, carryForwardAllowed: false, active: false };
  const request = (endpoint: string) => http.expectOne(Constant.Site_Url + endpoint);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LeaveTypeMasterComponent, HttpClientTestingModule],
      providers: [{ provide: CookieService, useValue: {
        get: (key: string) => key === 'roleType' ? 'SUPERADMIN' : '42'
      } }]
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(LeaveTypeMasterComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('normalizes a new code, prevents double submission and refreshes the list', () => {
    request('getLeaveTypeMaster').flush({ responseCode: 204 });
    component.open();
    component.form.patchValue({ leaveType: ' cl ', leaveName: ' Casual Leave ', annualQuota: 10 });
    component.save();
    component.save();
    const add = request('addLeaveTypeMaster');
    expect(add.request.body.payload.leaveType).toBe('CL');
    expect(add.request.body.payload.leaveName).toBe('Casual Leave');
    add.flush({ responseCode: 200 });
    request('getLeaveTypeMaster').flush({ responseCode: 200, listPayload: [{ ...row, active: true }] });
    expect(component.filtered.length).toBe(1);
    expect(component.editor.nativeElement.open).toBeFalse();
  });

  it('blocks duplicate inactive codes, blank names and invalid quotas', () => {
    request('getLeaveTypeMaster').flush({ responseCode: 200, listPayload: [row] });
    component.open();
    component.form.patchValue({ leaveType: 'cl', leaveName: 'Casual' });
    component.save();
    expect(component.saveError).toContain('already exists');
    component.form.patchValue({ leaveType: 'SL', leaveName: '  ' });
    expect(component.form.invalid).toBeTrue();
    component.form.patchValue({ leaveName: 'Sick' });
    for (const annualQuota of [-1, 1.231, 100000]) {
      component.form.patchValue({ annualQuota });
      expect(component.form.invalid).toBeTrue();
      component.save();
    }
  });

  it('locks the code and preserves an edit when the server rejects it', () => {
    request('getLeaveTypeMaster').flush({ responseCode: 200, listPayload: [row] });
    component.open(row);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[formControlName="leaveType"]').readOnly).toBeTrue();
    component.form.patchValue({ annualQuota: 12.5 });
    component.save();
    const edit = request('updateLeaveTypeMaster');
    expect(edit.request.body.payload.id).toBe(5);
    edit.flush({ responseCode: 409, responseMessage: 'Rejected' });
    expect(component.saveError).toBe('Rejected');
    expect(component.editor.nativeElement.open).toBeTrue();
    expect(component.form.controls.annualQuota.value).toBe(12.5);
  });

  it('confirms activation and refreshes the filtered list', () => {
    request('getLeaveTypeMaster').flush({ responseCode: 200, listPayload: [row] });
    component.status = 'Active';
    expect(component.filtered.length).toBe(0);
    spyOn(window, 'confirm').and.returnValues(false, true);
    component.toggle(row);
    expect(component.saving).toBeFalse();
    component.toggle(row);
    const change = request('updateLeaveTypeStatus');
    expect(change.request.body.payload.active).toBeTrue();
    change.flush({ responseCode: 200 });
    request('getLeaveTypeMaster').flush({ responseCode: 200, listPayload: [{ ...row, active: true }] });
    expect(component.filtered.length).toBe(1);
  });
});
