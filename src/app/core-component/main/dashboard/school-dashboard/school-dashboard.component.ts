/* eslint-disable @typescript-eslint/no-explicit-any */
import { Component, OnInit, OnDestroy } from '@angular/core';
import { Subscription } from 'rxjs';
import { HttpContext } from '@angular/common/http';
import { SKIP_GLOBAL_SPINNER } from 'src/app/core/interceptor/spinner/spinner-context';
import { UserManagementService } from '../../../user-management/user-management.service';
import { userImageSource } from '../../../user-management/user-image';
import { Holiday, HolidayDetailsService } from '../../../payroll-management/holiday-details/holiday-details.service';
import { UserAttendenceLogsService } from '../../../payroll-management/attendance/user-attendence-logs/user-attendence-logs.service';
import { SchoolDashboardService, SchoolDashboardSummary, SchoolAttendanceOverview, SchoolUserPunch } from './school-dashboard.service';
import {
  ApexAxisChartSeries,
  ApexChart,
  ApexXAxis,
  ApexDataLabels,
  ApexTooltip,
  ApexPlotOptions,
  ApexYAxis,
  ApexLegend,
  ApexResponsive,
  ApexNonAxisChartSeries,
  ApexStroke,
  ApexFill,
  ApexGrid,
} from 'ng-apexcharts';
import { AuthenticationService } from 'src/app/auth/authentication.service';
import { CookieService } from 'ngx-cookie-service';
import { Constant } from 'src/app/core/constant/constants';

export type ChartOptions = {
  series: ApexAxisChartSeries | ApexNonAxisChartSeries | any;
  chart: ApexChart | any;
  xaxis: ApexXAxis | any;
  yaxis: ApexYAxis | any;
  stroke: ApexStroke | any;
  tooltip: ApexTooltip | any;
  dataLabels: ApexDataLabels | any;
  plotOptions: ApexPlotOptions | any;
  fill: ApexFill | any;
  legend: ApexLegend | any;
  labels: any;
  colors: any;
  grid: ApexGrid | any;
  responsive: ApexResponsive[] | any;
};

interface StatMetric {
  label: string;
  value: string;
  icon: string;
  iconClass: string;
  delta?: string;
  note?: string;
}

interface Admission {
  name: string;
  className: string;
  date: string;
  status: 'Confirmed' | 'Pending';
}

interface QuickAction {
  label: string;
  icon: string;
  iconClass: string;
  route: string;
}

@Component({
  selector: 'app-school-dashboard',
  templateUrl: './school-dashboard.component.html',
  styleUrl: './school-dashboard.component.scss',
})
export class SchoolDashboardComponent implements OnInit, OnDestroy {
  summary: SchoolDashboardSummary | null = null;
  readonly feePeriods = [
    { label: 'Current month', field: 'currentMonthFeeCollected' },
    { label: 'Today', field: 'todayFeeCollected' },
    { label: 'Yesterday', field: 'yesterdayFeeCollected' },
    { label: 'Last month', field: 'lastMonthFeeCollected' },
  ] as const;
  selectedFeePeriod = 0;

  get selectedFeeAmount(): number | undefined {
    return this.summary?.[this.feePeriods[this.selectedFeePeriod].field];
  }
  loading = false;
  dashboardError = "";
  private dashboardRequest?: Subscription;
  private attendanceRequest?: Subscription;
  attendanceOverview: SchoolAttendanceOverview | null = null;
  attendanceLoading = false;
  attendanceError = '';
  attendanceEmpty = false;
  private enrollmentRequest?: Subscription;
  enrollmentLoading = false;
  enrollmentError = '';
  enrollmentEmpty = false;
  enrollmentSession = '';
  enrollmentPeriod = 'current';
  userName = 'Priya Sharma';
  academicYear = '2026 - 2027';

  metrics: StatMetric[] = [];
  private markedDays?: number;
  private personalLogRequest?: Subscription;

  private todayInIndia(): string {
    return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(new Date());
  }

