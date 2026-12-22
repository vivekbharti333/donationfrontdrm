import { Component, OnDestroy, TemplateRef } from '@angular/core';
import { FormGroup, FormBuilder, Validators, AbstractControl, FormControl } from '@angular/forms';
import { Sort } from '@angular/material/sort';
import { MatTableDataSource } from '@angular/material/table';
import { Router } from '@angular/router';
import { ReceiptHeaderListService } from '../../../receipt-management/receipt-header-list/receipt-header-list.service';
import { ProgramService } from '../../program/program/program.service';
import { CurrencyService } from '../../../currency-management/currency/currency.service';
import { PaymentModeService } from '../../../payment-mode-management/payment-mode/payment-mode.service';
import { UserManagementService } from '../../../user-management/user-management.service';
import {
  DataService,
  pageSelection,
  apiResultFormat,
  SidebarService,
} from 'src/app/core/core.index';
import { routes } from 'src/app/core/helpers/routes';
import { users } from 'src/app/shared/model/page.model';
import { PaginationService, tablePageSize } from 'src/app/shared/shared.index';
import Swal from 'sweetalert2';
import { DonationManagementService } from '../../donation-management.service';
import { MessageService } from 'primeng/api';
import { ToastModule } from 'primeng/toast';
import { MatDialog } from '@angular/material/dialog';
import { Constant } from 'src/app/core/constant/constants';
import { DonationDetails, DonationListForExcel } from '../../../interface/donation-management';
import { AuthenticationService } from 'src/app/auth/authentication.service';
import { CustomPaginationComponent } from 'src/app/shared/custom-pagination/custom-pagination.component';

import * as fileSaver from 'file-saver';
import * as XLSX from 'xlsx-js-style'
// import * as XLSX from 'xlsx';
declare var $: any;
import { DatePipe } from '@angular/common';
import { defaultIfEmpty, finalize, Subscription } from 'rxjs';

interface data {
  value: string;
  name: string;
}

@Component({
  selector: 'app-all-donation-list',
  templateUrl: './all-donation-list.component.html',
  styleUrl: './all-donation-list.component.scss'
})
export class AllDonationListComponent implements OnDestroy {

  lastPageState: pageSelection = { skip: 0, limit: 10 };

  donationList: DonationListForExcel[] = []; // Use the defined interface
  datePipe = new DatePipe('en-US'); // Inject the DatePipe

  public fullData: DonationDetails[] = [];
  private activeData: DonationDetails[] = [];
  private paginationSubscription?: Subscription;
  private listRequest?: Subscription;
  private readonly reportRequests = new Subscription();
  readonly downloading = { pdf: false, xlsx: false };
  public showCustomFilter: boolean = false;
  public isLoading = false;


  public donationUpdateDialog: any;
  public editDonationForm!: FormGroup;
  public displayStyle = "none";
  public cancelDisplayStyle = "none"
  public selectedLoginId: string | null = null;
  public donationReceiptId: any;
  public userList: any

  public tabName: any;

  public loginUser: any;
  public isMainAdmin: boolean = false;
  public isSuperadmin: boolean = false;
  public isAdmin: boolean = false;
  public isTeamLeader: boolean = false;
  public isDonationExecutive: boolean = false;
  public showExcelReport: boolean = false;
  public teamLeaderList: any;

  public showCurrencyBox: boolean = false;
  public currencyList: any;
  public fundRisingOffcerList: any;
  public invoiceTypeList: any;
  public invoiceType: any;
  public paymentModeList: any;
  public donationTypeList: any;
  public programNames: string = '';
  public selectedProgramAmount: number | null = null;

  public currentMonthName!: string;
  activeTab: string = 'TODAY';
  firstDate: any;
  lastDate: any

  POSTS: any;
  page: number = 1;
  count: number = 0;
  tableSize: number = 10;
  tableSizes: any = [3, 6, 9, 12];
  filteredDonations: any[] = []; // Filtered data
  searchTerm: string = '';


