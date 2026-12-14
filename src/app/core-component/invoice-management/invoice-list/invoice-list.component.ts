import { Component, OnDestroy, OnInit, TemplateRef } from '@angular/core';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MessageService } from 'primeng/api';
import { finalize, Subject, takeUntil } from 'rxjs';
import { Constant } from 'src/app/core/constant/constants';
import { InvoiceListEntry, InvoiceListService } from './invoice-list.service';

@Component({
  selector: 'app-invoice-list',
  templateUrl: './invoice-list.component.html',
  styleUrl: './invoice-list.component.scss',
  providers: [MessageService]
})
export class InvoiceListComponent implements OnInit, OnDestroy {
  invoices: InvoiceListEntry[] = [];
  isLoading = false;
  loadError = '';
  downloadError = '';
  readonly downloadingInvoices = new Set<string>();
  search = '';
  paymentFilter: 'ALL' | 'PAID' | 'UNPAID' = 'ALL';
  currentPage = 1;
  readonly pageSize = 10;
  private invoiceDialog?: MatDialogRef<unknown>;
  private paymentDialog?: MatDialogRef<unknown>;
  private cancelDialog?: MatDialogRef<unknown>;
  isCancellingInvoice = false;
  paymentStatus: 'PAID' | 'UNPAID' = 'UNPAID';
  paymentDate = '';
  paymentError = '';
  isSavingPayment = false;
  private readonly destroyed = new Subject<void>();

  constructor(
    private invoiceListService: InvoiceListService,
    private dialog: MatDialog,
    private messageService: MessageService
  ) {}