  loadMyAttendance(): void {
    if (this.isSuperAdmin) return;
    this.personalLogRequest?.unsubscribe();
    this.markedDays = undefined;
    this.updateMetrics();
    const loginId = this.cookies.get('loginId').trim();
    const owner = this.cookies.get('superadminId');
    if (!loginId || !owner) return;

    const today = this.todayInIndia();
    const monthStart = today.slice(0, 8) + '01';
    this.personalLogRequest = this.attendanceLogs.getAttendanceLog(loginId).subscribe({
      next: response => {
        if (Number(response?.responseCode) === 204) {
          this.markedDays = 0;
        } else if (Number(response?.responseCode) === 200 && Array.isArray(response.listPayload)) {
          const dates = new Set<string>();
          for (const log of response.listPayload) {
            const date = log.attendanceDate;
            if (log.loginId === loginId && log.superadminId === owner && log.punchInTime &&
                date && date >= monthStart && date <= today) {
              dates.add(date);
            }
          }
          this.markedDays = dates.size;
        }
        this.updateMetrics();
      },
      error: () => { /* Keep the unavailable placeholder instead of reporting zero days. */ },
    });
  }

  private updateMetrics(): void {
    const d = this.summary;
    const count = (value: number | undefined) => value == null ? '-' : Number(value).toLocaleString('en-IN');
    this.metrics = [
      { label: 'Total Students', value: count(d?.totalStudents), icon: 'fa-solid fa-users', iconClass: 'orange' },
      { label: "Today's Present", value: count(d?.todayPresent), icon: 'fa-solid fa-user-check', iconClass: 'green' },
      { label: "Today's Absent", value: count(d?.todayAbsent), icon: 'fa-solid fa-user-xmark', iconClass: 'purple' },
      this.isSuperAdmin
        ? { label: 'Fees Collected This Month', value: this.money(d?.currentMonthFeeCollected), icon: 'fa-solid fa-indian-rupee-sign', iconClass: 'pink', note: d?.collectionMonth }
        : {
            label: 'My Attendance This Month',
            value: `${count(this.markedDays)} / ${count(d?.currentMonthWorkingDays ?? undefined)}`,
            icon: 'fa-solid fa-calendar-check', iconClass: 'pink', note: 'Days marked / Working days',
          },
      { label: 'Fee Due', value: this.money(d?.feeDue), icon: 'fa-solid fa-indian-rupee-sign', iconClass: 'blue', note: 'Total outstanding balance' },
    ];
  }
  money(value: number | undefined): string {
    if (!this.isSuperAdmin) return '00';
    return value == null ? '-' : new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(Number(value));
  }
  userPunches: SchoolUserPunch[] = [];
  punchBars: { label: string; count: number }[] = [];
  unclassifiedPunches = 0;
  offDutyUsers = 0;

  private updatePunchBars(): void {
    const users = new Map(this.userPunches.map(user => [user.loginId, user.attendanceCategory]));
    const categories = Array.from(users.values());
    this.punchBars = ['Present', 'Absent', 'Late', 'Half Day', 'Leave'].map(label => ({
      label, count: categories.filter(category => category === label).length,
    }));
    this.offDutyUsers = categories.filter(category => category === 'Off').length;
    this.unclassifiedPunches = users.size - this.offDutyUsers - this.punchBars.reduce((sum, bar) => sum + bar.count, 0);
  }
  punchDay: 'Today' | 'Yesterday' = 'Today';
  punchesLoading = false;
  punchesError = false;
  private punchesRequest?: Subscription;

  loadUserPunches(day = this.punchDay): void {
    if (!this.isSuperAdmin) return;
    this.punchesRequest?.unsubscribe();
    this.punchDay = day;
    this.punchesLoading = true;
    this.punchesError = false;
    this.userPunches = [];
    this.updatePunchBars();
    this.punchesRequest = this.dashboardService.getSchoolUserAttendance(day).subscribe({
      next: response => {
        this.punchesLoading = false;
        if (Number(response?.responseCode) === 204) return;
        if (Number(response?.responseCode) !== 200 || !Array.isArray(response.listPayload)) {
          this.punchesError = true;
          return;
        }
        this.userPunches = response.listPayload;
        this.updatePunchBars();
      },
      error: () => {
        this.punchesLoading = false;
        this.punchesError = true;
      },
    });
  }

  readonly staffPhotos = new Map<string, string>();
  private photosRequest?: Subscription;

