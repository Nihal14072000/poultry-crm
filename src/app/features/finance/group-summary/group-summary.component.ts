import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  FinanceApiService,
  GroupSummaryPage,
  GroupSummaryRow,
  GroupSummaryTotals,
  PartyGroupType
} from '../../../common/services/finance-api.service';
import { PartyLoadingSkeletonComponent } from '../../people-logistics/parties/party-loading-skeleton.component';

@Component({
  selector: 'app-group-summary',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, PartyLoadingSkeletonComponent],
  templateUrl: './group-summary.component.html',
  styleUrl: './group-summary.component.css'
})
export class GroupSummaryComponent implements OnInit {
  private static readonly EMPTY_TOTALS: GroupSummaryTotals = {
    openingBalance: 0,
    debit: 0,
    credit: 0,
    closingBalance: 0,
    highLowBalance: 0
  };

  group: PartyGroupType = 'DEBTORS';
  fromDate = GroupSummaryComponent.defaultFinancialYearStart();
  toDate = GroupSummaryComponent.defaultToday();
  search = '';

  rows: GroupSummaryRow[] = [];
  grandTotal: GroupSummaryTotals = { ...GroupSummaryComponent.EMPTY_TOTALS };
  page = 0;
  pageSize = 25;
  totalElements = 0;
  totalPages = 0;

  loading = true;
  exportLoading = false;
  errorMessage = '';
  exportError = '';

  constructor(private readonly financeApi: FinanceApiService) {}

  ngOnInit(): void {
    void this.loadRows(0);
  }

  get groupTitle(): string {
    return this.group === 'CREDITORS' ? 'Sundry Creditors' : 'Sundry Debtors';
  }

  get hasValidDateRange(): boolean {
    return Boolean(this.fromDate && this.toDate && this.fromDate <= this.toDate);
  }

  get rangeStart(): number {
    return this.totalElements === 0 ? 0 : this.page * this.pageSize + 1;
  }

  get rangeEnd(): number {
    return Math.min((this.page + 1) * this.pageSize, this.totalElements);
  }

  partyLink(row: GroupSummaryRow): string[] {
    const segment = this.group === 'CREDITORS' ? 'buying-parties' : 'selling-parties';
    return ['/people-logistics', segment, String(row.partyId)];
  }

  formatAmount(value: number | null | undefined): string {
    const num = Number(value ?? 0);
    const safe = Number.isFinite(num) ? Math.abs(num) : 0;
    return safe.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  formatSignedBalance(value: number | null | undefined): string {
    const num = Number(value ?? 0);
    if (!Number.isFinite(num) || Math.abs(num) < 0.005) {
      return '0.00';
    }
    const suffix = num > 0 ? 'Dr' : 'Cr';
    const formatted = Math.abs(num).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return `${formatted} ${suffix}`;
  }

  formatDifference(value: number | null | undefined): string {
    const num = Number(value ?? 0);
    if (!Number.isFinite(num) || Math.abs(num) < 0.005) {
      return '0.00';
    }
    const formatted = Math.abs(num).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return num < 0 ? `-${formatted}` : formatted;
  }

  async selectGroup(nextGroup: PartyGroupType): Promise<void> {
    if (this.group === nextGroup) return;
    this.group = nextGroup;
    await this.loadRows(0);
  }

  async applyFilters(): Promise<void> {
    await this.loadRows(0);
  }

  async changePageSize(size: number): Promise<void> {
    this.pageSize = Number(size) || 25;
    await this.loadRows(0);
  }

  async loadRows(targetPage = this.page): Promise<void> {
    this.exportError = '';
    if (!this.hasValidDateRange) {
      this.loading = false;
      this.rows = [];
      this.totalElements = 0;
      this.totalPages = 0;
      this.grandTotal = { ...GroupSummaryComponent.EMPTY_TOTALS };
      this.errorMessage = 'Select a valid From Date and To Date.';
      return;
    }

    this.loading = true;
    this.errorMessage = '';
    try {
      const result: GroupSummaryPage = await this.financeApi.groupSummaryPage(
        this.group,
        this.fromDate,
        this.toDate,
        this.search,
        targetPage,
        this.pageSize
      );
      this.rows = result.items ?? [];
      this.page = result.page;
      this.pageSize = result.size;
      this.totalElements = result.totalElements;
      this.totalPages = result.totalPages;
      this.grandTotal = result.grandTotal ?? { ...GroupSummaryComponent.EMPTY_TOTALS };
    } catch (err) {
      const httpErr = err as HttpErrorResponse;
      this.errorMessage = httpErr.error?.message || httpErr.message || 'Unable to load group summary.';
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
      const blob = await this.financeApi.groupSummaryExcelBlob(
        this.group,
        this.fromDate,
        this.toDate,
        this.search
      );
      const url = URL.createObjectURL(blob);
      const slug = this.group === 'CREDITORS' ? 'creditors' : 'debtors';
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `group-summary-${slug}-${this.fromDate}-to-${this.toDate}.xlsx`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      const httpErr = err as HttpErrorResponse;
      this.exportError = httpErr.error?.message || httpErr.message || 'Unable to export group summary Excel.';
    } finally {
      this.exportLoading = false;
    }
  }

  private static defaultFinancialYearStart(): string {
    const now = new Date();
    const year = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
    return `${year}-04-01`;
  }

  private static defaultToday(): string {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }
}