  // pagination variables
  public routes = routes;
  public tableData: Array<any> = [];
  public pageSize = 10;
  public serialNumberArray: Array<number> = [];
  public totalData = 0;
  showFilter = false;
  dataSource!: MatTableDataSource<DonationDetails>;
  public searchDataValue = '';
  //** / pagination variables


  public lastIndex = 0;
  // public totalData = 0;
  public skip = 0;
  public limit: number = this.pageSize;
  public pageIndex = 0;
  // public serialNumberArray: Array<number> = [];
  public currentPage = 1;
  public pageNumberArray: Array<number> = [];
  public pageSelection: Array<pageSelection> = [];
  public totalPages = 0;


  constructor(
    private data: DataService,
    private pagination: PaginationService,
    // private customPaginationComponent: CustomPaginationComponent,
    private router: Router,
    private fb: FormBuilder,
    private sidebar: SidebarService,
    private messageService: MessageService,
    private receiptHeaderListService: ReceiptHeaderListService,
    private programManagementService: ProgramService,
    private currencyService: CurrencyService,
    private paymentModeService: PaymentModeService,
    private donationManagementService: DonationManagementService,
    private userManagementService: UserManagementService,
    private dialog: MatDialog,
    private authenticationService: AuthenticationService,
  ) {
    this.loginUser = this.authenticationService.getLoginUser();
  }

  ngOnInit() {
    this.createForms();
    this.getUserList();
    this.getTeamleaderList();
    this.getDonationList('TODAY');
    this.getInvoiceTypeList();
    this.getDonationTypeList();
    this.getCurrencyDetailBySuperadmin();
    this.getPaymentModeList();
    this.getFundrisingOfficerByTeamLeaderId();
    this.checkRoleType();

    const currentDate = new Date();
    const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    this.currentMonthName = months[currentDate.getMonth()];


   // pagination
  this.paginationSubscription = this.pagination.tablePageSize.subscribe((res: tablePageSize) => {
    if (!this.activeData) return;

    this.pageSize = res.pageSize;

    this.prepareTableData(this.activeData, {
      skip: res.skip,
      limit: res.limit
    });
  });


  }

  ngOnDestroy(): void {
    this.paginationSubscription?.unsubscribe();
    this.listRequest?.unsubscribe();
    this.reportRequests.unsubscribe();
  }


  createForms() {
    this.editDonationForm = this.fb.group({
      id: [''],
      invoiceHeaderDetailsId: [''],
      invoiceHeaderName: [''],
      createdBy: [''],
      donorName: ['', [Validators.required, Validators.pattern("[0-9A-Za-z ]{3,150}")]],
      mobileNumber: ['', [Validators.required, Validators.pattern('^[0-9]*$')]],
      emailId: ['', Validators.email],
      address: [''],
      panNumber: ['', Validators.pattern('[0-9A-Za-z ]{3,150}')],
      programName: ['', [Validators.required, Validators.pattern("[0-9A-Za-z ]{3,150}")]],
      amount: ['', [Validators.required, Validators.pattern('^[0-9]*$')]],
      currency: [''],
      currencyCode: [''],
      transactionId: ['', Validators.pattern('[0-9A-Za-z ]{3,150}')],
      paymentMode: ['', [Validators.required, Validators.pattern("[0-9A-Za-z ]{3,150}")]],
      notes: ['']
    });
  }

  checkRoleType() {
    if (this.loginUser['roleType'] == Constant.mainAdmin) {
      this.isMainAdmin = true;
    } else if (this.loginUser['roleType'] == Constant.superAdmin) {
      this.isSuperadmin = true;
      this.isAdmin = true;
    } else if (this.loginUser['roleType'] == Constant.admin) {
      this.isAdmin = true;
      this.isSuperadmin = true;
    } else if (this.loginUser['roleType'] == Constant.teamLeader) {
      this.isTeamLeader = true;
      this.isSuperadmin = true;
    } else if (this.loginUser['roleType'] == Constant.donorExecutive) {
      this.isDonationExecutive = true;
    }
  }

