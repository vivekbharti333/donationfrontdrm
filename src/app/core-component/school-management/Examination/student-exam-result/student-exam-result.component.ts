import { Component, HostListener, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { AuthenticationService } from 'src/app/auth/authentication.service';
import { TenantMediaUrlService } from 'src/app/core/service/tenant-media-url.service';
import { catchError, firstValueFrom, forkJoin, of, Subject, takeUntil, timeout } from 'rxjs';
import { PaginationService, tablePageSize } from 'src/app/shared/shared.index';
import { Constant } from 'src/app/core/constant/constants';
import { StudentExamResultService } from './student-exam-result.service';

@Component({ selector: 'app-student-exam-result', templateUrl: './student-exam-result.component.html', styleUrl: './student-exam-result.component.scss' })
export class StudentExamResultComponent implements OnInit, OnDestroy {
  exams: any[] = []; students: any[] = []; fullData: any[] = []; tableData: any[] = []; serialNumberArray: number[] = [];
  schedules: any[] = []; mappings: any[] = []; subjects: any[] = []; grades: any[] = [];
  invoiceHeader: any = null;
  masterErrors: string[] = [];
  readonly academicYearOptions = Constant.ACADEMIC_YEAR_OPTIONS;
  selectedAcademicYear = this.getCurrentAcademicSession();
  selectedGradeId: number | null = null;
  selectedSection = '';
  private resultRows: any[] = [];
  private resultLoadVersion = 0;
  isResultOptionsLoading = true;
  selectedExamId: number | null = null; selectedStudentId: number | null = null; selectedPublished: any = ''; totalData = 0; pageSize = 10;
  isLoading = false; isMastersLoading = false; isGenerating = false; updatingResultId: number | null = null; reportLoadingId: number | null = null; errorMessage = '';
  openActionMenuId: number | null = null;
  isBulkDownloading = false;
  bulkDownloadProgress = '';
  private destroyed = false;
  openFilterMenu: 'exam' | 'student' | 'publication' | null = null;
  private currentSkip = 0; private readonly destroy$ = new Subject<void>();
  constructor(private service: StudentExamResultService, private pagination: PaginationService, private router: Router,
    private messages: MessageService, private authentication: AuthenticationService,
    private tenantMediaUrl: TenantMediaUrlService) { }
  ngOnInit(): void { this.pagination.tablePageSize.pipe(takeUntil(this.destroy$)).subscribe((p: tablePageSize) => { if (this.router.url.includes('/student-exam-result')) { this.pageSize = p.pageSize; this.currentSkip = p.skip; this.applyPagination(); } }); this.loadMasters(); this.getResults(); }
  ngOnDestroy(): void { this.destroyed = true; this.destroy$.next(); this.destroy$.complete(); }
  @HostListener('document:click') closeMenus(): void { this.openActionMenuId = null; this.openFilterMenu = null; }
  closeActionMenu(): void { this.openActionMenuId = null; }
  closeFilterMenu(): void { this.openFilterMenu = null; }
  toggleActionMenu(event: Event, id: number): void { event.stopPropagation(); this.openActionMenuId = this.openActionMenuId === id ? null : id; }
  toggleFilterMenu(event: Event, menu: 'exam' | 'student' | 'publication'): void { event.stopPropagation(); this.openFilterMenu = this.openFilterMenu === menu ? null : menu; }
  selectedExamLabel(): string { const exam = this.exams.find(x => Number(x.id) === Number(this.selectedExamId)); return exam ? `${exam.examName} (${exam.academicYear})` : 'Select exam'; }
  selectedStudentLabel(): string { return this.selectedStudentId ? this.studentName(this.selectedStudentId) + ' · ' + this.studentRoll(this.selectedStudentId) : 'All students'; }
  selectedPublicationLabel(): string { return this.selectedPublished === true ? 'Published' : this.selectedPublished === false ? 'Unpublished' : 'All results'; }
  loadMasters(): void {
    this.isMastersLoading = true;
    this.masterErrors = [];
    this.isResultOptionsLoading = true;
    let pending = 2;
    const load = (label: string, request: any, assign: (rows: any[]) => void) => {
      request.pipe(takeUntil(this.destroy$)).subscribe({
        next: (response: any) => {
          const code = Number(response?.responseCode);
          assign(code === 200 ? this.rows(response) : []);
          if (code !== 200 && code !== 204) this.masterErrors.push(`${label}: ${response?.responseMessage || 'Unable to load.'}`);
          this.isMastersLoading = --pending > 0;
        },
        error: (error: any) => {
          assign([]);
          this.masterErrors.push(`${label}: ${error?.error?.responseMessage || 'Unable to load. Check your connection and sign-in.'}`);
          this.isMastersLoading = --pending > 0;
        }
      });
    };
    // These lists must not wait for optional report-card resources.
    load('Exams', this.service.getExamDetails(), rows => { this.exams = rows; this.filterResults(); });
    load('Students', this.service.getStudentAcademicDetails(), rows => { this.students = rows; this.filterResults(); });
    forkJoin({
      schedules: this.service.getExamSchedule().pipe(catchError(() => of(null))),
      mappings: this.service.getExamGradeSubject().pipe(catchError(() => of(null))),
      subjects: this.service.getExamSubject().pipe(catchError(() => of(null))),
      grades: this.service.getGradeDetails().pipe(catchError(() => of(null)))
    }).pipe(takeUntil(this.destroy$)).subscribe(r => {
      for (const [label, response] of Object.entries(r)) {
        if (!response || ![200, 204].includes(Number(response.responseCode))) {
          this.masterErrors.push(label + ': ' + (response?.responseMessage || 'Unable to load result options. Retry loading lists.'));
        }
      }
      this.schedules = this.rows(r.schedules);
      this.mappings = this.rows(r.mappings); this.subjects = this.rows(r.subjects); this.grades = this.rows(r.grades);
      this.isResultOptionsLoading = false;
      this.filterResults();
    });
    this.service.getInvoiceHeaderList().pipe(takeUntil(this.destroy$), catchError(() => of(null))).subscribe(response => {
      this.invoiceHeader = this.rows(response)[0] || null;
    });
  }
  availableExams(): any[] {
    return this.exams.filter(exam => this.schedules.some(schedule => Number(schedule.examId) === Number(exam.id)));
  }
  private getCurrentAcademicSession(date = new Date()): string {
    const startYear = date.getFullYear() - (date.getMonth() < 3 ? 1 : 0);
    const year = startYear + '-' + String(startYear + 1).slice(-2);
    return this.academicYearOptions.some(option => option.value === year) ? year : '';
  }

  onListAcademicYearChange(): void {
    this.selectedExamId = null;
    this.onListExamChange();
  }

  listExams(): any[] {
    if (!this.selectedAcademicYear) return this.exams;
    return this.exams.filter(exam => this.normalizeYear(exam.academicYear) === this.normalizeYear(this.selectedAcademicYear));
  }

  onListExamChange():void{this.selectedGradeId=null;this.selectedSection='';this.selectedStudentId=null;this.getResults();}
  onListGradeChange():void{this.selectedSection='';this.selectedStudentId=null;this.getResults();}
  onListSectionChange():void{this.selectedStudentId=null;this.getResults();}
  listGrades():any[]{
    if (!this.selectedExamId && !this.selectedAcademicYear) return this.grades;
    const gradeIds = new Set(this.schedules
      .filter(schedule => !this.selectedExamId || Number(schedule.examId) === Number(this.selectedExamId))
      .map(schedule => this.mapping(schedule.examGradeSubjectId))
      .filter(mapping => mapping && (!this.selectedAcademicYear ||
        this.normalizeYear(mapping.academicYear) === this.normalizeYear(this.selectedAcademicYear)))
      .map(mapping => Number(mapping.gradeId)));
    return this.grades.filter(grade=>gradeIds.has(Number(grade.id)));
  }
  private listGradeStudents():any[]{
    const exam=this.exams.find(exam=>Number(exam.id)===Number(this.selectedExamId));
    const academicYear = this.selectedAcademicYear || exam?.academicYear;
    const grade=this.grade(this.selectedGradeId);
    const names=[grade?.gradeName,grade?.gradeCode].map(value=>this.normalizeGrade(value)).filter(Boolean);
    return this.students.filter(student=>{
      if(!student.studentAcademicId)return false;
      if(academicYear&&this.normalizeYear(student.sessionName)!==this.normalizeYear(academicYear))return false;
      if(!this.selectedGradeId)return true;
      if(student.gradeId!==null&&student.gradeId!==undefined&&String(student.gradeId).trim()!=='')return Number(student.gradeId)===Number(this.selectedGradeId);
      return names.includes(this.normalizeGrade(student.grade));
    });
  }
  listSections():string[]{
    return [...new Set(this.listGradeStudents().map(student=>String(student.gradeSection||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
  }
  listStudents():any[]{return this.listGradeStudents().filter(student=>!this.selectedSection||String(student.gradeSection||'').trim()===this.selectedSection);}

  onExamChange(id: number | null): void { this.selectedExamId = id; this.onListExamChange(); }
  private normalizeGrade(value: any): string { return String(value ?? '').toLowerCase().replace(/grade|class/g, '').replace(/[^a-z0-9]/g, ''); }
  private normalizeYear(value: any): string { return String(value ?? '').trim().replace(/\//g, '-').replace(/\s/g, ''); }
  private filterResults(): void {
    const students = this.selectedGradeId || this.selectedSection ? new Set(this.listStudents().map(student => Number(student.studentAcademicId))) : null;
    this.fullData = this.resultRows.filter(row => {
      const exam = this.exams.find(exam => Number(exam.id) === Number(row.examId));
      return (!this.selectedAcademicYear || this.normalizeYear(exam?.academicYear) === this.normalizeYear(this.selectedAcademicYear))
        && (!students || students.has(Number(row.studentAcademicId)));
    });
    this.currentSkip = 0;
    this.applyPagination();
  }
  availableStudents(): any[] {
    if (!this.selectedExamId) return [];
    const exam = this.exams.find(item => Number(item.id) === Number(this.selectedExamId));
    const gradeIds = this.schedules.filter(item => Number(item.examId) === Number(this.selectedExamId))
      .map(item => this.mapping(item.examGradeSubjectId)?.gradeId);
    const grades = this.grades.filter(item => gradeIds.some(id => Number(id) === Number(item.id)));
    const normalize = (value: any) => String(value ?? '').toLowerCase().replace(/grade|class/g, '').replace(/[^a-z0-9]/g, '');
    return this.students.filter(student => student.studentAcademicId
      && String(student.sessionName || '').trim() === String(exam?.academicYear || '').trim()
      && !['INACTIVE', 'LEFT', 'WITHDRAWN', 'REMOVED'].includes(String(student.status || '').toUpperCase())
      && grades.some(grade => student.gradeId != null
        ? Number(student.gradeId) === Number(grade.id)
        : [grade.gradeName, grade.gradeCode].filter(Boolean).some(value => normalize(value) === normalize(student.grade))));
  }
  getResults(): void { this.isLoading = true; this.errorMessage = ''; const version = ++this.resultLoadVersion; this.service.getStudentExamResult({ examId: this.selectedExamId, studentAcademicId: this.selectedStudentId, published: this.selectedPublished }).subscribe({ next: r => { if (version !== this.resultLoadVersion) return; this.resultRows = Number(r?.responseCode) === 200 ? this.rows(r) : []; if (![200, 204].includes(Number(r?.responseCode))) this.errorMessage = r?.responseMessage || 'Unable to load exam results.'; this.filterResults(); this.isLoading = false; }, error: e => { if (version !== this.resultLoadVersion) return; this.resultRows = []; this.filterResults(); this.errorMessage = e?.error?.responseMessage || 'Unable to load exam results.'; this.isLoading = false; } }); }
  clearFilters(): void { this.selectedAcademicYear = this.getCurrentAcademicSession(); this.selectedPublished = ''; this.onListAcademicYearChange(); }
  get generationExamId(): number | null {
    return this.selectedExamId ? Number(this.selectedExamId) : null;
  }
  generateSelected(): void { if (!this.generationExamId || !this.selectedStudentId) { this.toast('Select exam and student', 'Both exam and student are required.', 'error'); return; } this.isGenerating = true; this.service.generateStudentExamResult(this.generationExamId!, this.selectedStudentId).subscribe({ next: r => { this.isGenerating = false; if (!this.ok(r)) { this.toast('Unable to generate result', r?.responseMessage || 'Result generation failed.', 'error'); return; } this.toast('Result generated', 'Student result calculated successfully.', 'success'); this.getResults(); }, error: e => { this.isGenerating = false; this.toast('Unable to generate result', e?.error?.responseMessage || 'Result generation failed.', 'error'); } }); }
  generateAll(): void { const examId = this.generationExamId; if (!examId) { this.toast('Select an exam', 'Exam is required for bulk result generation.', 'error'); return; } this.isGenerating = true; this.service.generateExamResults(examId).subscribe({ next: r => { this.isGenerating = false; if (!this.ok(r)) { this.toast('Unable to generate results', r?.responseMessage || 'Result generation failed.', 'error'); return; } this.toast('Results generated', 'Student results were calculated successfully.', 'success'); this.selectedExamId = examId; this.selectedStudentId = null; this.selectedGradeId = null; this.selectedSection = ''; this.selectedPublished = ''; this.getResults(); }, error: e => { this.isGenerating = false; this.toast('Unable to generate results', e?.error?.responseMessage || 'Result generation failed.', 'error'); } }); }
  setPublished(result: any, published: boolean): void {
    if (this.updatingResultId !== null) return;
    this.updatingResultId = result.id;
    this.service.publishExamResult(result.examId, result.studentAcademicId, published).subscribe({
      next: response => {
        this.updatingResultId = null;
        const saved = response?.payload;
        if (!this.ok(response) || saved?.published !== published) {
          this.toast('Unable to update publication',
            response?.payload?.respMesg || response?.responseMessage || 'The publication status was not saved.', 'error');
          return;
        }
        result.published = saved.published;
        result.publishedAt = saved.publishedAt;
        this.toast(published ? 'Result published' : 'Result unpublished',
          published ? 'The result is now published.' : 'The result has been unpublished.', 'success');
        this.getResults();
      },
      error: error => {
        this.updatingResultId = null;
        this.toast('Unable to update publication',
          error?.error?.responseMessage || 'Publication update failed.', 'error');
      }
    });
  }
  openReportCard(result: any, autoPrint = false): void {
    if (!result?.examId || !result?.studentAcademicId) { this.toast('Unable to open report', 'Exam and student details are missing.', 'error'); return; }
    this.reportLoadingId = result.id;
    this.service.getStudentExamMarks(result.examId, result.studentAcademicId).subscribe({
      next: response => {
        this.reportLoadingId = null;
        const marks = this.rows(response);
        this.renderReportCard(result, marks, autoPrint);
      },
      error: error => {
        this.reportLoadingId = null;
        this.toast('Unable to open report', error?.error?.responseMessage || 'Subject marks could not be loaded.', 'error');
      }
    });
  }
  examName(id: any): string { return this.exams.find(x => Number(x.id) === Number(id))?.examName || `Exam #${id}`; }
  async downloadBulkResults(): Promise<void> {
    if (this.isBulkDownloading) return;
    const examId = this.generationExamId;
    if (!examId || !this.selectedGradeId) {
      this.toast('Select exam and grade', 'Choose an exam and grade. Choose a section or leave All sections for the whole grade.', 'error');
      return;
    }
    if (this.isGenerating || this.isMastersLoading || this.isResultOptionsLoading || this.masterErrors.length) return;
    // Snapshot the selection: changing a list filter must not change an in-flight export.
    const studentIds = new Set(this.listStudents().map(student => Number(student.studentAcademicId)));
    const exam = this.exams.find(item => Number(item.id) === examId);
    const filename = `${this.examName(examId)}-${this.grade(this.selectedGradeId)?.gradeName || this.selectedGradeId}-${this.selectedSection || 'All sections'}`
      .replace(/[^a-zA-Z0-9_-]+/g, '_');
    this.isBulkDownloading = true;
    this.bulkDownloadProgress = 'Loading results…';
    let frame: HTMLIFrameElement | undefined;
    try {
      const response = await firstValueFrom(this.service.getStudentExamResult({examId}).pipe(timeout(60000), takeUntil(this.destroy$)));
      if (![200, 204].includes(Number(response?.responseCode))) throw new Error(response?.responseMessage || 'Unable to load results.');
      const seen = new Set<number>();
      const results = this.rows(response).filter(result => {
        const id = Number(result.studentAcademicId);
        if (Number(result.examId) !== examId || !studentIds.has(id) || seen.has(id)) return false;
        seen.add(id);
        return true;
      }).sort((a, b) => String(a.rollNumber || this.studentRoll(a.studentAcademicId)).localeCompare(
        String(b.rollNumber || this.studentRoll(b.studentAcademicId)), undefined, {numeric: true}));
      if (!results.length) throw new Error('No generated results found for this grade and section. Generate results first.');
      const [{jsPDF}, {default: html2canvas}] = await Promise.all([import('jspdf'), import('html2canvas')]);
      if (this.destroyed) return;
      const pdf = new jsPDF({orientation: 'portrait', unit: 'mm', format: 'a4', compress: true});
      frame = document.createElement('iframe');
      frame.setAttribute('aria-hidden', 'true');
      frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:960px;height:1200px;border:0;pointer-events:none;';
      document.body.appendChild(frame);
      const doc = frame.contentDocument;
      if (!doc) throw new Error('Unable to prepare report pages.');
      doc.open();
      doc.write(`<!doctype html><html><head>${this.reportStyles()}</head><body></body></html>`);
      doc.close();
      for (let index = 0; index < results.length; index++) {
        if (this.destroyed) return;
        this.bulkDownloadProgress = `Preparing ${index + 1} of ${results.length}…`;
        const result = results[index];
        const marksResponse = await firstValueFrom(this.service.getStudentExamMarks(examId, result.studentAcademicId)
          .pipe(timeout(60000), takeUntil(this.destroy$)));
        if (!this.ok(marksResponse) || !this.rows(marksResponse).length) {
          throw new Error(`Subject marks could not be loaded for ${result.studentName || this.studentName(result.studentAcademicId)}. No PDF was downloaded. Please retry.`);
        }
        const student = this.students.find(item => Number(item.studentAcademicId) === Number(result.studentAcademicId));
        doc.body.innerHTML = this.reportHtml(result, this.rows(marksResponse), exam, student);
        // Wait for photos and logos, but do not let an unavailable image block an entire class.
        await Promise.all(Array.from(doc.images).map(img => new Promise<void>(resolve => {
          if (img.complete) { resolve(); return; }
          const timer = setTimeout(() => { img.onload = img.onerror = null; img.removeAttribute('src'); resolve(); }, 10000);
          img.onload = img.onerror = () => { clearTimeout(timer); resolve(); };
        })));
        if (this.destroyed) return;
        const card = doc.querySelector('.report-card') as HTMLElement;
        const canvas = await html2canvas(card, {scale: 1.5, useCORS: true, backgroundColor: '#ffffff', logging: false});
        const width = Math.min(196, canvas.width * 283 / canvas.height);
        const height = canvas.height * width / canvas.width;
        if (index > 0) pdf.addPage();
        pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', (210 - width) / 2, 7, width, height);
        canvas.width = canvas.height = 0;
      }
      if (!this.destroyed) {
        this.saveBulkPdf(pdf, `${filename}.pdf`);
        this.toast('PDF downloaded', `${results.length} student results, one student per page.`, 'success');
      }
    } catch (error: any) {
      if (!this.destroyed) this.toast('Unable to download results', error?.error?.responseMessage || error?.message || 'Please retry downloading the results.', 'error');
    } finally {
      frame?.remove();
      this.isBulkDownloading = false;
      this.bulkDownloadProgress = '';
    }
  }
  private saveBulkPdf(pdf: import('jspdf').jsPDF, filename: string): void { pdf.save(filename); }
  studentName(id: any): string { const s = this.students.find(x => Number(x.studentAcademicId) === Number(id)); return s ? ([s.firstName, s.middleName, s.lastName].filter(Boolean).join(' ') || s.studentName || `Student #${id}`) : `Student #${id}`; }
  studentRoll(id: any): string { return this.students.find(x => Number(x.studentAcademicId) === Number(id))?.rollNumber || '—'; }
  private renderReportCard(result: any, marks: any[], autoPrint: boolean): void {
    const printWindow = window.open('', '_blank', 'width=1000,height=900');
    if (!printWindow) { this.toast('Popup blocked', 'Please allow popup to view report card.', 'error'); return; }
    const exam = this.exams.find(x => Number(x.id) === Number(result.examId));
    const student = this.students.find(x => Number(x.studentAcademicId) === Number(result.studentAcademicId));
    const title = `${result.studentName || this.studentName(result.studentAcademicId)} Report Card`;
    printWindow.document.open();
    printWindow.document.write(`<!doctype html><html><head><title>${this.escape(title)}</title>${this.reportStyles()}</head><body>${this.reportHtml(result, marks, exam, student)}${autoPrint ? this.printScript() : ''}</body></html>`);
    printWindow.document.close();
  }
  private reportHtml(result: any, marks: any[], exam: any, student: any): string {
    const totalMax = Number(result.totalMaximumMarks) || marks.reduce((sum, mark) => sum + (Number(this.schedule(mark.examScheduleId)?.maximumMarks) || 0), 0);
    const totalObtained = Number(result.totalMarksObtained) || marks.reduce((sum, mark) => sum + (Number(mark.marksObtained) || 0), 0);
    const rows = marks.map((mark, index) => {
      const maximum = this.schedule(mark.examScheduleId)?.maximumMarks;
      const status = this.subjectResult(mark);
      const score = mark.attendanceStatus === 'ABSENT' ? 'Absent' : this.numberText(mark.marksObtained);
      return `<tr>
        <td>${index + 1}</td><td>${this.escape(this.markSubjectLabel(mark))}</td>
        <td>${this.escape(this.numberText(maximum))}</td><td>${this.escape(score)}</td>
        <td>${this.escape(this.subjectGrade(mark, maximum))}</td>
        <td><span class="status ${this.escape(status.toLowerCase())}">${this.escape(status)}</span></td>
        <td>${this.escape(mark.remarks || '—')}</td>
      </tr>`;
    }).join('');
    const photo = this.studentImage(student);
    const resultClass = result.resultStatus === 'PASS' ? 'pass' : result.resultStatus === 'FAIL' ? 'fail' : '';
    return `<main class="report-card${marks.length > 9 ? ' compact' : ''}">
      ${this.schoolHeaderHtml()}
      <section class="report-title">
        <h2>Academic Report Card</h2>
        <div><p>${this.escape(exam?.examName || this.examName(result.examId))}</p>
        <span>Session ${this.escape(exam?.academicYear || student?.sessionName || '—')}</span></div>
      </section>
      <section class="student-panel">
        <div class="student-details"><table class="detail-table"><tbody>${this.studentDetailRows(student, result)}</tbody></table></div>
        ${photo ? `<aside class="photo-card"><img src="${this.escape(photo)}" alt="Student photo"></aside>` : ''}
      </section>
      <table class="marks-table">
        <colgroup><col style="width:6%"><col style="width:24%"><col style="width:11%"><col style="width:13%">
          <col style="width:9%"><col style="width:12%"><col style="width:25%"></colgroup>
        <thead><tr><th>S. No.</th><th>Subject</th><th>Max. Marks</th><th>Marks Obtained</th><th>Grade</th><th>Status</th><th>Remarks</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="7">No subject marks found.</td></tr>'}
          <tr class="total-row"><td colspan="2">Total</td>
            <td>${this.escape(this.numberText(totalMax))}</td><td>${this.escape(this.numberText(totalObtained))}</td>
            <td>${this.escape(result.grade || '—')}</td><td>${this.escape(result.resultStatus || '—')}</td><td></td>
          </tr>
        </tbody>
      </table>
      <section class="result-line">
        <div>Percentage<b>${this.escape(this.numberText(result.percentage))}%</b></div>
        <div>Grade<b>${this.escape(result.grade || '—')}</b></div>
        <div>Result<b class="${resultClass}">${this.escape(result.resultStatus || '—')}</b></div>
        <div>Rank<b>${this.escape(this.rankLabel(result))}</b></div>
      </section>
      <section class="grading-card">
        <h3>Grading Scale</h3>
        <table><tbody>
          <tr><th>Grade</th><td>A+</td><td>A</td><td>B+</td><td>B</td><td>C</td><td>D</td></tr>
          <tr><th>Marks (%)</th><td>91–100</td><td>81 to &lt;91</td><td>71 to &lt;81</td><td>61 to &lt;71</td><td>51 to &lt;61</td><td>Below 51</td></tr>
        </tbody></table>
      </section>
      <section class="footer-sign">
        <div class="footer-top"><div><b>Date</b> &nbsp; ${this.escape(this.dateLabel(new Date().toISOString()))}</div>
        <div class="principal-sign">Principal</div></div>
        <div class="motto"><span></span>Education Builds Better Citizens<span></span></div>
      </section>
    </main>`;
  }
  private reportStyles(): string {
    return `<style>
      @page { size: A4 portrait; margin: 7mm; }
      * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      body { margin: 0; background: #e9eef4; color: #182f4c; font: 14px/1.35 Arial, sans-serif; }
      h1,h2,h3,p { margin: 0; }
      .report-card {
        display: flex; flex-direction: column; margin: 0 auto; max-width: 960px; min-height: 1385px;
        padding: 26px 30px 16px; border: 1px solid #afbecd; border-top: 7px solid #162f50;
        background: white; overflow-wrap: anywhere;
      }
      .report-card > * { flex-shrink: 0; }
      .school-head,.student-panel,.report-title,.footer-top,.result-line,.motto { display: flex; align-items: center; }
      .school-head { gap: 18px; padding: 0 0 21px; }
      .school-logo { max-width: 92px; max-height: 94px; }
      .school-info { flex: 1; min-width: 0; }
      .school-info h1 { font: bold 29px/1.15 Georgia,serif; color: #142e50; margin-bottom: 6px; }
      .school-info p { color: #455970; font-size: 12px; margin-top: 3px; }
      .school-address { white-space: pre-line; }
      .school-identifiers { display: flex; flex-wrap: wrap; gap: 3px 8px; }
      .school-thanks { font-style: italic; }
      .school-values { padding-left: 15px; border-left: 2px solid #cf9c50; color: #80561e; font-size: 10px; line-height: 1.85; font-weight: bold; letter-spacing: 1px; text-transform: uppercase; }
      .report-title { background: #162f50; color: white; padding: 15px 20px; border-bottom: 4px solid #d7ac69; gap: 14px; justify-content: space-between; }
      .report-title h2 { font: bold 24px/1.2 Georgia,serif; }
      .report-title div { text-align: right; max-width: 55%; }
      .report-title p { font-size: 16px; font-weight: bold; }
      .report-title span { font-size: 13px; color: #e2eaf3; }
      .student-panel { margin: 18px 0 22px; background: #f4f7fa; border: 1px solid #dbe3ec; padding: 11px 17px; gap: 20px; }
      .student-details { flex: 1; min-width: 0; }
      table { border-collapse: collapse; width: 100%; table-layout: fixed; }
      .detail-table td { padding: 2px 0; vertical-align: top; }
      .detail-table .label { width: 112px; color: #53667c; }
      .detail-table .colon { width: 12px; color: #8292a4; }
      .detail-table .value { font-weight: 600; }
      .detail-table tr:first-child .value { font-size: 18px; line-height: 1.15; }
      .photo-card { width: 126px; height: 150px; background: white; border: 1px solid #cad6e2; display: flex; align-items: center; justify-content: center; }
      .photo-card img { max-width: 116px; max-height: 140px; }
      .marks-table { font-variant-numeric: tabular-nums; }
      .marks-table th,.marks-table td { padding: 11px 7px; border-bottom: 1px solid #dae2eb; text-align: center; }
      .marks-table th { background: #244567; color: white; font-size: 13px; }
      .marks-table th:nth-child(2),.marks-table td:nth-child(2),.marks-table :is(th,td):last-child { text-align: left; }
      .marks-table tbody tr:nth-child(even) { background: #f5f8fb; }
      .marks-table td:nth-child(2),.marks-table td:nth-child(4) { font-weight: bold; }
      .marks-table td:last-child { font-size: 13px; color: #53667c; }
      .marks-table .total-row td { background: #e1ebf5; font-weight: bold; border-top: 2px solid #9fb3c9; }
      .status { display: inline-block; padding: 3px 7px; font-size: 12px; font-weight: bold; border-radius: 5px; }
      .status.pass { background: #e0f3ea; color: #136347; }
      .status.fail { background: #fce8e7; color: #a22c30; }
      .status.absent { background: #fff0ce; color: #875014; }
      .result-line { margin: 20px 0; padding: 15px 0; border: 1px solid #cedae6; border-top: 3px solid #cb994e; }
      .result-line div { flex: 1; text-align: center; font-size: 11px; font-weight: bold; letter-spacing: 1.3px; text-transform: uppercase; color: #51647a; }
      .result-line div + div { border-left: 1px solid #cedae6; }
      .result-line b { display: block; color: #162f50; font-size: 23px; letter-spacing: 0; margin-top: 4px; }
      .result-line .pass { color: #136347; }
      .result-line .fail { color: #a22c30; }
      .grading-card h3 { font-size: 13px; margin-bottom: 7px; }
      .grading-card td,.grading-card th { border: 1px solid #dbe3ec; padding: 6px 3px; text-align: center; color: #40546b; font-size: 12px; }
      .grading-card tr:first-child { background: #f1f5f9; font-weight: bold; }
      .footer-sign { margin-top: auto; padding-top: 58px; }
      .footer-top { justify-content: space-between; font-size: 13px; }
      .principal-sign { width: 165px; padding-top: 7px; text-align: center; font-weight: bold; border-top: 1px solid #667b92; }
      .motto { margin-top: 24px; gap: 16px; color: #80561e; font: italic 15px Georgia,serif; text-align: center; }
      .motto span { flex: 1; height: 1px; background: #d7ac69; }
      .compact .marks-table td { padding-block: 4px; }
      .compact .status { padding-block: 1px; }
      .compact .student-panel,.compact .result-line { margin-block: 12px; }
      tr,.student-panel,.result-line,.grading-card,.footer-sign { break-inside: avoid; }
      @media print {
        body { background: white; }
        .report-card { width: 960px; zoom: .77; min-height: 1380px; }
      }
      @media screen and (max-width: 760px) {
        .report-card { padding: 16px; min-width: 650px; min-height: 0; }
        .marks-table td,.marks-table th { padding: 7px 3px; font-size: 12px; }
        .school-info h1 { font-size: 24px; }
      }
    </style>`;
  }
  private printScript(): string {
    return `<script>window.onload=function(){var run=function(){window.focus();window.print();};var imgs=Array.prototype.slice.call(document.images||[]);if(!imgs.length){setTimeout(run,250);return;}var pending=imgs.length;var done=function(){pending--;if(pending<=0)setTimeout(run,250);};imgs.forEach(function(img){if(img.complete)done();else{img.onload=done;img.onerror=done;}});};</script>`;
  }
  private schoolHeaderHtml(): string {
    const logo = this.invoiceHeaderImage(this.invoiceHeader?.companyLogo);
    const logoHtml = logo ? `<img class="school-logo" src="${this.escape(logo)}" alt="School logo">` : '';
    const schoolName = [this.invoiceHeader?.companyFirstName, this.invoiceHeader?.companyLastName].filter(Boolean).join(' ') || 'School Name';
    const address = [this.invoiceHeader?.regAddress, this.invoiceHeader?.officeAddress]
      .map(value => String(value || '').trim()).find(Boolean) || '';
    const phone = [this.invoiceHeader?.mobileNo, this.invoiceHeader?.alternateMobile]
      .map(value => String(value || '').trim()).filter(Boolean).join(' / ');
    const thankYouNote = new DOMParser().parseFromString(String(this.invoiceHeader?.thankYouNote || ''), 'text/html').body.textContent?.trim() || '';
    const schoolIdentifiers = [
      { label: 'School Number', value: this.invoiceHeader?.panNumber },
      { label: 'Affiliation Number', value: this.invoiceHeader?.gstNumber }
    ].map(item => ({ ...item, value: String(item.value || '').trim() }))
      .filter(item => item.value)
      .map(item => `<span><strong>${item.label}:</strong> ${this.escape(item.value)}</span>`).join('<span aria-hidden="true">|</span>');
    const contacts = [
      this.invoiceHeader?.emailId ? `Email: ${this.invoiceHeader.emailId}` : '',
      this.invoiceHeader?.website ? `Website: ${this.invoiceHeader.website}` : ''
    ].filter(Boolean).join(' | ');
    return `<section class="school-head">${logoHtml}<div class="school-info"><h1>${this.escape(schoolName)}</h1>${address ? `<p class="school-address"><strong>Address:</strong> ${this.escape(address)}</p>` : ''}${phone ? `<p class="school-phone"><strong>Phone:</strong> <span>${this.escape(phone)}</span></p>` : ''}${schoolIdentifiers ? `<p class="school-identifiers">${schoolIdentifiers}</p>` : ''}${contacts ? `<p class="school-contacts">${this.escape(contacts)}</p>` : ''}${thankYouNote ? `<p class="school-thanks">${this.escape(thankYouNote)}</p>` : ''}</div><aside class="school-values">Discipline<br>Education<br>Character<br>Bright Future</aside></section>`;
  }
  private studentDetailRows(student: any, result: any): string {
    const contactNo = student?.fatherMobileNo || student?.mobileNo || student?.contactNo;
    const fatherName = student?.fatherName ? `${student.fatherName}${contactNo ? ` (${contactNo})` : ''}` : '';
    const details = [
      ['Student Name', result.studentName || this.studentName(result.studentAcademicId)],
      ['Roll No.', result.rollNumber || this.studentRoll(result.studentAcademicId)],
      ['Class / Section', [student?.grade, student?.gradeSection].filter(Boolean).join(' - ') || student?.grade],
      ['Date of Birth', this.dateLabel(student?.dob)],
      ["Father's Name", fatherName],
      ["Mother's Name", student?.motherName],
      ['Address', [student?.currentAddress, student?.currentCity, student?.currentPin].filter(Boolean).join(', ')]
    ].filter(([, value]) => String(value ?? '').trim());
    return details.map(([label, value]) => `<tr><td class="label">${this.escape(label)}</td><td class="colon">:</td><td class="value">${this.escape(value)}</td></tr>`).join('');
  }
  private invoiceHeaderImage(value: any): string {
    const image = String(value || '').trim();
    if (!image) return '';
    if (/^(data:image\/|blob:|https?:)/i.test(image)) return image;
    if (image.length > 100 && /^[A-Za-z0-9+/=\r\n]+$/.test(image)) return `data:image/png;base64,${image}`;
    const loginUser = this.authentication.getLoginUser();
    return this.tenantMediaUrl.receiptPicture(loginUser?.service, this.invoiceHeader?.superadminId, image);
  }
  private studentImage(student: any): string {
    const image = String(student?.studentPicture || student?.profilePicture || '').trim();
    if (!image) return '';
    if (/^(data:image\/|blob:|https?:)/i.test(image)) return image;
    if (image.length > 100 && /^[A-Za-z0-9+/=\r\n]+$/.test(image)) return `data:image/png;base64,${image}`;
    const loginUser = this.authentication.getLoginUser();
    return this.tenantMediaUrl.studentPicture(loginUser?.service, student?.superadminId || loginUser?.superadminId, image);
  }
  private markSubjectLabel(mark: any): string { const s = this.schedule(mark.examScheduleId); const m = this.mapping(s?.examGradeSubjectId); return m ? `${this.grade(m.gradeId)?.gradeName || 'Grade ' + m.gradeId} - ${this.subject(m.subjectId)?.subjectName || 'Subject ' + m.subjectId}` : `Schedule #${mark.examScheduleId}`; }
  rankLabel(result: any): string {
    return String(result?.resultStatus || '').toUpperCase() === 'PASS' && Number(result?.studentRank) > 0
      ? String(result.studentRank) : '—';
  }
  private subjectResult(mark: any): string {
    if (String(mark?.attendanceStatus || '').toUpperCase() === 'ABSENT') return 'Absent';
    const passing = this.schedule(mark?.examScheduleId)?.passingMarks;
    if (mark?.marksObtained == null || passing == null) return '—';
    return Number(mark.marksObtained) < Number(passing) ? 'Fail' : 'Pass';
  }
  private subjectGrade(mark: any, maximumMarks: any): string {
    if (mark?.attendanceStatus === 'ABSENT') return 'AB';
    const max = Number(maximumMarks); const obtained = Number(mark?.marksObtained);
    if (!Number.isFinite(max) || max <= 0 || !Number.isFinite(obtained)) return '—';
    const percentage = (obtained / max) * 100;
    return percentage >= 91 ? 'A+' : percentage >= 81 ? 'A' : percentage >= 71 ? 'B+' : percentage >= 61 ? 'B' : percentage >= 51 ? 'C' : 'D';
  }
  private teacherRemark(result: any): string {
    if (result?.resultStatus === 'FAIL') return 'Needs focused practice and regular revision to improve performance.';
    const percentage = Number(result?.percentage);
    if (percentage >= 90) return 'Excellent performance. Keep up the outstanding work.';
    if (percentage >= 75) return 'Very good performance with consistent effort. Keep improving.';
    if (percentage >= 60) return 'Good performance. More regular practice can make it stronger.';
    return 'Satisfactory performance. Needs more attention and revision.';
  }
  private schedule(id: any): any { return this.schedules.find(x => Number(x.id) === Number(id)); }
  private mapping(id: any): any { return this.mappings.find(x => Number(x.id) === Number(id)); }
  private grade(id: any): any { return this.grades.find(x => Number(x.id) === Number(id)); }
  private subject(id: any): any { return this.subjects.find(x => Number(x.id) === Number(id)); }
  private dateLabel(v: any): string { return v ? String(v).slice(0, 10).split('-').reverse().join('-') : '—'; }
  private numberText(v: any): string { const n = Number(v); return Number.isFinite(n) ? n.toFixed(Number.isInteger(n) ? 0 : 2) : '—'; }
  private escape(v: any): string { return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[c] || c)); }
  private rows(r: any): any[] { const rows = r?.listPayload ?? r?.payload ?? r?.data; return Array.isArray(rows) ? rows : []; }
  private ok(r: any): boolean { return Number(r?.responseCode) === 200; }
  private applyPagination(): void { this.totalData = this.fullData.length; if (this.currentSkip >= this.totalData) this.currentSkip = 0; this.tableData = this.fullData.slice(this.currentSkip, this.currentSkip + this.pageSize); this.serialNumberArray = this.tableData.map((_, i) => this.currentSkip + i + 1); this.pagination.calculatePageSize.next({ totalData: this.totalData, pageSize: this.pageSize, tableData: this.tableData, serialNumberArray: this.serialNumberArray }); }
  private toast(summary: string, detail: string, severity: 'success' | 'error'): void { this.messages.add({ summary, detail, severity }); }
}
