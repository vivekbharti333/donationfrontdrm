import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormGroup, FormArray, FormBuilder, Validators } from '@angular/forms';
import { ReceiptManagementService } from '../receipt-management.service';
import { UserManagementService } from '../../user-management/user-management.service';

import { MessageService } from 'primeng/api';
import { ToastModule } from 'primeng/toast';
import { CalendarModule } from 'primeng/calendar';
import { Constant } from 'src/app/core/constant/constants';
import { AuthenticationService } from 'src/app/auth/authentication.service';
import { Editor, Toolbar } from 'ngx-editor';


@Component({
  selector: 'app-add-receipt-header',
  templateUrl: './add-receipt-header.component.html',
  styleUrl: './add-receipt-header.component.scss',
  providers: [MessageService, ToastModule, CalendarModule],
})
export class AddReceiptHeaderComponent implements OnInit, OnDestroy {

  public superadminForm!: FormGroup;
  public addInvoiceHeaderForm!: FormGroup;
  public loading = false;
  readingLogo = false;
  public superadminList: any;
  public invoiceHeaderList: any;
  public isInvoiceHeaderExists = false;
  public isSuperadmin = false;

  public superadminId: any;
  public selectedSuperadminService = '';
  public loginUser : any;

  public logo: string | null = null;
  public logoVersion = Date.now();
  public logoLoadError = false;
  public stamp: string | null = null;
  public stampLoadError = false;

  constructor(
    private fb: FormBuilder,
    private userManagementService: UserManagementService,
    private receiptManagementService: ReceiptManagementService,
    private messageService: MessageService,
        private authenticationService: AuthenticationService
  ) {
    this.loginUser = this.authenticationService.getLoginUser();
  }

  checkRoleType(): void {
    this.isSuperadmin = this.loginUser?.roleType === Constant.superAdmin;
  }
  

  ngOnInit() {
    this.checkRoleType();
    this.createForms();
    this.editor = new Editor();

    if (this.isSuperadmin) {
      const superadminId = this.loginUser?.superadminId;
      if (superadminId) {
        this.getInvoiceHeaderList(superadminId, 'BYSUPERADMINID');
      } else {
        this.showError('Unable to load receipt headers because the Superadmin ID is missing.');
      }
      return;
    }

    this.superadminId = this.loginUser?.superadminId || this.loginUser?.loginId;
    this.getSuperadminList();
  }

