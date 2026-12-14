import { Component, OnInit, TemplateRef } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { FormBuilder, FormGroup, Validators, FormArray } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { GenerateInvoiceService, InvoiceWhatsAppDelivery } from './generate-invoice.service';
import { finalize } from 'rxjs/operators';


export interface Customer {
  id: number;
  customerName: string;
  email: string;
  phone: string;
  gstNumber: string;
  billingAddress: string;
}

export interface Company {
  id: number;
  invoiceInitial: string;
  serialNumber: string;
}

export interface Product {
  id: number;
  productName: string;
  description: string;
  rate: number;
  quantityType: string;
  quantity: number;
  createdAt: number;
  createdBy: string;
  superadminId: string;
}

@Component({
  selector: 'app-generate-invoice',
  templateUrl: './generate-invoice.component.html',
  styleUrls: ['./generate-invoice.component.scss'],
  providers: [MessageService]
})
export class GenerateInvoiceComponent implements OnInit {

  invoiceForm!: FormGroup;
  customerList: any[] = [];
  invoiceHeaderList: any[] = [];
  customerSearch = '';
  productList: Product[] = [];
  isSubmitting = false;
  sendByWhatsApp = false;
  whatsappTemplateName = '';
  whatsappLanguage = 'en';
  useInvoiceVariables = true;
  whatsappVariables = '';

  constructor(
    private fb: FormBuilder,
    private messageService: MessageService,
    private invoiceService: GenerateInvoiceService,
    private dialog: MatDialog
  ) { }

  ngOnInit(): void {
    this.createForm();
    this.addItem();
    this.getCustomerDetails();
    this.getInvoiceTypeList();
    this.getProducttList();

  }

  createForm(): void {

    const today = new Date().toISOString().substring(0, 10);

    this.invoiceForm = this.fb.group({

      // ===== COMPANY =====
      companyId: ['', Validators.required],
      companyLogo: [''],
      companyName: [''],
      officeAddress: [''],
      regAddress: [''],
      mobileNo: [''],
      emailId: [''],
      website: [''],
      gstNumber: [''],
      panNumber: [''],

      // ===== CUSTOMER =====
      customerId: ['', Validators.required],
      customerName: ['', Validators.required],
      customerEmail: [''],
      customerPhone: [''],
      customerGstNumber: [''],
      billingAddress: [''],
      deliveryAddresses: [''],

      invoiceNumber: ['INV-001', Validators.required],
      invoiceDate: [today, Validators.required],
      dueDate: [today],

      subtotal: [0],
      discount: [0, Validators.min(0)],
      taxAmount: [0],
      totalAmount: [0],

      status: ['ACTIVE'],
      paymentMode: ['ONLINE'],
      transactionId: [''],
      paymentStatus: ['UNPAID'],
      invoiceStatus: ['GENERATED'],

      items: this.fb.array([])
    });
  }

  get items(): FormArray {
    return this.invoiceForm.get('items') as FormArray;
  }

  get filteredCustomers(): any[] {
    const query = this.customerSearch.toLowerCase();
    return this.customerList.filter(customer =>
      [customer.customerName, customer.email, customer.phone].some(value => String(value || '').toLowerCase().includes(query)));
  }

  filteredProducts(index: number): Product[] {
    const query = String(this.items.at(index).get('productName')?.value || '').toLowerCase();
    return this.productList.filter(product => product.productName.toLowerCase().includes(query));
  }

  clearCustomer(): void {
    this.invoiceForm.patchValue({ customerId: '', customerName: '', customerEmail: '', customerPhone: '', customerGstNumber: '', billingAddress: '', deliveryAddresses: '' });
  }

  selectCustomer(customer: any): void {
    this.customerSearch = customer.customerName;
    this.invoiceForm.patchValue({ customerId: customer.id, customerName: customer.customerName,
      customerEmail: customer.email, customerPhone: customer.phone, customerGstNumber: customer.gstNumber,
      billingAddress: customer.billingAddress, deliveryAddresses: customer.deliveryAddresses || customer.billingAddress });
  }

  taxTotal(field: string): number {
    return this.items.controls.reduce((sum, item) => sum + Number(item.get(field)?.value || 0), 0);
  }

  previewInvoice(template: TemplateRef<unknown>): void {
    this.calculateTotals();
    this.dialog.open(template, { width: '900px', maxWidth: '95vw', maxHeight: '90vh', ariaLabelledBy: 'create-invoice-preview' });
  }

  addItem(): void {
    this.items.push(
      this.fb.group({
        productName: ['', Validators.required],
        description: [''],
        rate: [0, [Validators.required, Validators.min(0)]],
        quantity: [1, [Validators.required, Validators.min(1)]],
        taxType: [''],

        // 🔹 ADD THESE
        igstRate: [0],
        cgstRate: [0],
        sgstRate: [0],

        cgstAmount: [0],
        sgstAmount: [0],
        igstAmount: [0],
        taxAmount: [0],   // 👈 IMPORTANT

        amount: [0]
      })
    );
  }


