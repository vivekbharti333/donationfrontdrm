import { AuthenticationService } from 'src/app/auth/authentication.service';
import { assignablePayrollPermissions } from '../user-service-permissions';
import { parsePermissions } from 'src/app/core/helpers/dashboard-permissions';
import { Component, ElementRef, ViewChild } from '@angular/core';
import { Sort } from '@angular/material/sort';
import { MatTableDataSource } from '@angular/material/table';
import { Router } from '@angular/router';
import {
  DataService,
  pageSelection,
  apiResultFormat,
  routes,
} from 'src/app/core/core.index';
import { MessageService } from 'primeng/api';
import { SidebarService } from 'src/app/core/service/sidebar/sidebar.service';
import { rolesPermissions } from 'src/app/shared/model/page.model';
import { PaginationService, tablePageSize } from 'src/app/shared/shared.index';
import Swal from 'sweetalert2';
import { UserManagementService } from '../user-management.service';
import { FormGroup, FormArray, FormBuilder, Validators} from '@angular/forms';
import { Constant } from 'src/app/core/constant/constants';

interface data {
  value: string;
}

@Component({
  selector: 'app-roles-permissions',
  templateUrl: './roles-permissions.component.html',
  styleUrl: './roles-permissions.component.scss',
})
export class RolesPermissionsComponent {

  @ViewChild('selectedCardContainer') selectedCardContainer?: ElementRef<HTMLElement>;

  public selectedOperation: 'password' | 'teamLeader' | 'role' | 'payroll' | null = null;
  public activeAction: 'password' | 'teamLeader' | 'role' | 'payroll' | null = null;
  readonly payrollPermissions: ReturnType<typeof assignablePayrollPermissions>;
  public payrollForm!: FormGroup;
  public showPassword = false;

  public changePasswordBtnMessage ="Save password";
  public changePasswordBtn: boolean = false;
  public changeUserPasswordForm!: FormGroup;
  public changeRoleBtnMessage = "Save role";
  public changeUserRoleBtn: boolean = false;
  public changeUserRoleForm!: FormGroup;
  public changeTeamLeaderBtnMessage = "Save assignment";
  public changeTeamLeaderBtn: boolean = false;
  public changeTeamLeaderForm!: FormGroup;
  public isLoading = false;
  public loginUser: any;
  private userOptions(users: any[]) {
    return (users ?? []).map(user => ({
      ...user,
      displayName: [...[user.firstName, user.lastName].filter(Boolean), '(' + user.loginId + ')'].join(' '),
    }));
  }

  public userList: any;
  public teamLeaderList: any;
  public userRoleList: any;

  initChecked = false;
  public routes = routes;
  isCollapsed: boolean = false;
  toggleCollapse() {
    this.sidebar.toggleCollapse();
    this.isCollapsed = !this.isCollapsed;
  }

  public selectedValue1 = '';
  public selectedValue2 = '';

  selectedList1: data[] = [
    { value: 'Sort by Date' },
    { value: 'Newest' },
    { value: 'Oldest' },
  ];
  selectedList2: data[] = [
    { value: 'Choose Role' },
    { value: 'Admin' },
    { value: 'Shop Owner' },
  ];
  // pagination variables
  public tableData: Array<rolesPermissions> = [];
  public pageSize = 10;
  public serialNumberArray: Array<number> = [];
  public totalData = 0;
  showFilter = false;
  dataSource!: MatTableDataSource<rolesPermissions>;
  public searchDataValue = '';
  //** / pagination variables

  constructor(
    authentication: AuthenticationService,
    private data: DataService,
    private pagination: PaginationService,
    private router: Router,
    private sidebar: SidebarService,
    private fb: FormBuilder,
    private messageService: MessageService,
    private userManagementService: UserManagementService
  ) {
    this.payrollPermissions = assignablePayrollPermissions(authentication.getLoginUser()?.roleType === Constant.mainAdmin);
    this.data.getDataTable().subscribe((apiRes: apiResultFormat) => {
      this.totalData = apiRes.totalData;
      this.pagination.tablePageSize.subscribe((res: tablePageSize) => {
        if (this.router.url == this.routes.rolesPermission) {
          this.getTableData({ skip: res.skip, limit: this.totalData  });
          this.pageSize = res.pageSize;
        }
      });
    });
  }

