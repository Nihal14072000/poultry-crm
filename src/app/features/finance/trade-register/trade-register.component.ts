import { CommonModule, CurrencyPipe, DatePipe } from '@angular/common';
import { Component, OnDestroy, OnInit, Optional } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  FinanceApiService,
  TradeRegisterPage,
  TradeRegisterRow
} from '../../../common/services/finance-api.service';
import { PartyLoadingSkeletonComponent } from '../../people-logistics/parties/party-loading-skeleton.component';

type RegisterType = 'sales' | 'purchase';

@Component({
  selector: 'app-trade-register',
  standalone: true,
  imports: [CommonModule, FormsModule, CurrencyPipe, DatePipe, RouterLink, PartyLoadingSkeletonComponent],
  templateUrl: './trade-register.component.html',
  styleUrl: './trade-register.component.css'
})
export class TradeRegisterComponent implements OnInit, OnDestroy {
  registerType: RegisterType = 'sales';
  rows: TradeRegisterRow[] = [];
  loading = true;
  errorMessage = '';
  page = 0;
  pageSize = 10;
  totalElements = 0;
  totalPages = 0;
  totalAmount = 0;

  fromDate = TradeRegisterComponent.defaultMonthStart();
  toDate = TradeRegisterComponent.defaultToday();
  pdfLoading = false;
  pdfError = '';
  pdfModalOpen = false;
  pdfSafeUrl?: SafeResourceUrl;
  private pdfObjectUrl?: string;

  constructor(
    private readonly route: ActivatedRoute,
    private readonly financeApi: FinanceApiService,
    @Optional() private readonly sanitizer?: DomSanitizer
  ) {}

  ngOnInit(): void {
    this.registerType = this.route.snapshot.data['registerType'] === 'purchase' ? 'purchase' : 'sales';
    void this.loadRows(0);
  }

  ngOnDestroy(): void {
    this.revokePdfObjectUrl();
  }

  get title(): string {
    return this.registerType === 'sales' ? 'Sales register' : 'Purchase register';
  }

  get subtitle(): string {
    return this.registerType === 'sales'
      ? 'Sales recorded to selling parties, most recent first.'
      : 'Purchases recorded from buying parties, most recent first.';
  }

  get rangeStart(): number {
    return this.totalElements === 0 ? 0 : this.page * this.pageSize + 1;
  }

  get rangeEnd(): number {
    return Math.min((this.page + 1) * this.pageSize, this.totalElements);
  }

  get hasValidDateRange(): boolean {
    return Boolean(this.fromDate && this.toDate && this.fromDate <= this.toDate);
  }

  showWeight(row: TradeRegisterRow): boolean {
    const type = (row.orderType ?? '').trim().toLowerCase();
    return type === 'broiler' || type === 'boiler';
  }

  partyLink(row: TradeRegisterRow): string[] {
    const segment = this.registerType === 'sales' ? 'selling-parties' : 'buying-parties';
    return ['/people-logistics', segment, String(row.partyId ?? '')];
  }

  async changePageSize(size: number): Promise<void> {
    this.pageSize = Number(size) || 10;
    await this.loadRows(0);
  }

  async applyDateRange(): Promise<void> {
    await this.loadRows(0);
  }

  async loadRows(targetPage = this.page): Promise<void> {
    this.pdfError = '';
    if (!this.hasValidDateRange) {
      this.loading = false;
      this.rows = [];
      this.totalElements = 0;
      this.totalPages = 0;
      this.totalAmount = 0;
      this.errorMessage = 'Select a valid From Date and To Date.';
      return;
    }

    this.loading = true;
    this.errorMessage = '';
    try {
      const result: TradeRegisterPage =
        this.registerType === 'sales'
          ? await this.financeApi.salesRegisterPage(targetPage, this.pageSize, this.fromDate, this.toDate)
          : await this.financeApi.purchaseRegisterPage(targetPage, this.pageSize, this.fromDate, this.toDate);
      this.rows = result.items ?? [];
      this.page = result.page;
      this.pageSize = result.size;
      this.totalElements = result.totalElements;
      this.totalPages = result.totalPages;
      this.totalAmount = Number(result.totalAmount ?? 0);
    } catch {
      this.errorMessage = `We could not load ${this.title.toLowerCase()}. Please refresh to try again.`;
    } finally {
      this.loading = false;
    }
  }

  async viewPdf(): Promise<void> {
    const blob = await this.fetchPdfBlob();
    if (!blob) return;
    this.revokePdfObjectUrl();
    this.pdfObjectUrl = URL.createObjectURL(blob);
    this.pdfSafeUrl = this.sanitizer?.bypassSecurityTrustResourceUrl(this.pdfObjectUrl);
    this.pdfModalOpen = true;
  }

  async downloadPdf(): Promise<void> {
    const blob = await this.fetchPdfBlob();
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    this.triggerDownload(url);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  downloadCurrentPdf(): void {
    if (!this.pdfObjectUrl) return;
    this.triggerDownload(this.pdfObjectUrl);
  }

  openPdfInNewTab(): void {
    if (!this.pdfObjectUrl) return;
    window.open(this.pdfObjectUrl, '_blank', 'noopener');
  }

  closePdfModal(): void {
    this.pdfModalOpen = false;
  }

  private async fetchPdfBlob(): Promise<Blob | null> {
    if (this.pdfLoading) return null;
    if (!this.hasValidDateRange) {
      this.pdfError = 'Select a valid From Date and To Date.';
      return null;
    }
    this.pdfLoading = true;
    this.pdfError = '';
    try {
      return await this.financeApi.tradeRegisterPdfBlob(this.registerType, this.fromDate, this.toDate);
    } catch (error) {
      this.pdfError = error instanceof Error ? error.message : `Unable to generate ${this.title.toLowerCase()} PDF.`;
      return null;
    } finally {
      this.pdfLoading = false;
    }
  }

  private triggerDownload(objectUrl: string): void {
    const prefix = this.registerType === 'purchase' ? 'purchase-register' : 'sales-register';
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = `${prefix}-${this.fromDate}-to-${this.toDate}.pdf`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  }

  private revokePdfObjectUrl(): void {
    if (this.pdfObjectUrl) {
      URL.revokeObjectURL(this.pdfObjectUrl);
      this.pdfObjectUrl = undefined;
      this.pdfSafeUrl = undefined;
    }
  }

  private static defaultToday(): string {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  private static defaultMonthStart(): string {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}-01`;
  }
}