  public getUserList() {
    this.userManagementService.getUserDetailsList()
      .subscribe({
        next: (response: any) => {
          if (response['responseCode'] == '200') {
            this.userList = JSON.parse(JSON.stringify(response['listPayload']));
          } else {
          }
        },
      });
  }

  public getTeamleaderList() {
    this.userManagementService.getTeamleaderList()
      .subscribe({
        next: (response: any) => {
          if (response['responseCode'] == '200') {
            this.teamLeaderList = JSON.parse(JSON.stringify(response['listPayload']));
          } else {
          }
        },
      }); 
  }


  getDonationListByUser(event: any): void {
  }

  downloadInvoice(receiptNo: string) {
    window.open(Constant.Site_Url + "donationinvoice/" + receiptNo, '_blank');
    // window.open(Constant.Site_Url + "download-donation-receipt/" + receiptNo, '_blank');
  }


  public getDonationList(tabName: string): void {
  this.listRequest?.unsubscribe();
  this.activeTab = tabName;
  this.showCustomFilter = false;
  this.tabName = tabName;

  // 🔥 CLEAR OLD DATA BEFORE API CALL
  this.tableData = [];
  this.fullData = [];
  this.activeData = [];
  this.serialNumberArray = [];
  this.totalData = 0;
  this.showExcelReport = false;
  this.dataSource = new MatTableDataSource<DonationDetails>([]);

  // 🔥 Reset pagination to page 1
  this.pagination.tablePageSize.next({
    skip: 0,
    limit: this.pageSize,
    pageSize: this.pageSize
  });

  // 🔥 API CALL
  this.isLoading = true;
  this.listRequest = this.donationManagementService.getDonationList(tabName)
    .subscribe((apiRes: any) => {

      // Assign new data
      this.isLoading = false;
      this.fullData = apiRes.listPayload || [];
      this.activeData = this.fullData;
      this.totalData = this.activeData.length;
      this.showExcelReport = this.totalData > 0;

      // Load page 1 immediately
      this.prepareTableData(this.activeData, {
        skip: 0,
        limit: this.pageSize
      });
    }, () => {
      this.isLoading = false;
      this.showError('Unable to load donations. Please try again.');
    });
}


  dataTableClear(){
    this.listRequest?.unsubscribe();
    this.isLoading = false;
    this.activeTab = 'CUSTOM';
    this.showCustomFilter = true;
    this.showExcelReport = false;
    this.tableData = [];
    this.activeData = [];
    this.pageSize = 10;
    this.serialNumberArray= [];
    this.totalData = 0;
    this.showFilter = false;
    
  }
  
 getDonationListByDate(firstDate: any, lastDate: any): void {

  if (!firstDate || !lastDate) {
    this.showError('Please select both From and To dates.');
    return;
  }
  if (firstDate > lastDate) {
    this.showError('The From date cannot be later than the To date.');
    return;
  }

  // 🔥 CLEAR DATA BEFORE API CALL
  this.showExcelReport = false;
  this.activeTab = 'CUSTOM';
  this.donationList = [];
  this.firstDate = firstDate;
  this.lastDate = lastDate;

  this.tableData = [];
  this.fullData = [];
  this.activeData = [];
  this.serialNumberArray = [];
  this.totalData = 0;
  this.dataSource = new MatTableDataSource<DonationDetails>([]); // empty table

  // 🔥 Reset pagination to page 1
  this.pagination.tablePageSize.next({
    skip: 0,
    limit: this.pageSize,
    pageSize: this.pageSize
  });

  // 🔥 API CALL
  this.isLoading = true;
  this.listRequest?.unsubscribe();
  this.listRequest = this.donationManagementService.getDonationListByDate(firstDate, lastDate)
    .subscribe((apiRes: any) => {

      this.isLoading = false;
      this.fullData = apiRes.listPayload || [];
      this.activeData = this.fullData;
      this.totalData = this.activeData.length;

      this.showExcelReport = this.totalData > 0;

      // 🚀 Load first page
      this.prepareTableData(this.activeData, {
        skip: 0,
        limit: this.pageSize
      });
    }, () => {
      this.isLoading = false;
      this.showError('Unable to load the custom donation report.');
    });
}