  private getTableData(pageOption: pageSelection): void {
    this.data.getRolesPermissions().subscribe((apiRes: apiResultFormat) => {
      this.tableData = [];
      this.serialNumberArray = [];
      this.totalData = apiRes.totalData;
      apiRes.data.map((res: rolesPermissions, index: number) => {
        const serialNumber = index + 1;
        if (index >= pageOption.skip && serialNumber <= pageOption.limit) {
          res.sNo = serialNumber;
          this.tableData.push(res);
          this.serialNumberArray.push(serialNumber);
        }
      });
      this.dataSource = new MatTableDataSource<rolesPermissions>(
        this.tableData
      );
      this.pagination.calculatePageSize.next({
        totalData: this.totalData,
        pageSize: this.pageSize,
        tableData: this.tableData,
        serialNumberArray: this.serialNumberArray,
      });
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
    this.dataSource.filter = value.trim().toLowerCase();
    this.tableData = this.dataSource.filteredData;
  }

  confirmColor() {
    const swalWithBootstrapButtons = Swal.mixin({
      customClass: {
        confirmButton: ' btn btn-success',
        cancelButton: 'me-2 btn btn-danger',
      },
      buttonsStyling: false,
    });

    swalWithBootstrapButtons
      .fire({
        title: 'Are you sure?',
        text: "You won't be able to revert this!",
        confirmButtonText: 'Yes, delete it!',
        showCancelButton: true,
        cancelButtonText: 'Cancel',
        reverseButtons: true,
      })
      .then((result) => {
        if (result.isConfirmed) {
          swalWithBootstrapButtons.fire(
            'Deleted!',
            'Your file has been deleted.',
            'success'
          );
        } else if (result.dismiss === Swal.DismissReason.cancel) {
          swalWithBootstrapButtons.fire(
            'Cancelled',
            'Your imaginary file is safe :)',
            'error'
          );
        }
      });
  }
  public filter = false;
  openFilter() {
    this.filter = !this.filter;
  }
  selectAll(initChecked: boolean) {
    if (!initChecked) {
      this.tableData.forEach((f) => {
        f.isSelected = true;
      });
    } else {
      this.tableData.forEach((f) => {
        f.isSelected = false;
      });
    }
  }

  ngOnInit() {
    this.createForms();
    this.getUserDetailsList();
    this.getTeamleaderList();
    this.getRoleType();
  }

  getRoleType(){
    this.userRoleList = [{value: Constant.admin, name: 'Admin'}, {value:Constant.teamLeader, name: 'Team Leader'}, { value: Constant.fundraisingOfficer, name: 'Fundrising Officer'}, { value: Constant.donorExecutive, name: 'Donation Executive'}];

  }

  createForms() {
    this.payrollForm = this.fb.group({
      loginId: ['', Validators.required],
      permissions: [[]],
    });
    this.changeUserPasswordForm = this.fb.group({
      loginId: ['', Validators.required],
      password: ['', Validators.required]
    });
    this.changeUserRoleForm = this.fb.group({
      loginId: ['', Validators.required],
      roleType: ['', Validators.required],
    });
    this.changeTeamLeaderForm = this.fb.group({
      loginId: ['', Validators.required],
      teamLeaderId: ['', Validators.required],
    });
  }

  public getUserDetailsList() {
    this.userManagementService.getUserDetailsList()
      .subscribe({
        next: (response: any) => {
         
          if (response['responseCode'] == '200') {
            this.userList = this.userOptions(response.listPayload);
            
          } else {
           
          }
         
        },
        // error: (error: any) => this.toastr.error('Server Error', '500'),
      });
  }

  public getTeamleaderList() {
    this.userManagementService.getTeamleaderList()
      .subscribe({
        next: (response: any) => {
          if (response['responseCode'] == '200') {
            this.teamLeaderList = this.userOptions(response.listPayload);
          } else {
          }
        },
        // error: (error: any) => this.toastr.error('Server Error', '500'),
      });
  }

  // public getFundrisingOfficersList() {
  //   this.userManagementService.getFundrisingOfficersList()
  //     .subscribe({
  //       next: (response: any) => {
  //         if (response['responseCode'] == '200') {
  //           this.teamLeaderList = JSON.parse(JSON.stringify(response['listPayload']));
  //           console.log(this.teamLeaderList)
  //         } else {
  //         }
  //       },
  //       error: (error: any) => this.toastr.error('Server Error', '500'),
  //     });
  // }

  

  public changePassword(){
      if (this.changeUserPasswordForm.invalid || this.activeAction) return;
      this.activeAction = 'password';
      this.isLoading = true;
      this.changePasswordBtnMessage = "Updating..."
      this.changePasswordBtn = true;
      this.userManagementService.changeUserPassword(this.changeUserPasswordForm.value)
        .subscribe({
          next: (response: any) => {
            if (response['responseCode'] == '200') {
              if (response['payload']['respCode'] == '200') {
                
                this.messageService.add({ severity: 'success', summary: 'Success', detail: response.payload.respMesg });

                this.changeUserPasswordForm.reset();
                this.changePasswordBtnMessage = "Submit"
                this.changePasswordBtn = false;
                this.isLoading = false;
              } else {
                      this.messageService.add({
                      summary: response['payload']['respCode'],
                      detail: response['payload']['respMesg'],
                      styleClass: 'danger-light-popover',
                    });
                // this.toastr.error(response['payload']['respMesg'], response['payload']['respCode']);
                this.isLoading = false;
                this.changePasswordBtnMessage = "Submit"
                this.changePasswordBtn = false;
                
              }
            } else {
              // this.toastr.error(response['responseMessage'], response['responseCode']);
              this.isLoading = false;
              this.changePasswordBtnMessage = "Submit"
                this.changePasswordBtn = false;
            }
          },
          error: () => this.finishAction('password'),
          complete: () => this.finishAction('password'),
        });
  }

  public changeTeamLeader(){
    if (this.changeTeamLeaderForm.invalid || this.activeAction) return;
    this.activeAction = 'teamLeader';
    this.isLoading = true;
    this.changeTeamLeaderBtnMessage= "Updating..."
    this.changeTeamLeaderBtn = true;
    this.userManagementService.changeTeamLeader(this.changeTeamLeaderForm.value)
      .subscribe({
        next: (response: any) => {
          if (response['responseCode'] == '200') {
            if (response['payload']['respCode'] == '200') {

              this.messageService.add({ severity: 'success', summary: 'Success', detail: response.payload.respMesg });

              this.changeTeamLeaderForm.reset();
              this.changeTeamLeaderBtnMessage = "Submit";
              this.changeTeamLeaderBtn = false;
              this.isLoading = false;
            } else {
              this.messageService.add({
                      summary: response['payload']['respCode'],
                      detail: response['payload']['respMesg'],
                      styleClass: 'danger-light-popover',
                    });
              this.isLoading = false;
              this.changeTeamLeaderBtnMessage = "Submit";
              this.changeTeamLeaderBtn = false;
            }
          } else {
            // this.toastr.error(response['responseMessage'], response['responseCode']);
            this.isLoading = false;
          }
        },
        error: () => this.finishAction('teamLeader'),
        complete: () => this.finishAction('teamLeader'),
      });
  }

  public changeUserRole(){
    if (this.changeUserRoleForm.invalid || this.activeAction) return;
    this.activeAction = 'role';
    this.isLoading = true;
    this.changeRoleBtnMessage = "Updating..."
    this.changeUserRoleBtn = true;
    this.userManagementService.changeUserRole(this.changeUserRoleForm.value)
      .subscribe({
        next: (response: any) => {
          if (response['responseCode'] == '200') {
            if (response['payload']['respCode'] == '200') {
              
              this.messageService.add({ severity: 'success', summary: 'Success', detail: response.payload.respMesg });

              this.changeUserRoleForm.reset();
              this.changeRoleBtnMessage = "Submit"
              this.changeUserRoleBtn = false;
              this.isLoading = false;
            } else {
              this.messageService.add({
                      summary: response['payload']['respCode'],
                      detail: response['payload']['respMesg'],
                      styleClass: 'danger-light-popover',
                    });
              this.isLoading = false;
              this.changeRoleBtnMessage = "Submit"
              this.changeUserRoleBtn = false;
            }
          } else {
            // this.toastr.error(response['responseMessage'], response['responseCode']);
            this.isLoading = false;
            this.changeRoleBtnMessage = "Submit"
            this.changeUserRoleBtn = false;
          }
        },
        error: () => this.finishAction('role'),
        complete: () => this.finishAction('role'),
      });
  }

  public loadPayrollPermissions(loginId: string): void {
    const user = this.userList?.find((item: any) => item.loginId === loginId);
    const saved = parsePermissions(user?.permissions);
    const selected = this.payrollPermissions.filter(option => saved.includes(option.value));
    this.payrollForm.get('permissions')?.reset(selected.map(option => option.value));
  }

  public savePayrollPermissions(): void {
    if (this.payrollForm.invalid || !this.payrollForm.get('permissions')?.dirty || this.activeAction) return;
    const { loginId, permissions } = this.payrollForm.value;
    const user = this.userList?.find((item: any) => item.loginId === loginId);
    if (!user) return;

    const keys = new Set(this.payrollPermissions.map(option => option.value));
    if (!keys.size || !Array.isArray(permissions) || permissions.some(key => !keys.has(key))) return;
    const retained = parsePermissions(user.permissions).filter(key => !keys.has(key));
    const updated = [...retained, ...permissions];
    this.activeAction = 'payroll';
    this.payrollForm.disable();
    this.userManagementService.updateUserDetails({
      loginId, firstName: user.firstName, lastName: user.lastName,
      mobileNo: user.mobileNo, permissions: updated
    }).subscribe({
      next: response => {
        const success = Number(response?.responseCode) === 200 && Number(response?.payload?.respCode) === 200;
        if (success) {
          user.permissions = JSON.stringify(updated);
          this.payrollForm.markAsPristine();
        }
        this.messageService.add({
          severity: success ? 'success' : 'error',
          summary: success ? 'Payroll permissions saved' : 'Unable to save permissions',
          detail: response?.payload?.respMesg || response?.responseMessage
        });
      },
      error: () => {
        this.messageService.add({ severity: 'error', summary: 'Unable to save payroll permissions' });
        this.finishAction('payroll');
      },
      complete: () => this.finishAction('payroll')
    });
  }

  public togglePasswordVisibility(): void {
    this.showPassword = !this.showPassword;
  }

  public selectOperation(operation: 'password' | 'teamLeader' | 'role' | 'payroll'): void {
    if (this.activeAction) return;
    if (operation === 'payroll' && !this.payrollPermissions.length) return;
    this.selectedOperation = operation;

    setTimeout(() => {
      const selectedCard = this.selectedCardContainer?.nativeElement;
      selectedCard?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      selectedCard?.focus({ preventScroll: true });
    });
  }

  private finishAction(action: 'password' | 'teamLeader' | 'role' | 'payroll'): void {
    if (this.activeAction !== action) return;
    if (action === 'payroll') this.payrollForm.enable();
    this.activeAction = null;
    this.isLoading = false;
    this.changePasswordBtn = false;
    this.changeTeamLeaderBtn = false;
    this.changeUserRoleBtn = false;
    this.changePasswordBtnMessage = 'Save password';
    this.changeTeamLeaderBtnMessage = 'Save assignment';
    this.changeRoleBtnMessage = 'Save role';
  }


}
