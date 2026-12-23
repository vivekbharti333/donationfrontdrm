import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CookieService } from 'ngx-cookie-service';
import { Constant } from 'src/app/core/constant/constants';
import { HolidayDetailsComponent } from './holiday-details.component';

describe('HolidayDetailsComponent', () => {
  let component: HolidayDetailsComponent;
  let http: HttpTestingController;
  const row = { id: 8, holidayName: 'Republic Day', holidayDate: '2026-01-26', isPaid: true };
  const request = (name: string) => http.expectOne(Constant.Site_Url + name);
  const list = () => request('getHolidayDetails');

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HolidayDetailsComponent, HttpClientTestingModule],
      providers: [{ provide: CookieService, useValue: {
        get: (k: string) => k === 'roleType' ? 'SUPERADMIN' : '42'
      } }]
    }).compileComponents();
    const fixture = TestBed.createComponent(HolidayDetailsComponent);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('cancels stale lookups and rejects reversed date ranges', () => {
    const pending = list();
    component.range = true;
    component.fromDate = '2026-12-01';
    component.toDate = '2026-01-01';
    component.load();
    expect(pending.cancelled).toBeTrue();
    expect(component.filterError).toBeTruthy();
    component.toDate = '2027-01-01';
    component.load();
    const req = list();
    expect(req.request.body.payload).toEqual({ superadminId: '42', fromDate: '2026-12-01', toDate: '2027-01-01' });
    req.flush({ responseCode: 204 });
    expect(component.holidays).toEqual([]);
  });

  it('validates dates and names, saves once and shows the saved year', () => {
    list().flush({ responseCode: 204 });
    component.open();
    component.form.patchValue({ holidayName: '  ', holidayDate: '2027-02-29' });
    expect(component.form.controls.holidayName.invalid).toBeTrue();
    expect(component.form.controls.holidayDate.invalid).toBeTrue();
    component.save();
    component.form.patchValue({ holidayName: '  Leap Day ', holidayDate: '2028-02-29', isPaid: false });
    component.save();
    component.save();
    const add = request('addHolidayDetails');
    expect(add.request.body.payload.holidayName).toBe('Leap Day');
    add.flush({ responseCode: 200 });
    const refresh = list();
    expect(refresh.request.body.payload.year).toBe(2028);
    refresh.flush({ responseCode: 204 });
    expect(component.editor.nativeElement.open).toBeFalse();
  });

  it('blocks duplicate dates but permits editing the original and preserves a rejected draft', () => {
    list().flush({ responseCode: 200, listPayload: [row] });
    component.open();
    component.form.patchValue(row);
    component.save();
    expect(component.saveError).toContain('already exists');
    component.editor.nativeElement.close();
    component.open(row);
    component.form.patchValue({ isPaid: false });
    component.save();
    const edit = request('updateHolidayDetails');
    expect(edit.request.body.payload.id).toBe(row.id);
    edit.flush({ responseCode: 409, responseMessage: 'Conflict' });
    expect(component.saveError).toBe('Conflict');
    expect(component.form.controls.isPaid.value).toBeFalse();
    expect(component.editor.nativeElement.open).toBeTrue();
  });

  it('deletes only after confirmation and refreshes the list', () => {
    list().flush({ responseCode: 200, listPayload: [row] });
    spyOn(window, 'confirm').and.returnValues(false, true);
    component.remove(row);
    expect(component.saving).toBeFalse();
    component.remove(row);
    request('deleteHolidayDetails').flush({ responseCode: 200 });
    list().flush({ responseCode: 204 });
    expect(component.holidays.length).toBe(0);
  });
});