  removeItem(index: number): void {
    if (this.items.length <= 1) {
      return;
    }

    this.items.removeAt(index);
    this.calculateTotals();
  }

  onTaxTypeChange(index: number): void {

  const item = this.items.at(index) as FormGroup;
  const taxType = item.get('taxType')?.value;

  if (taxType === 'IGST') {
    item.patchValue({ cgstRate: 0, sgstRate: 0 });
  }

  if (taxType === 'CGST_SGST') {
    item.patchValue({ igstRate: 0 });
  }

  this.calculateTotals();
}

calculateTotals(): void {

  let subtotal = 0;
  let totalTax = 0;

  const discount = +this.invoiceForm.get('discount')?.value || 0;

  this.items.controls.forEach(control => {

    const item = control as FormGroup;

    const rate = +item.get('rate')?.value || 0;
    const qty = +item.get('quantity')?.value || 0;
    const taxType = item.get('taxType')?.value;

    const base = rate * qty;
    subtotal += base;

    let cgst = 0;
    let sgst = 0;
    let igst = 0;

    const igstRate = +item.get('igstRate')?.value || 0;
    const cgstRate = +item.get('cgstRate')?.value || 0;
    const sgstRate = +item.get('sgstRate')?.value || 0;

    if (taxType === 'IGST') {
      igst = base * igstRate / 100;
    }

    if (taxType === 'CGST_SGST') {
      cgst = base * cgstRate / 100;
      sgst = base * sgstRate / 100;
    }

    const rowTax = cgst + sgst + igst;
    totalTax += rowTax;

    item.patchValue({
      cgstAmount: cgst,
      sgstAmount: sgst,
      igstAmount: igst,
      taxAmount: rowTax,
      amount: base + rowTax
    }, { emitEvent: false });

  });

  const grandTotal = subtotal + totalTax;

  // 🔥 Your Required Formula
  const finalTotal = grandTotal - discount;

  this.invoiceForm.patchValue({
    subtotal: subtotal,
    taxAmount: totalTax,
    totalAmount: finalTotal
  }, { emitEvent: false });

}

  syncDeliveryAddress(event: any): void {

    if (event.target.checked) {
      const billing = this.invoiceForm.get('billingAddress')?.value;
      this.invoiceForm.patchValue({
        deliveryAddresses: billing
      });
    } else {
      this.invoiceForm.patchValue({
        deliveryAddresses: ''
      });
    }
  }

  // ================= GET INVOICE HEADER ===========
  public getInvoiceTypeList() {
    this.invoiceService.getInvoiceHeaderList()
      .subscribe({
        next: (response: any) => {
          if (response['responseCode'] == '200') {
            this.invoiceHeaderList = JSON.parse(JSON.stringify(response['listPayload']));
            console.log(this.invoiceHeaderList)
            const defaultCompany = this.invoiceHeaderList[0];
            if (defaultCompany) {
              this.applyCompany(defaultCompany);
            }
            // this.toastr.success(response['responseMessage'], response['responseCode']);
          } else {
            //this.toastr.error(response['responseMessage'], response['responseCode']);
          }
        },
        // error: (error: any) => this.toastr.error('Server Error', '500'),
      });
  }

  public getProducttList() {
    this.invoiceService.getProductList()
      .subscribe({
        next: (response: any) => {
          if (response['responseCode'] == '200') {
            this.productList = JSON.parse(JSON.stringify(response['listPayload']));
            console.log(this.productList)
            // this.toastr.success(response['responseMessage'], response['responseCode']);
          } else {
            //this.toastr.error(response['responseMessage'], response['responseCode']);
          }
        },
        // error: (error: any) => this.toastr.error('Server Error', '500'),
      });
  }

  /** 🔁 Reusable logic */
  onProductSelect(event: Event, index: number): void {
    const productName = (event.target as HTMLSelectElement).value;
    this.updateDescription(productName, index);
  }



  updateDescription(productName: string, index: number): void {

    const product = this.productList.find(
      p => p.productName === productName
    );

    console.log('Matched product:', product);

    const itemsArray = this.invoiceForm.get('items') as FormArray;
    const rowGroup = itemsArray.at(index) as FormGroup;

    rowGroup.patchValue({
      description: product?.description ?? '',
      rate: product?.rate ?? 0
    });

    this.calculateTotals();
  }

  onCompanyChange(event: Event) {
    const companyId = Number((event.target as HTMLSelectElement).value);

    const company = this.invoiceHeaderList.find(
      (c: Company) => c.id === companyId
    );

    if (!company) return;

    this.applyCompany(company);
  }

  private applyCompany(company: any): void {
    this.invoiceForm.patchValue({
      invoiceNumber: (company.invoiceInitial + company.serialNumber),

      companyLogo: company.companyLogo,
      companyId: company.id,
      companyName: company.companyFirstName + ' ' + company.companyLastName,
      officeAddress: company.officeAddress,
      regAddress: company.regAddress,
      mobileNo: company.mobileNo,
      emailId: company.emailId,
      website: company.website,
      gstNumber: company.gstNumber,
      panNumber: company.panNumber,
    });
  }