   editor!: Editor;
    toolbar: Toolbar = [
      ['bold', 'italic'],
      ['underline', 'strike'],
      ['code', 'blockquote'],
      ['ordered_list', 'bullet_list'],
      [{ heading: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'] }],
      ['link', 'image'],
      ['text_color', 'background_color'],
      ['align_left', 'align_center', 'align_right', 'align_justify'],
    ];
  
    
  
    ngOnDestroy(): void {
      this.releaseLogoObjectUrl();
      this.releaseStampObjectUrl();
      this.editor.destroy();
    }
    // showBox = false;
    // toggleBox() {
    //   this.showBox = !this.showBox;
    // }


  createForms() {
    this.superadminForm = this.fb.group({
      id: [''],
      superadminId: [''],
    });
    this.addInvoiceHeaderForm = this.fb.group({
      id: [''],
      invoiceInitial: ['', Validators.required],
      companyLogo: [''],
      companyStamp: [''],
      companyFirstName: ['', Validators.required],
      companyFirstNameColor: [''],
      companyLastName: [''],
      companyLastNameColor: [''],
      backgroundColor: [''],
      address: [''],
      officeAddress: [''],
      regAddress: [''],
      mobileNo: ['', [Validators.required, Validators.pattern('^[0-9]*$')]],
      alternateMobile: ['', [Validators.required, Validators.pattern('^[0-9]*$')]],
      emailId: ['', [Validators.required, Validators.email]],
      website: ['', Validators.required],
      receiptDownloadUrl: [{ value: '', disabled: this.isSuperadmin }],
      gstNumber: ['', Validators.required],
      panNumber: ['', Validators.required],
      invoiceEmail: [{ value: '', disabled: this.isSuperadmin }],
      invoiceSms: [{ value: '', disabled: this.isSuperadmin }],
      invoiceWhatsApp: [{ value: '', disabled: this.isSuperadmin }],
      accountHolderName: [''],
      accountNumber: [''],
      ifscCode: [''],
      bankName: [''],
      branchName: [''],
      footer: [''],
      thankYouNote: [''],
      createdBy: [''],
      superadminId: [''],
      service: [''],
    });
  }


  getInvoiceHeaderList(selectedValue: string, requestFor: string): void {
    this.superadminId = selectedValue;
    this.selectedSuperadminService = this.resolveSelectedSuperadminService(selectedValue);
    this.addInvoiceHeaderForm.patchValue({
      superadminId: selectedValue,
      service: this.selectedSuperadminService
    }, { emitEvent: false });
    this.loading = true;
    this.receiptManagementService.getInvoiceHeaderBySuperadminId(this.superadminId, "", requestFor)
      .subscribe({
        next: (response: any) => {
          this.loading = false;
          if (Number(response?.responseCode) === 200) {
            this.invoiceHeaderList = response?.listPayload || [];
            if (this.invoiceHeaderList.length) {
              this.getAndSetInvoiceHeaderDetails();
            } else {
              this.isInvoiceHeaderExists = false;
              this.addInvoiceHeaderForm.reset();
              this.addInvoiceHeaderForm.patchValue({
                superadminId: this.superadminId,
                service: this.selectedSuperadminService
              }, { emitEvent: false });
            }
          } else {
            this.showError(response?.responseMessage || 'Unable to load receipt headers.');
          }
        },
        error: () => {
          this.loading = false;
          this.showError('Unable to load receipt headers.');
        },
      });
  }

  public getInvoiceHeaderById(id:any, requestFor: any) {
  // public getInvoiceHeaderById(event: Event, requestFor: any) {
    // const id = (event.target as HTMLSelectElement).value;
    const str = id;

    // const splitValues = str.split(':'); // Split the string by colon
    this.receiptManagementService.getInvoiceHeaderBySuperadminId(this.superadminId, id, "BYID")
      .subscribe({
        next: (response: any) => {
          if (response['responseCode'] == '200') {
            this.invoiceHeaderList = JSON.parse(JSON.stringify(response['listPayload']));
            this.getAndSetInvoiceHeaderDetails();

            // this.getInvoiceHeaderList(this.superadminId, "BYSUPERADMINID")
          } else {
            // this.toastr.error(response['responseMessage'], response['responseCode']);
          }
        },
        // error: (error: any) => this.toastr.error('Server Error', '500'),
      });
  }

  public getSuperadminList() {
    this.userManagementService.getUserDetailsList()
      .subscribe({
        next: (response: any) => {
          if (response['responseCode'] == '200') {
            this.superadminList = JSON.parse(JSON.stringify(response['listPayload']));
            this.superadminList = this.superadminList;
          } else {
            // this.toastr.error(response['responseMessage'], response['responseCode']);
          }
        },
        // error: (error: any) => this.toastr.error('Server Error', '500'),
      });
  }


  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file || this.readingLogo) return;

    const rejectLogo = () => {
      input.value = '';
      this.showError('Please select a valid PNG, JPG or JPEG logo.');
    };
    if (!/\.(png|jpe?g)$/i.test(file.name)) return rejectLogo();

    this.readingLogo = true;
    const reader = new FileReader();
    reader.onloadend = () => {
      this.readingLogo = false;
      const data = String(reader.result || '');
      const encoded = data.slice(data.indexOf(',') + 1);
      // Verify the file signature even when a different image was renamed.
      const png = /\.png$/i.test(file.name);
      const signature = png ? '89504e470d0a1a0a' : 'ffd8ff';
      const header = Array.from(atob(encoded.slice(0, 12)), byte =>
        byte.charCodeAt(0).toString(16).padStart(2, '0')
      ).join('');
      if (!header.startsWith(signature)) return rejectLogo();

      const companyLogo = 'data:image/' + (png ? 'png' : 'jpeg') + ';base64,' + encoded;
      this.releaseLogoObjectUrl();
      this.addInvoiceHeaderForm.patchValue({ companyLogo });
      this.logo = companyLogo;
      this.logoLoadError = false;
    };
    reader.readAsDataURL(file);
  }

