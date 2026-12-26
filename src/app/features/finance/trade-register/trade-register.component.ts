import { CommonModule, CurrencyPipe, DatePipe } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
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
export class TradeRegisterComponent implements OnInit {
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
  exportLoading = false;
  multiItemExportLoading = false;
  exportError = '';

  constructor(
    private readonly route: ActivatedRoute,
    private readonly financeApi: FinanceApiService
  ) {}

  ngOnInit(): void {
    this.registerType = this.route.snapshot.data['registerType'] === 'purchase' ? 'purchase' : 'sales';
    void this.loadRows(0);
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
    this.exportError = '';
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

  async downloadExcel(): Promise<void> {
    if (this.exportLoading) return;
    if (!this.hasValidDateRange) {
      this.exportError = 'Select a valid From Date and To Date.';
      return;
    }
    this.exportLoading = true;
    this.exportError = '';
    try {
      const blob = await this.financeApi.tradeRegisterExcelBlob(this.registerType, this.fromDate, this.toDate);
      const url = URL.createObjectURL(blob);
      const prefix = this.registerType === 'purchase' ? 'purchase-register' : 'sales-register';
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${prefix}-${this.fromDate}-to-${this.toDate}.xlsx`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      this.exportError = error instanceof Error ? error.message : `Unable to export ${this.title.toLowerCase()} Excel.`;
    } finally {
      this.exportLoading = false;
    }
  }

  async downloadMultiItemExcel(): Promise<void> {
    if (this.registerType !== 'sales' || this.multiItemExportLoading) return;
    if (!this.hasValidDateRange) {
      this.exportError = 'Select a valid From Date and To Date.';
      return;
    }
    this.multiItemExportLoading = true;
    this.exportError = '';
    try {
      const blob = await this.financeApi.salesRegisterMultiItemExcelBlob(this.fromDate, this.toDate);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `multi-item-sales-${this.fromDate}-to-${this.toDate}.xlsx`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      this.exportError = error instanceof Error ? error.message : 'Unable to export multi-item sales Excel.';
    } finally {
      this.multiItemExportLoading = false;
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