  downloadDonationReport(format: 'pdf' | 'xlsx'): void {
    if (this.downloading[format] || this.isLoading || !this.showCustomFilter || !this.showExcelReport || !this.totalData) return;
    const { firstDate, lastDate } = this;
    if (!firstDate || !lastDate || firstDate > lastDate) return;

    const excel = format === 'xlsx';
    const mime = excel ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'application/pdf';
    const failed = `Unable to download the ${excel ? 'Excel' : 'PDF'} report. Please try again.`;
    const request = excel
      ? this.donationManagementService.downloadDonationReportExcel(firstDate, lastDate)
      : this.donationManagementService.downloadDonationReportPdf(firstDate, lastDate);
    this.downloading[format] = true;
    this.reportRequests.add(request.pipe(
      defaultIfEmpty(null),
      finalize(() => this.downloading[format] = false)
    ).subscribe({
      next: file => {
        if (!file?.size || file.type.split(';')[0] !== mime) {
          this.showError(failed);
          return;
        }
        fileSaver.saveAs(file, `donations-${firstDate}-to-${lastDate}.${format}`);
      },
      error: error => this.showError(error.status === 403
        ? 'You do not have permission to download this report.' : failed)
    }));
  }

  private prepareTableData(apiRes: DonationDetails[], pageOption: pageSelection): void {
  const start = pageOption.skip;
  const end = pageOption.limit;

  this.dataSource = new MatTableDataSource<DonationDetails>([]);

  // Slice data for current page
  this.tableData = apiRes.slice(start, end);

  // Serial numbers (1-based)
  this.serialNumberArray = this.tableData.map((_, i) => start + i + 1);

  // Material table
  this.dataSource = new MatTableDataSource<DonationDetails>(this.tableData);

  // Notify pagination service
  this.pagination.calculatePageSize.next({
    totalData: this.totalData,
    pageSize: this.pageSize,
    tableData: this.tableData,
    serialNumberArray: this.serialNumberArray,
  });
}




  public sortData(sort: Sort) {
    const data = this.tableData.slice();
    if (!sort.active || sort.direction === '') {
      this.tableData = data;
    } else {
      this.tableData = data.sort((a, b) => {
        const aValue = (a as never)[sort.active];
        const bValue = (b as never)[sort.active];
        return (aValue < bValue ? -1 : 1) * (sort.direction === 'asc' ? 1 : -1);
      });
    }
  }


  public searchData(value: string): void {
  const searchTerm = value.trim().toLowerCase();

  if (searchTerm) {
    // Filter data
    const filteredData = this.fullData.filter((donation: DonationDetails) =>
      Object.values(donation).some((field: any) =>
        String(field).toLowerCase().includes(searchTerm)
      )
    );

    this.activeData = filteredData;
    this.totalData = this.activeData.length;

    // Always reset to page 1
    this.prepareTableData(this.activeData, { skip: 0, limit: this.pageSize });
    this.pagination.tablePageSize.next({ skip: 0, limit: this.pageSize, pageSize: this.pageSize });
  } else {
    // Search cleared → reset table & page to page 1
    this.activeData = this.fullData;
    this.totalData = this.activeData.length;

    this.prepareTableData(this.activeData, { skip: 0, limit: this.pageSize });

    // Reset pagination to page 1
    this.pagination.tablePageSize.next({
      skip: 0,
      limit: this.pageSize,
      pageSize: this.pageSize
    });
  }
}





  isCollapsed: boolean = false;
  toggleCollapse() {
    this.sidebar.toggleCollapse();
    this.isCollapsed = !this.isCollapsed;
  }
  public filter = false;
  openFilter() {
    this.filter = !this.filter;
  }