  ngOnInit(): void {
    this.loadDashboard();
    if (!this.isSuperAdmin) return;
    const owner = this.cookies.get('superadminId');
    if (!owner) return;
    const context = new HttpContext().set(SKIP_GLOBAL_SPINNER, true);
    this.photosRequest = this.users.getUserBySuperadminId(context).subscribe({
      next: response => {
        if (Number(response?.responseCode) !== 200 || !Array.isArray(response.listPayload)) return;
        for (const staff of response.listPayload) {
          if (!staff?.loginId || String(staff.superadminId) !== owner) continue;
          const photo = userImageSource(staff.userPicture, owner, staff.service || 'SCHOOL');
          if (photo) this.staffPhotos.set(String(staff.loginId), photo);
        }
      },
      error: () => { /* Keep initials when the staff directory is unavailable. */ },
    });
  }
  ngOnDestroy(): void {
    this.personalLogRequest?.unsubscribe();
    this.holidayRequest?.unsubscribe();
    this.photosRequest?.unsubscribe();
    this.punchesRequest?.unsubscribe();
    this.attendanceRequest?.unsubscribe();
    this.dashboardRequest?.unsubscribe();
    this.enrollmentRequest?.unsubscribe();
  }
  loadDashboard(): void {
    this.loadMyAttendance();
    this.loadHolidays();
    this.loadUserPunches();
    this.loadAttendanceOverview();
    this.loadEnrollment();
    this.dashboardRequest?.unsubscribe();
    this.loading = true;
    this.dashboardError = '';
    this.summary = null;
    this.updateMetrics();
    this.dashboardRequest = this.dashboardService.getSchoolDashboard().subscribe({
      next: response => {
        this.loading = false;
        if (Number(response?.responseCode) !== 200 || !response?.payload) {
          this.dashboardError = response?.responseMessage || 'Could not load school dashboard.';
          return;
        }
        this.summary = response.payload;
        this.updateMetrics();
      },
      error: () => { this.loading = false; this.dashboardError = 'Could not load school dashboard. Please try again.'; },
    });
  }

  loadAttendanceOverview(): void {
    this.attendanceRequest?.unsubscribe();
    this.attendanceLoading = true;
    this.attendanceError = '';
    this.attendanceEmpty = false;
    this.attendanceOverview = null;
    this.attendanceChart = { ...this.attendanceChart, series: [0, 0, 0, 0, 0] };
    this.attendanceRequest = this.dashboardService.getSchoolAttendanceOverview().subscribe({
      next: response => {
        this.attendanceLoading = false;
        const data = response?.payload;
        if (Number(response?.responseCode) !== 200 || !data) {
          this.attendanceError = response?.responseMessage || 'Could not load attendance overview.';
          return;
        }
        const counts = [data.present, data.absent, data.late, data.halfDay, data.leave].map(Number);
        if (counts.some(count => !Number.isInteger(count) || count < 0)) {
          this.attendanceError = 'Could not load attendance overview.';
          return;
        }
        const order = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
        this.attendanceOverview = {
          ...data,
          sections: data.sections?.slice().sort((a, b) =>
            order.compare(a.grade ?? '', b.grade ?? '') || order.compare(a.section ?? '', b.section ?? '')),
        };
        this.attendanceEmpty = counts.every(count => count === 0);
        this.attendanceChart = { ...this.attendanceChart, series: counts };
      },
      error: () => {
        this.attendanceLoading = false;
        this.attendanceError = 'Could not load attendance overview. Please try again.';
      }
    });
  }

  changeEnrollmentPeriod(event: Event): void {
    this.enrollmentPeriod = (event.target as HTMLSelectElement).value;
    this.loadEnrollment();
  }

  loadEnrollment(): void {
    this.enrollmentRequest?.unsubscribe();
    this.enrollmentLoading = true;
    this.enrollmentError = '';
    this.enrollmentEmpty = false;
    this.enrollmentChart = { ...this.enrollmentChart, series: [{ name: 'Students', data: [] }],
      xaxis: { ...this.enrollmentChart.xaxis, categories: [] } };
    const today = new Date();
    const startYear = today.getFullYear() - (today.getMonth() < 3 ? 1 : 0)
      - (this.enrollmentPeriod === 'previous' ? 1 : 0);
    this.enrollmentSession = `${startYear}-${String(startYear + 1).slice(-2)}`;
    this.enrollmentRequest = this.dashboardService.getSchoolStudentEnrollment(this.enrollmentSession).subscribe({
      next: response => {
        this.enrollmentLoading = false;
        if (Number(response?.responseCode) !== 200 || !Array.isArray(response.payload?.classes)) {
          this.enrollmentError = response?.responseMessage || 'Could not load student enrollment.';
          return;
        }
        const classes = response.payload.classes;
        if (classes.some(row => !row || typeof row.className !== 'string'
          || row.studentCount == null || String(row.studentCount).trim() === ''
          || !Number.isSafeInteger(Number(row.studentCount)) || Number(row.studentCount) < 0)) {
          this.enrollmentError = 'Could not load student enrollment: invalid class data.';
          return;
        }
        const rows = [...classes].sort((a, b) =>
          a.className.localeCompare(b.className, undefined, { numeric: true, sensitivity: 'base' }));
        this.enrollmentSession = response.payload.sessionName;
        this.enrollmentEmpty = rows.length === 0;
        this.enrollmentChart = { ...this.enrollmentChart,
          series: [{ name: 'Students', data: rows.map(row => Number(row.studentCount)) }],
          xaxis: { ...this.enrollmentChart.xaxis, categories: rows.map(row => row.className) } };
      },
      error: () => {
        this.enrollmentLoading = false;
        this.enrollmentError = 'Could not load student enrollment. Please try again.';
      }
    });
  }