  downloadInvoice(invoice: InvoiceListEntry): void {
    const invoiceNumber = invoice.invoiceNumber;
    if (!invoiceNumber || this.downloadingInvoices.has(invoiceNumber)) return;
    this.downloadError = '';
    this.downloadingInvoices.add(invoiceNumber);
    this.invoiceListService.downloadInvoice(invoiceNumber).pipe(
      takeUntil(this.destroyed),
      finalize(() => this.downloadingInvoices.delete(invoiceNumber))
    ).subscribe({
      next: blob => {
        if (!blob.size || (blob.type && !blob.type.toLowerCase().startsWith('application/pdf'))) {
          this.downloadError = 'The server did not return an invoice PDF. Please try again.';
          return;
        }
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `Invoice_${invoiceNumber.replace(/[\\/:*?"<>|]/g, '_')}.pdf`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
      error: error => {
        this.downloadError = error.status === 401 || error.status === 403
          ? 'Your session cannot download this invoice. Please sign in again.'
          : error.status == null ? error.message : 'Unable to download invoice. Please try again.';
      }
    });
  }

  openInvoice(template: TemplateRef<unknown>, invoice: InvoiceListEntry): void {
    this.invoiceDialog?.close();
    this.invoiceDialog = this.dialog.open(template, {
      data: invoice,
      width: '960px',
      maxWidth: '96vw',
      maxHeight: '92vh',
      ariaLabelledBy: 'invoice-dialog-title'
    });
  }

  openPaymentUpdate(template: TemplateRef<unknown>, invoice: InvoiceListEntry): void {
    if (this.isInvoiceCancelled(invoice)) return;
    this.paymentStatus = invoice.paymentStatus === 'PAID' ? 'PAID' : 'UNPAID';
    const now = new Date();
    const localTime = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
    this.paymentDate = localTime.toISOString().slice(0, 16);
    this.paymentError = (invoice.invoiceId ?? invoice.id) ? '' : 'This invoice is missing its ID.';
    this.paymentDialog = this.dialog.open(template, {
      data: invoice,
      width: '420px',
      maxWidth: '96vw',
      ariaLabelledBy: 'invoice-payment-dialog-title'
    });
  }

  isInvoiceCancelled(invoice: InvoiceListEntry): boolean {
    return invoice.status === 'CANCELLED' || invoice.invoiceStatus === 'CANCELLED';
  }

  openCancelInvoice(template: TemplateRef<unknown>, invoice: InvoiceListEntry): void {
    if (!(invoice.invoiceId ?? invoice.id) || this.isInvoiceCancelled(invoice)) return;
    this.cancelDialog = this.dialog.open(template, {
      data: invoice,
      width: '420px',
      maxWidth: '96vw',
      autoFocus: '#keep-invoice-button',
      ariaLabelledBy: 'cancel-invoice-title',
      ariaDescribedBy: 'cancel-invoice-warning'
    });
  }

  confirmCancelInvoice(invoice: InvoiceListEntry): void {
    const invoiceId = invoice.invoiceId ?? invoice.id;
    if (!invoiceId || this.isCancellingInvoice || this.isInvoiceCancelled(invoice)) return;

    this.isCancellingInvoice = true;
    const dialog = this.cancelDialog;
    if (dialog) dialog.disableClose = true;
    this.invoiceListService.cancelInvoice(invoiceId).pipe(
      takeUntil(this.destroyed),
      finalize(() => {
        this.isCancellingInvoice = false;
        if (dialog) dialog.disableClose = false;
      })
    ).subscribe({
      next: response => {
        if (Number(response?.responseCode) !== Constant.SUCCESS_CODE) {
          this.messageService.add({
            severity: 'error', summary: 'Error',
            detail: response?.responseMessage || 'Unable to cancel invoice.'
          });
          return;
        }
        invoice.status = 'CANCELLED';
        dialog?.close();
        this.messageService.add({
          severity: 'success', summary: 'Invoice cancelled',
          detail: response?.responseMessage || 'The invoice was cancelled.'
        });
      },
      error: error => {
        this.messageService.add({
          severity: 'error', summary: 'Error',
          detail: error.error?.responseMessage || 'Unable to cancel invoice. Please try again.'
        });
      }
    });
  }

  savePaymentUpdate(invoice: InvoiceListEntry): void {
    const invoiceId = invoice.invoiceId ?? invoice.id;
    if (!invoiceId || this.isSavingPayment || (this.paymentStatus === 'PAID' && !this.paymentDate)) return;

    const paymentStatus = this.paymentStatus;
    const paymentDate = paymentStatus === 'PAID' ? new Date(this.paymentDate).toJSON() : null;
    if (paymentStatus === 'PAID' && paymentDate === null) {
      this.paymentError = 'Enter a valid payment date and time.';
      return;
    }
    this.paymentError = '';
    this.isSavingPayment = true;
    const dialog = this.paymentDialog;
    if (dialog) dialog.disableClose = true;
    this.invoiceListService.updateInvoicePaymentStatus({ invoiceId, paymentStatus, paymentDate }).pipe(
      takeUntil(this.destroyed),
      finalize(() => {
        this.isSavingPayment = false;
        if (dialog) dialog.disableClose = false;
      })
    ).subscribe({
      next: response => {
        if (Number(response?.responseCode) !== Constant.SUCCESS_CODE) {
          this.messageService.add({
            severity: 'error',
            summary: 'Error',
            detail: response?.responseMessage || 'Unable to update payment.'
          });
          return;
        }
        invoice.paymentStatus = paymentStatus;
        invoice.paymentDate = paymentDate;
        this.currentPage = Math.min(this.currentPage, Math.max(1, this.totalPages));
        dialog?.close();
        this.messageService.add({
          severity: 'success',
          summary: 'Success',
          detail: response?.responseMessage || 'Payment updated.'
        });
      },
      error: error => {
        this.messageService.add({
          severity: 'error',
          summary: 'Error',
          detail: error.error?.responseMessage || 'Unable to update payment. Please try again.'
        });
      }
    });
  }

  ngOnInit(): void {
    this.loadInvoices();
  }

  get filteredInvoices(): InvoiceListEntry[] {
    const query = this.search.trim().toLowerCase();
    return this.invoices.filter(invoice => {
      const matchesPayment = this.paymentFilter === 'ALL' ||
        (invoice.paymentStatus || '').toUpperCase() === this.paymentFilter;
      const matchesSearch = [invoice.invoiceNumber, invoice.customerName, invoice.customerPhone]
        .some(value => (value || '').toLowerCase().includes(query));
      return matchesPayment && matchesSearch;
    });
  }

  get pagedInvoices(): InvoiceListEntry[] {
    const start = (this.currentPage - 1) * this.pageSize;
    return this.filteredInvoices.slice(start, start + this.pageSize);
  }

  get totalPages(): number {
    return Math.ceil(this.filteredInvoices.length / this.pageSize);
  }

  get paidCount(): number {
    return this.invoices.filter(invoice => (invoice.paymentStatus || '').toUpperCase() === 'PAID').length;
  }

  get unpaidCount(): number {
    return this.invoices.filter(invoice => (invoice.paymentStatus || '').toUpperCase() === 'UNPAID').length;
  }

  setPaymentFilter(filter: 'ALL' | 'PAID' | 'UNPAID'): void {
    this.paymentFilter = filter;
    this.currentPage = 1;
  }

  setPage(page: number): void {
    if (page >= 1 && page <= this.totalPages) this.currentPage = page;
  }

  loadInvoices(): void {
    if (this.isLoading) return;
    this.isLoading = true;
    this.loadError = '';
    this.invoices = [];
    this.currentPage = 1;
    this.invoiceListService.getInvoices().pipe(
      takeUntil(this.destroyed),
      finalize(() => this.isLoading = false)
    ).subscribe({
      next: response => {
        if (Number(response?.responseCode) === Constant.SUCCESS_CODE) {
          this.invoices = response.listPayload || [];
        } else if (Number(response?.responseCode) !== Constant.NO_CONTENT_CODE) {
          this.loadError = response?.responseMessage || 'Unable to load invoices.';
        }
      },
      error: error => {
        this.loadError = error.error?.responseMessage ||
          (error.status == null ? error.message : 'Unable to load invoices. Please try again.');
      }
    });
  }

  ngOnDestroy(): void {
    this.invoiceDialog?.close();
    this.paymentDialog?.close();
    this.cancelDialog?.close();
    this.destroyed.next();
    this.destroyed.complete();
  }
}