  handleMobileReportChange(event: any) {
  const value = event.target.value;

  if (value === 'CUSTOM') {
    this.dataTableClear();
  } else {
    this.getDonationList(value);
  }
}


shareOnWhatsApp(receiptNumber: string, mobileNumber: string) {

  if (!mobileNumber) {
    alert('Donor mobile number not available');
    return;
  }

  // WhatsApp requires country code (India = 91)
  let formattedNumber = mobileNumber.replace(/\D/g, '');

  if (!formattedNumber.startsWith('91')) {
    formattedNumber = '91' + formattedNumber;
  }

  const receiptUrl =
    `${window.location.origin}${window.location.pathname}#/thank-you/receipt?receiptNo=${encodeURIComponent(receiptNumber)}`;

  const message =
`Thank you for your kind donation 🙏

Please click the link below to download your donation receipt:
${receiptUrl}`;

  const whatsappUrl =
    `https://wa.me/${formattedNumber}?text=${encodeURIComponent(message)}`;

  window.open(whatsappUrl, '_blank');
}




  openEditModal(templateRef: TemplateRef<any>, rowData: any) {
    this.editDonationForm.patchValue({
      id: rowData['id'],
      invoiceHeaderDetailsId: rowData['invoiceHeaderDetailsId'],
      invoiceHeaderName: rowData['invoiceHeaderName'],
      createdBy: rowData['createdBy'],
      donorName: rowData['donorName'],
      mobileNumber: rowData['mobileNumber'],
      emailId: rowData['emailId'],
      address: rowData['address'],
      panNumber: rowData['panNumber'],
      programName: rowData['programName'],
      amount: rowData['amount'],
      currency: rowData['currency'],
      currencyCode: rowData['currencyCode'],
      transactionId: rowData['transactionId'],
      paymentMode: rowData['paymentMode'],
      notes: rowData['notes'],
    });


    this.donationUpdateDialog = this.dialog.open(templateRef, {
      width: '1400px', // Set your desired width
      // height: '600px', // Set your desired height
      disableClose: true, // Optional: prevent closing by clicking outside
      panelClass: 'custom-modal', // Optional: add custom class for additional styling
    });

  }

  public getInvoiceTypeList() {
    this.receiptHeaderListService.getInvoiceHeaderList()
      .subscribe({
        next: (response: any) => {
          if (response['responseCode'] == '200') {
            this.invoiceTypeList = JSON.parse(JSON.stringify(response['listPayload']));
          } else {

          }
        },
        // error: (error: any) => this.toastr.error('Server Error', '500'),
      });
  }

  public getDonationTypeList() {
    this.programManagementService.getDonationTypeList()
      .subscribe({
        next: (response: any) => {
          if (response['responseCode'] == '200') {
            this.donationTypeList = JSON.parse(JSON.stringify(response['listPayload']));
            this.programNames = this.donationTypeList.map((item: any) => item.programName).join(', ');

          } else {
            //  this.toastr.error(response['responseMessage'], response['responseCode']);
          }
        },
        //error: (error: any) => this.toastr.error('Server Error', '500'),
      });
  }

  onProgramSelect(program: any) {
    this.selectedProgramAmount = program['programAmount'];
  }

  public getCurrencyDetailBySuperadmin() {
    this.currencyService.getCurrencyDetailBySuperadmin()
      .subscribe({
        next: (response: any) => {
          if (response['responseCode'] == '200') {
            this.currencyList = JSON.parse(JSON.stringify(response['listPayload']));

            if (this.currencyList.length > 1) {
              this.showCurrencyBox = true;

            }
            if (this.currencyList.length) {
              this.editDonationForm.controls['currencyCode'].setValue(this.currencyList[0].currencyCode);
            }
          } else {
          }
        },
      });
  }

  setCurrency(rawData: any) {
    const selectedCurrency = rawData['unicode'];
    console.log('Selected Currency:', rawData.currencyCode, selectedCurrency);
  }

  public getPaymentModeList() {
    this.paymentModeService.getPaymentModeList()
      .subscribe({
        next: (response: any) => {
          if (response['responseCode'] == '200') {
            this.paymentModeList = JSON.parse(JSON.stringify(response['listPayload']));
          } else {
          }
        },
        // error: (error: any) => this.toastr.error('Server Error', '500'),
      });
  }