  public getCustomerDetails() {
    this.invoiceService.getCustomerDetails()
      .subscribe({
        next: (response: any) => {
          if (response['responseCode'] == '200') {
            this.customerList = JSON.parse(JSON.stringify(response['listPayload']));
            console.log(this.customerList)
          } else {
            //  this.toastr.error(response['responseMessage'], response['responseCode']);
          }
        },
        //error: (error: any) => this.toastr.error('Server Error', '500'),
      });
  }

  onCustomerChange(event: Event) {
    const customerId = Number((event.target as HTMLSelectElement).value);

    const customer = this.customerList.find(
      (c: Customer) => c.id === customerId
    );

    if (!customer) return;

    this.invoiceForm.patchValue({
      customerName: customer.customerName,
      customerEmail: customer.email,
      customerPhone: customer.phone,
      customerGstNumber: customer.gstNumber,
      billingAddress: customer.billingAddress
    });
  }


  // ================= SUBMIT INVOICE =================
  submitInvoice(): void {

    if (this.isSubmitting) return;

    this.calculateTotals();

    if (this.invoiceForm.invalid) {
      this.invoiceForm.markAllAsTouched();
      this.messageService.add({
        severity: 'warn',
        summary: 'Incomplete invoice',
        detail: 'Please select a company and customer, and complete all required item details.'
      });
      return;
    }

    const payload = this.invoiceForm.getRawValue();
    let whatsappDelivery: InvoiceWhatsAppDelivery | undefined;
    if (this.sendByWhatsApp) {
      const phone = String(payload.customerPhone ?? '').replace(/[\s().-]/g, '');
      const templateName = this.whatsappTemplateName.trim();
      const language = this.whatsappLanguage.trim();
      const customVariables = this.whatsappVariables.trim();
      const bodyVariables = this.useInvoiceVariables
        ? [String(payload.customerName ?? '').trim(), new Intl.NumberFormat('en-IN', {
          minimumFractionDigits: 2, maximumFractionDigits: 2
        }).format(payload.totalAmount)]
        : customVariables ? customVariables.split(/\r?\n/).map(value => value.trim()) : [];

      const detail = !/^(?:\+[1-9][0-9]{6,14}|[1-9][0-9]{10,14})$/.test(phone)
        ? 'Enter a customer mobile number with its country code.'
        : !/^[a-z0-9_]{1,512}$/.test(templateName) || !/^[a-z]{2,3}(?:_[A-Z]{2})?$/.test(language)
          ? 'Enter the approved WhatsApp document template name and language code.'
          : bodyVariables.some(value => !value) ? 'Template variables cannot contain blank values.' : '';
      if (detail) {
        this.messageService.add({ severity: 'warn', summary: 'Check WhatsApp details', detail });
        return;
      }
      whatsappDelivery = { templateName, language, bodyVariables };
    }
    this.isSubmitting = true;
    this.invoiceService.saveInvoiceDetails(payload, whatsappDelivery)
      .pipe(finalize(() => this.isSubmitting = false))
      .subscribe({
        next: (response: any) => {

          console.log('API RESPONSE:', response);

          // ===== API LEVEL SUCCESS =====
          if (String(response?.responseCode) === '200') {

            const respPayload = response.payload;

            // ===== BUSINESS SUCCESS =====
            if (String(respPayload?.respCode) === '200') {
              const { invoiceNumber } = payload;
              window.open(this.invoiceService.getInvoiceDownloadUrl(invoiceNumber), '_blank');

              this.messageService.add({ severity: 'success', summary: 'Success', detail: respPayload.respMesg });
              if (whatsappDelivery) {
                const result = respPayload.whatsappResult;
                const accepted = Number(result?.respCode) === 200 && !!result?.messagesId;
                this.messageService.add({
                  severity: accepted ? 'success' : 'warn',
                  summary: accepted ? 'WhatsApp accepted' : 'WhatsApp send unconfirmed',
                  detail: result?.respMesg || 'Invoice saved. Check WhatsApp before trying to send again.'
                });
              }
              // this.messageService.add({
              //   severity: 'success',
              //   summary: 'Success',
              //   detail: respPayload.respCode || respPayload.respMesg
              // });

            } else {
              // ===== BUSINESS FAILURE =====
              this.messageService.add({
                severity: 'error',
                summary: respPayload?.respCode || 'Error',
                detail: respPayload?.respMesg || 'Operation failed'
              });
            }

          } else {
            // ===== API FAILURE =====
            this.messageService.add({
              severity: 'error',
              summary: response?.responseCode || 'Error',
              detail: response?.responseMessage || 'Request failed'
            });
          }
        },

        error: (err) => {
          console.error('SERVER ERROR:', err);
          this.messageService.add({
            severity: 'error',
            summary: String(err?.error?.responseCode || err?.status || 'Error'),
            detail: err?.error?.responseMessage || 'Request failed'
          });
        }
      });
  }


  // http://localhost:4200/#/invoice-management/generate-invoice


}
