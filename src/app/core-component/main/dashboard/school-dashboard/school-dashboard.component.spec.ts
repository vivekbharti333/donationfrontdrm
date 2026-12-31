import { of, Subject, throwError } from 'rxjs';
import { SchoolDashboardComponent } from './school-dashboard.component';
import { Constant } from 'src/app/core/constant/constants';

function createDashboard(service: any, holidays: any = {}, role = '', logs?: any) {
  const cookies: Record<string, string> = { roleType: role, superadminId: '42', loginId: logs ? 'staff1' : '' };
  return new SchoolDashboardComponent(
    { get: (key: string) => cookies[key] || '' } as any, {} as any, { getLoginUser: () => ({}) } as any, service, holidays, logs
  );
}

describe('School dashboard fourth card', () => {
  it('counts distinct personal punch-in dates through today using the Indian month', () => {
    jasmine.clock().install();
    try {
      jasmine.clock().mockDate(new Date('2026-12-14T19:00:00Z'));
      const row = { loginId: 'staff1', superadminId: '42', attendanceDate: '2026-12-01', punchInTime: '09:00' };
      const getAttendanceLog = jasmine.createSpy().and.returnValue(of({ responseCode: 200, listPayload: [
        row, row, { ...row, attendanceDate: '2026-12-15' }, { ...row, attendanceDate: '2026-11-30' },
        { ...row, attendanceDate: '2026-12-16' }, { ...row, attendanceDate: '2026-12-02', loginId: 'staff2' },
        { ...row, attendanceDate: '2026-12-03', superadminId: '43' }, { ...row, attendanceDate: '2026-12-04', punchInTime: null }
      ] }));
      const component = createDashboard({}, {}, Constant.admin, { getAttendanceLog });
      component.loadMyAttendance();
      expect(getAttendanceLog).toHaveBeenCalledWith('staff1');
      expect(component.metrics[3].label).toBe('My Attendance This Month');
      expect(component.metrics[3].value).toBe('2 / -');
    } finally {
      jasmine.clock().uninstall();
    }
  });

  it('distinguishes no marks from an unavailable log', () => {
    const getAttendanceLog = jasmine.createSpy().and.returnValues(of({ responseCode: 200, listPayload: [] }), throwError(() => new Error()));
    const component = createDashboard({}, {}, 'TEACHER', { getAttendanceLog });
    component.loadMyAttendance();
    expect(component.metrics[3].value).toBe('0 / -');
    component.loadMyAttendance();
    expect(component.metrics[3].value).toBe('- / -');
  });

  it('keeps monthly working days when personal attendance arrives after dashboard totals', () => {
    const pending = new Subject<any>();
    const component = createDashboard({
      getSchoolDashboard: () => of({ responseCode: 200, payload: { currentMonthWorkingDays: 25 } }),
      getSchoolAttendanceOverview: () => of({ responseCode: 204 }),
      getSchoolStudentEnrollment: () => of({ responseCode: 204 }),
    }, {}, 'TEACHER', { getAttendanceLog: () => pending });
    component.loadDashboard();
    expect(component.metrics[3].value).toBe('- / 25');
    pending.next({ responseCode: 204 });
    expect(component.metrics[3].value).toBe('0 / 25');
    component.ngOnDestroy();
  });

  it('keeps fees and skips personal attendance for superadmins', () => {
    const getAttendanceLog = jasmine.createSpy();
    const component = createDashboard({}, {}, Constant.superAdmin, { getAttendanceLog });
    component.loadMyAttendance();
    expect(getAttendanceLog).not.toHaveBeenCalled();
    expect(component.metrics[3].label).toBe('Fees Collected This Month');
  });
});