  public getFundrisingOfficerByTeamLeaderId() {
    this.donationManagementService.getFundrisingOfficerByTeamLeaderId()
      .subscribe({
        next: (response: any) => {
          if (response['responseCode'] == '200') {
            this.fundRisingOffcerList = JSON.parse(JSON.stringify(response['listPayload']));
          } else {
            //this.toastr.error(response['responseMessage'], response['responseCode']);
          }
        },
        // error: (error: any) => this.toastr.error('Server Error', '500'),
      });
  }

  updateDonationStatus(rawData:any) {
    this.isLoading = true;
    this.donationManagementService.updateDonationStatus(rawData)
      .subscribe({
        next: (response: any) => {
          this.isLoading = false;
          if (response['responseCode'] == '200') {
            if (response['payload']['respCode'] == '200') {

              this.editDonationForm.reset();
              this.getDonationList(this.tabName);
              this.donationUpdateDialog?.close();

              this.messageService.add({
                summary: response['payload']['respCode'],
                detail: response['payload']['respMesg'],
                styleClass: 'success-background-popover',
              });

            } else {
              this.messageService.add({
                summary: response['payload']['respCode'],
                detail: response['payload']['respMesg'],
                styleClass: 'danger-background-popover',
              });
            }
          } else {
            this.messageService.add({
              summary: response['responseCode'],
              detail: response['responseMessage'],
              styleClass: 'danger-light-popover',
            });
          }
        },
        error: () => {
          this.isLoading = false;
          this.showError('The donation status could not be updated. Please try again.');
        }
      });
  }


  updateDonationDetails() {
    if (this.editDonationForm.invalid) {
      this.editDonationForm.markAllAsTouched();
      this.showError('Please correct the invalid receipt details before updating.');
      return;
    }

    this.isLoading = true;
    this.donationManagementService.updateDonationDetails(this.editDonationForm.value)
      .subscribe({
        next: (response: any) => {
          this.isLoading = false;
          if (response['responseCode'] == '200') {
            if (response['payload']['respCode'] == '200') {

              this.editDonationForm.reset();
              this.getDonationList(this.tabName);
              this.donationUpdateDialog?.close();

              this.messageService.add({
                summary: response['payload']['respCode'],
                detail: response['payload']['respMesg'],
                styleClass: 'success-background-popover',
              });

            } else {
              this.messageService.add({
                summary: response['payload']['respCode'],
                detail: response['payload']['respMesg'],
                styleClass: 'danger-background-popover',
              });
            }
          } else {
            this.messageService.add({
              summary: response['responseCode'],
              detail: response['responseMessage'],
              styleClass: 'danger-light-popover',
            });
          }
        },
        error: () => {
          this.isLoading = false;
          this.showError('The donation receipt could not be updated. Please try again.');
        }
      });
  }

  private showError(detail: string): void {
    this.messageService.add({ severity: 'error', summary: 'Unable to continue', detail });
  }



  // exportAsExcelFile(): void {
  //   let filteredArrayList: any[] = [];

  //   this.fullData.forEach((element: DonationDetails) => { // Explicitly type 'element'
  //     let createdAt = this.datePipe.transform(element.createdAt, 'dd-MM-yyyy');

  //     let data: any = {
  //       'Donor Name': element.donorName,
  //       'Mobile Number': element.mobileNumber,
  //       'Email ID': element.emailId,
  //       'Pan Number': element.panNumber,
  //       'Address': element.address,
  //       'Donation For': element.programName,
  //       'Currency': element.currencyCode,
  //       'Amount': element.amount,
  //       'Transaction ID': element.transactionId,
  //       'Payment Mode': element.paymentMode,
  //       'Receipt': element.receiptNumber,
  //       'Invoice Number': element.invoiceNumber,
  //       'Received By': element.createdbyName,
  //       'Team Leader ID': element.teamLeaderId,
  //       'Invoice For': element.invoiceHeaderName,
  //       'Super Admin ID': element.superadminId,
  //       'Donation Date': createdAt,
  //     };

  //     filteredArrayList.push(data);
  //   });