  readonly canViewHolidays: boolean;
  readonly holidayTones = ['orange', 'blue', 'purple', 'green'];
  holidays: Holiday[] = [];
  holidaysLoading = false;
  holidaysError = false;
  private holidayRequest?: Subscription;

  loadHolidays(): void {
    if (!this.canViewHolidays) return;
    this.holidayRequest?.unsubscribe();
    this.holidays = [];
    this.holidaysLoading = true;
    this.holidaysError = false;
    const fromDate = this.todayInIndia();
    this.holidayRequest = this.holidayService.getHolidayDetails({ fromDate }).subscribe({
      next: response => {
        this.holidaysLoading = false;
        if (Number(response?.responseCode) === 204) return;
        if (Number(response?.responseCode) !== 200 || !Array.isArray(response.listPayload)) {
          this.holidaysError = true;
          return;
        }
        this.holidays = response.listPayload.filter(row => row.holidayDate >= fromDate)
          .sort((a, b) => a.holidayDate.localeCompare(b.holidayDate));
      },
      error: () => {
        this.holidaysLoading = false;
        this.holidaysError = true;
      }
    });
  }

  readonly admissions: Admission[] = [
    // { name: 'Aarav Mehta', className: 'Class 1', date: '10 Sep 2026', status: 'Confirmed' },
    // { name: 'Diya Patel', className: 'UKG', date: '09 Sep 2026', status: 'Confirmed' },
    // { name: 'Reyansh Kumar', className: 'Class 5', date: '08 Sep 2026', status: 'Pending' },
    // { name: 'Ananya Singh', className: 'Class 3', date: '07 Sep 2026', status: 'Confirmed' },
    // { name: 'Vihaan Reddy', className: 'LKG', date: '06 Sep 2026', status: 'Confirmed' },
  ];

  readonly avatarColors = [
    { bg: '#ffe4d1', fg: '#d96c00' },
    { bg: '#dbeafe', fg: '#2563eb' },
    { bg: '#dcfce7', fg: '#16a34a' },
    { bg: '#f3e8ff', fg: '#9333ea' },
    { bg: '#fce7f3', fg: '#db2777' },
  ];

  readonly quickActions: QuickAction[] = [
    { label: 'Add Student', icon: 'icon-user-plus', iconClass: 'blue', route: '/school-management/add-student' },
    { label: 'Collect Fees', icon: 'fa-solid fa-indian-rupee-sign', iconClass: 'orange', route: '/school-management/generate-school-receipt' },
    { label: 'Mark Attendance', icon: 'icon-calendar', iconClass: 'green', route: '/school-management/attendance-mark' },
    { label: 'Create Notice', icon: 'icon-bell', iconClass: 'pink', route: '/whats-app-management' },
    { label: 'Generate Report', icon: 'icon-file-text', iconClass: 'purple', route: '/reports' },
    { label: 'Send Message', icon: 'icon-mail', iconClass: 'blue', route: '/whats-app-management' },
  ];

  enrollmentChart: Partial<ChartOptions>;
  attendanceChart: Partial<ChartOptions>;
  feeChart: Partial<ChartOptions>;

  readonly isSuperAdmin: boolean;