describe('School dashboard holidays', () => {
  it('shows today and future holidays in date order across years', () => {
    const getHolidayDetails = jasmine.createSpy().and.callFake(({ fromDate }) => of({
      responseCode: 200, listPayload: ['2099-01-01', '2000-01-01', fromDate].map(holidayDate => ({ holidayDate }))
    }));
    const component = createDashboard({}, { getHolidayDetails }, Constant.superAdmin);
    component.loadHolidays();
    const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(new Date());
    expect(getHolidayDetails).toHaveBeenCalledWith({ fromDate: today });
    expect(component.holidays.map(row => row.holidayDate)).toEqual([today, '2099-01-01']);
  });

  it('clears a failed request on retry and treats 204 as empty', () => {
    const getHolidayDetails = jasmine.createSpy().and.returnValues(throwError(() => new Error()), of({ responseCode: 204 }));
    const component = createDashboard({}, { getHolidayDetails }, Constant.mainAdmin);
    component.loadHolidays();
    expect(component.holidaysError).toBeTrue();
    component.loadHolidays();
    expect(component.holidaysError).toBeFalse();
    expect(component.holidaysLoading).toBeFalse();
    expect(component.holidays).toEqual([]);
  });

  it('skips the request for users without holiday access', () => {
    const getHolidayDetails = jasmine.createSpy();
    createDashboard({}, { getHolidayDetails }).loadHolidays();
    expect(getHolidayDetails).not.toHaveBeenCalled();
  });
});

describe('School dashboard enrollment', () => {
  let component: SchoolDashboardComponent;
  let service: any;
  beforeEach(() => {
    service = jasmine.createSpyObj('dashboard', ['getSchoolStudentEnrollment', 'getSchoolAttendanceOverview']);
    component = createDashboard(service);
  });
  afterEach(() => component.ngOnDestroy());

  it('loads all attendance statuses from its dedicated API', () => {
    service.getSchoolAttendanceOverview.and.returnValue(of({ responseCode: 200, payload: {
      attendanceDate: '2026-09-15', timeZone: 'Asia/Kolkata', present: 25, absent: 3, late: 2, halfDay: 1, leave: 4
    } }));
    component.loadAttendanceOverview();
    expect(component.attendanceChart.series).toEqual([25, 3, 2, 1, 4]);
    expect(component.attendanceChart.labels).toEqual(['Present', 'Absent', 'Late', 'Half Day', 'Leave']);
    expect(component.attendanceCount('Half Day')).toBe(1);
    expect(component.attendanceOverview?.present).toBe(25);
    expect(component.attendanceEmpty).toBeFalse();
  });

  it('shows an empty state for an unmarked day', () => {
    service.getSchoolAttendanceOverview.and.returnValue(of({ responseCode: 200, payload: {
      attendanceDate: '2026-09-15', timeZone: 'Asia/Kolkata', present: 0, absent: 0, late: 0, halfDay: 0, leave: 0
    } }));
    component.loadAttendanceOverview();
    expect(component.attendanceEmpty).toBeTrue();
    expect(component.attendanceError).toBe('');
  });

  it('clears stale attendance on failure and retries successfully', () => {
    component.attendanceChart.series = [20, 1, 0, 0, 0];
    service.getSchoolAttendanceOverview.and.returnValue(throwError(() => new Error('offline')));
    component.loadAttendanceOverview();
    expect(component.attendanceOverview).toBeNull();
    expect(component.attendanceChart.series).toEqual([0, 0, 0, 0, 0]);
    expect(component.attendanceError).not.toBe('');
    service.getSchoolAttendanceOverview.and.returnValue(of({ responseCode: 200, payload: {
      attendanceDate: '2026-09-15', timeZone: 'Asia/Kolkata', present: 4, absent: 0, late: 0, halfDay: 0, leave: 0
    } }));
    component.loadAttendanceOverview();
    expect(component.attendanceError).toBe('');
    expect(component.attendanceCount('Present')).toBe(4);
  });

  it('cancels attendance requests on destruction', () => {
    const pending = new Subject<any>();
    service.getSchoolAttendanceOverview.and.returnValue(pending);
    component.loadAttendanceOverview();
    component.ngOnDestroy();
    pending.next({ responseCode: 200, payload: { present: 99, absent: 0, late: 0, halfDay: 0, leave: 0 } });
    expect(component.attendanceOverview).toBeNull();
  });

  it('uses API counts and sorts class labels numerically without a fixed scale', () => {
    service.getSchoolStudentEnrollment.and.returnValue(of({ responseCode: 200, payload: {
      sessionName: '2026-27', classes: [{ className: 'Class 10', studentCount: 301 }, { className: 'Class 2', studentCount: 8 }]
    } }));
    component.loadEnrollment();
    expect(component.enrollmentChart.xaxis.categories).toEqual(['Class 2', 'Class 10']);
    expect(component.enrollmentChart.series[0].data).toEqual([8, 301]);
    expect(component.enrollmentChart.yaxis.max).toBeUndefined();
  });

  it('passes the selected previous academic session', () => {
    jasmine.clock().install();
    try {
      jasmine.clock().mockDate(new Date(2026, 0, 15));
      service.getSchoolStudentEnrollment.and.returnValue(of({ responseCode: 200, payload: { sessionName: '2024-25', classes: [] } }));
      component.changeEnrollmentPeriod({ target: { value: 'previous' } } as any);
      expect(service.getSchoolStudentEnrollment).toHaveBeenCalledWith('2024-25');
      expect(component.enrollmentEmpty).toBeTrue();
      expect(component.enrollmentError).toBe('');
    } finally { jasmine.clock().uninstall(); }
  });

  it('clears old values after a request fails', () => {
    component.enrollmentChart.series = [{ name: 'Students', data: [50] }];
    service.getSchoolStudentEnrollment.and.returnValue(throwError(() => new Error('offline')));
    component.loadEnrollment();
    expect(component.enrollmentChart.series[0].data).toEqual([]);
    expect(component.enrollmentError).not.toBe('');
    expect(component.enrollmentLoading).toBeFalse();
  });

  it('ignores an old response after changing periods', () => {
    const pending = new Subject<any>();
    service.getSchoolStudentEnrollment.and.returnValue(pending);
    component.loadEnrollment();
    service.getSchoolStudentEnrollment.and.returnValue(of({ responseCode: 200, payload: { sessionName: '2025-26', classes: [] } }));
    component.changeEnrollmentPeriod({ target: { value: 'previous' } } as any);
    pending.next({ responseCode: 200, payload: { sessionName: '2026-27', classes: [{ className: '1', studentCount: 99 }] } });
    expect(component.enrollmentChart.series[0].data).toEqual([]);
    expect(component.enrollmentSession).toBe('2025-26');
  });
});