  //   const worksheet: XLSX.WorkSheet = XLSX.utils.json_to_sheet(filteredArrayList);
  //   const workbook: XLSX.WorkBook = { Sheets: { data: worksheet }, SheetNames: ['data'] };
  //   const excelBuffer: any = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  //   const EXCEL_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;charset=UTF-8';
  //   const blob: Blob = new Blob([excelBuffer], { type: EXCEL_TYPE });
  //   fileSaver.saveAs(blob, 'Donation Report.xlsx');
  // }



  exportAsExcelFile(): void {
  let filteredArrayList: any[] = [];

  this.fullData.forEach((element: DonationDetails, index: number) => {
  let createdAt = this.datePipe.transform(element.createdAt, 'dd-MM-yyyy | HH:mm:ss');

    filteredArrayList.push({
      'Serial No.': index + 1,
      'Donor Name': element.donorName,
      'Mobile Number': element.mobileNumber,
      'Email ID': element.emailId,
      'Pan Number': element.panNumber,
      'Address': element.address,
      'Donation For': element.programName,
      'Currency': element.currencyCode,
      'Amount': element.amount,
      'Transaction ID': element.transactionId,
      'Payment Mode': element.paymentMode,
      'Receipt': element.receiptNumber,
      'Invoice Number': element.invoiceNumber,
      'Received By': element.createdbyName,
      'Team Leader ID': element.teamLeaderId,
      'Invoice For': element.invoiceHeaderName,
      'Super Admin ID': element.superadminId,
      'Donation Date': createdAt,
    });
  });

  const worksheet: any = {};

  // ----------- 🎨 HEADING ROWS (Clean + no green) ----------------

  // Title row
  worksheet["A1"] = {
    v: "Donation Report",
    t: "s",
    s: {
      font: { bold: true, sz: 25, color: { rgb: "000000" } },
      alignment: { horizontal: "center", vertical: "center" }
    }
  };

  // --- Current Date ---
  const today = new Date();
  const todayStr = this.datePipe.transform(today, "dd/MM/yyyy");

  worksheet["A2"] = {
    v: `Downloaded Date: ${todayStr}`,
    t: "s",
    s: {
      font: { bold: true, sz: 12 },
      alignment: { horizontal: "left" }
    }
  };

  // Merge heading rows
  worksheet["!merges"] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 17 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 17 } }
  ];

  // Add data starting at row 5
  const dataSheet = XLSX.utils.json_to_sheet([]);
  XLSX.utils.sheet_add_json(dataSheet, filteredArrayList, { origin: "A5", skipHeader: false });

  Object.assign(worksheet, dataSheet);

  // --------- 🎨 STYLE HEADER ROW (Row 5) - Light Orange -----------

  const headerRange = XLSX.utils.decode_range(worksheet['!ref']);

  for (let C = headerRange.s.c; C <= headerRange.e.c; C++) {
    const cellAddr = XLSX.utils.encode_cell({ r: 4, c: C });

    if (worksheet[cellAddr]) {
      worksheet[cellAddr].s = {
        fill: { fgColor: { rgb: "FFB74D" } }, // ⭐ Light Orange (#FFB74D)
        font: { bold: true, color: { rgb: "000000" }, sz: 12 },
        alignment: { horizontal: "center", vertical: "center" },
        border: {
          top: { style: "thin", color: { rgb: "000000" } },
          bottom: { style: "thin", color: { rgb: "000000" } },
          left: { style: "thin", color: { rgb: "000000" } },
          right: { style: "thin", color: { rgb: "000000" } }
        }
      };
    }
  }

  // Auto column widths
  worksheet["!cols"] = Object.keys(filteredArrayList[0]).map(k => ({ wch: k.length + 3 }));

  const workbook: XLSX.WorkBook = {
    Sheets: { "Donation Report": worksheet },
    SheetNames: ["Donation Report"]
  };

  const buffer: any = XLSX.write(workbook, { bookType: "xlsx", type: "array", cellStyles: true });

  fileSaver.saveAs(
    new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    "Donation_Report.xlsx"
  );
}
}