  constructor(
    private cookies: CookieService,
    private users: UserManagementService,
    private authentication: AuthenticationService, 
    private dashboardService: SchoolDashboardService,
    private holidayService: HolidayDetailsService,
    private attendanceLogs: UserAttendenceLogsService)
    {
    this.isSuperAdmin = cookies.get('roleType') === Constant.superAdmin;
    this.canViewHolidays = (this.isSuperAdmin || cookies.get('roleType') === Constant.mainAdmin)
      && !!cookies.get('superadminId');
    this.updateMetrics();
    const loginUser: any = this.authentication.getLoginUser();
    if (loginUser && (loginUser.firstName || loginUser.name || loginUser.userName)) {
      this.userName = loginUser.firstName || loginUser.name || loginUser.userName;
    }

    this.enrollmentChart = {
      series: [{ name: 'Students', data: [] }],
      chart: { type: 'bar', height: 265, toolbar: { show: false }, fontFamily: 'inherit' },
      plotOptions: { bar: { columnWidth: '42%', borderRadius: 6, borderRadiusApplication: 'end' } },
      dataLabels: { enabled: true, offsetY: -22, style: { fontSize: '11px', fontWeight: 600, colors: ['#1e2a3b'] } },
      xaxis: {
        categories: [],
        axisBorder: { show: false },
        axisTicks: { show: false },
        labels: { style: { colors: '#8a94a6', fontSize: '11px' } },
      },
      yaxis: {
        min: 0, decimalsInFloat: 0,
        labels: { style: { colors: '#8a94a6', fontSize: '11px' } },
      },
      grid: { borderColor: '#f0ebe3', strokeDashArray: 4, padding: { top: 10 } },
      tooltip: { y: { formatter: (val: number) => `${val} students` } },
      colors: ['#ff8a2b'],
    };

    this.attendanceChart = { 
      series: [0, 0, 0, 0, 0],
      chart: { type: 'donut', height: 230, fontFamily: 'inherit' },
      labels: ['Present', 'Absent', 'Late', 'Half Day', 'Leave'],
      colors: ['#22c55e', '#f87171', '#fbbf24', '#8b5cf6', '#94a3b8'],
      legend: { show: false },
      dataLabels: { enabled: false },
      stroke: { width: 3, colors: ['#ffffff'] },
      plotOptions: { pie: { donut: { size: '74%', labels: { show: false } }, expandOnClick: false } },
      tooltip: { y: { formatter: (val: number) => `${val} students` } },
      responsive: [{ breakpoint: 576, options: { chart: { height: 200 } } }],
    };

    this.feeChart = {
      series: [
        { name: 'Collected', data: [5.2, 6.1, 5.8, 7.2, 8.4, 9.6, 8.9, 10.2, 11.4] },
        { name: 'Pending', data: [1.4, 1.0, 1.5, 1.1, 0.9, 1.3, 1.0, 0.8, 0.9] },
      ],
      chart: { type: 'bar', height: 225, stacked: true, stackType: 'normal', toolbar: { show: false }, fontFamily: 'inherit' },
      plotOptions: { bar: { columnWidth: '46%', borderRadius: 4, borderRadiusWhenStacked: 'all', borderRadiusApplication: 'end' } },
      dataLabels: { enabled: false },
      xaxis: {
        categories: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep'],
        axisBorder: { show: false },
        axisTicks: { show: false },
        labels: { style: { colors: '#8a94a6', fontSize: '11px' } },
      },
      yaxis: {
        min: 0, max: 15, tickAmount: 3,
        labels: { style: { colors: '#8a94a6', fontSize: '11px' }, formatter: (val: number) => `${val}L` },
      },
      grid: { borderColor: '#f0ebe3', strokeDashArray: 4, padding: { top: 5 } },
      legend: { show: false },
      fill: { opacity: 1 },
      tooltip: { y: { formatter: (val: number) => `₹${val}L` } },
      colors: ['#22c55e', '#fbbf24'],
    };
  }

  get greeting(): string {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good Morning';
    if (hour < 17) return 'Good Afternoon';
    return 'Good Evening';
  }

  attendanceCount(label: string): number {
    const index = (this.attendanceChart.labels as string[]).indexOf(label);
    return index > -1 ? (this.attendanceChart.series as number[])[index] : 0;
  }

  attendanceColor(label: string): string {
    const index = (this.attendanceChart.labels as string[]).indexOf(label);
    return index > -1 ? (this.attendanceChart.colors as string[])[index] : 'transparent';
  }

  initials(name: string): string {
    return name.split(' ').map((part) => part.charAt(0)).join('').slice(0, 2).toUpperCase();
  }
}