describe('School dashboard rendering safety', () => {
  it('keeps metric objects stable between renders and updates them after loading', () => {
    const pending = new Subject<any>();
    const service = {
      getSchoolDashboard: () => pending,
      getSchoolAttendanceOverview: () => of({ responseCode: 500 }),
      getSchoolStudentEnrollment: () => of({ responseCode: 500 }),
    };
    const component = createDashboard(service);
    component.ngOnInit();
    const metrics = component.metrics;
    expect(component.metrics).toBe(metrics);
    pending.next({ responseCode: 200, payload: { totalStudents: 25 } });
    expect(component.metrics[0].value).toBe('25');
    expect(component.metrics).not.toBe(metrics);
    component.ngOnDestroy();
  });

  for (const row of [null, { className: null, studentCount: 2 }, { className: 'Class 1', studentCount: 'invalid' }, { className: 'Class 1', studentCount: Infinity }, { className: 'Class 1', studentCount: -1 }]) {
    it('rejects malformed enrollment data before chart rendering: ' + JSON.stringify(row), () => {
      const service = { getSchoolStudentEnrollment: () => of({ responseCode: 200, payload: { classes: [row] } }) };
      const component = createDashboard(service);
      component.loadEnrollment();
      expect(component.enrollmentLoading).toBeFalse();
      expect(component.enrollmentError).not.toBe('');
      expect(component.enrollmentChart.series[0].data).toEqual([]);
      component.ngOnDestroy();
    });
  }
});