  onStampSelected(event: any): void {
    const selectedFile = event.target.files?.[0];
    if (!selectedFile) return;
    if (!selectedFile.type?.startsWith('image/')) {
      this.showError('Please select a valid stamp image file.');
      event.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = (loadEvent: any) => {
      const imageDataUrl = String(loadEvent.target.result || '');
      this.releaseStampObjectUrl();
      this.addInvoiceHeaderForm.patchValue({ companyStamp: imageDataUrl });
      this.stamp = imageDataUrl;
      this.stampLoadError = false;
    };
    reader.readAsDataURL(selectedFile);
  }

  get companyLogoPreview(): string | null {
    const value = String(this.addInvoiceHeaderForm?.get('companyLogo')?.value || '').trim();
    if (!value) {
      return null;
    }
    if (/^(data:image\/|blob:|https?:)/i.test(value)) {
      return value;
    }
    if (this.looksLikeBase64(value)) {
      return 'data:image/png;base64,' + value;
    }
    return this.logo;
  }

  get companyStampPreview(): string | null {
    const value = String(this.addInvoiceHeaderForm?.get('companyStamp')?.value || '').trim();
    if (!value) return null;
    if (/^(data:image\/|blob:|https?:)/i.test(value)) return value;
    if (this.looksLikeBase64(value)) return 'data:image/png;base64,' + value;
    return this.stamp;
  }

  getAndSetInvoiceHeaderDetails() {
    const header = this.invoiceHeaderList?.[0];
    if (!header) {
      this.isInvoiceHeaderExists = false;
      return;
    }

    if (header['gstNumber'] != null) {
      this.isInvoiceHeaderExists = true;
    }
    this.addInvoiceHeaderForm.patchValue(header);
    this.addInvoiceHeaderForm.patchValue({
      superadminId: header?.superadminId || this.superadminId,
      service: header?.service || this.selectedSuperadminService
    }, { emitEvent: false });
    this.logoVersion = Date.now();
    this.loadCompanyLogo(header);
    this.loadCompanyStamp(header);
  }

  private loadCompanyLogo(header: any): void {
    const imageName = String(header?.companyLogo || '').trim();
    const headerSuperadminId = String(
      header?.superadminId || this.superadminId || ''
    ).trim();

    this.releaseLogoObjectUrl();
    this.logoLoadError = false;
    if (!imageName || !headerSuperadminId) {
      this.logo = null;
      return;
    }
    if (/^(data:image\/|blob:|https?:)/i.test(imageName)) {
      this.logo = imageName;
      return;
    }
    if (this.looksLikeBase64(imageName)) {
      this.logo = 'data:image/png;base64,' + imageName;
      return;
    }

    this.receiptManagementService
      .getInvoiceHeaderImage(this.selectedSuperadminService, headerSuperadminId, imageName)
      .subscribe({
        next: (imageBlob: Blob) => {
          if (!imageBlob?.size) {
            this.logo = null;
            this.logoLoadError = true;
            return;
          }
          this.releaseLogoObjectUrl();
          this.logo = URL.createObjectURL(imageBlob);
        },
        error: () => {
          this.logo = null;
          this.logoLoadError = true;
          this.showError('The saved company logo could not be loaded.');
        },
      });
  }

  private releaseLogoObjectUrl(): void {
    if (this.logo?.startsWith('blob:')) {
      URL.revokeObjectURL(this.logo);
    }
  }

  private loadCompanyStamp(header: any): void {
    const imageName = String(header?.companyStamp || '').trim();
    const headerSuperadminId = String(header?.superadminId || this.superadminId || '').trim();
    this.releaseStampObjectUrl();
    this.stampLoadError = false;
    if (!imageName || !headerSuperadminId) {
      this.stamp = null;
      return;
    }
    if (/^(data:image\/|blob:|https?:)/i.test(imageName)) {
      this.stamp = imageName;
      return;
    }
    if (this.looksLikeBase64(imageName)) {
      this.stamp = 'data:image/png;base64,' + imageName;
      return;
    }
    this.receiptManagementService.getInvoiceHeaderImage(this.selectedSuperadminService, headerSuperadminId, imageName).subscribe({
      next: (imageBlob: Blob) => {
        if (!imageBlob?.size) {
          this.stamp = null;
          this.stampLoadError = true;
          return;
        }
        this.releaseStampObjectUrl();
        this.stamp = URL.createObjectURL(imageBlob);
      },
      error: () => {
        this.stamp = null;
        this.stampLoadError = true;
        this.showError('The saved company stamp could not be loaded.');
      }
    });
  }

  private releaseStampObjectUrl(): void {
    if (this.stamp?.startsWith('blob:')) URL.revokeObjectURL(this.stamp);
  }


  saveInvoiceHeader() {
    if (this.readingLogo) return;
    // if (this.addInvoiceHeaderForm.invalid) {
    //   this.addInvoiceHeaderForm.markAllAsTouched();
    //   this.showError('Please complete all required fields with valid information.');
    //   return;
    // }

    this.loading = true;
    this.receiptManagementService.saveInvoiceHeader(this.superadminId, {
      ...this.addInvoiceHeaderForm.getRawValue(),
      superadminId: this.superadminId,
      service: this.selectedSuperadminService
    })
      .subscribe({
        next: (response: any) => {
          this.loading = false;
         if (Number(response?.responseCode) === 200) {
            if (Number(response?.payload?.respCode) === 200) {
              this.messageService.add({ severity: 'success', summary: 'Success', detail: response['payload']['respMesg'] });
              // this.getInvoiceHeaderList();
            } else {
              this.messageService.add({
                summary: response['payload']['respCode'],
                detail: response['payload']['respMesg'],
                styleClass: 'danger-light-popover',
              });
            }
          } else {
            this.messageService.add({
              summary: response['payload']['respCode'],
              detail: response['payload']['respMesg'],
              styleClass: 'danger-light-popover',
            });
          }
        },
        error: () => {
          this.loading = false;
          this.showError('The receipt header could not be saved. Please try again.');
        }
      });
  }

  private showError(detail: string): void {
    this.messageService.add({ severity: 'error', summary: 'Unable to continue', detail });
  }

  private looksLikeBase64(value: string): boolean {
    return value.length > 100 && /^[A-Za-z0-9+/=\r\n]+$/.test(value);
  }

  private resolveSelectedSuperadminService(superadminId: string): string {
    const selectedUser = (this.superadminList || []).find((user: any) =>
      String(user?.loginId || user?.superadminId || '').trim() === String(superadminId || '').trim()
    );
    return String(selectedUser?.service || this.loginUser?.service || '').trim();
  }

}
