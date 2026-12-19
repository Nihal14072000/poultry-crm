import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AccountLedgerView, AccountingApiService } from '../../common/services/accounting-api.service';
import {
  AuditLogView,
  LayerCommerceApiService,
  ReportTable
} from '../../common/services/layer-commerce-api.service';
import { LayerEggGrade, LayerFarmApiService, LayerGodown } from '../../common/services/layer-farm-api.service';
import { ToastService } from '../../common/services/toast.service';

interface ReportDefinition {
  key: string;
  label: string;
  group: 'Farm' | 'Inventory' | 'Financial';
}

@Component({
  selector: 'app-layer-reports',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './layer-reports.component.html',
  styleUrl: './layer-farm.css'
})
export class LayerReportsComponent implements OnInit {
  tab: 'reports' | 'audit' = 'reports';
  loading = false;
  exporting = false;

  readonly reports: ReportDefinition[] = [
    { key: 'daily-mortality', label: 'Daily Mortality Report', group: 'Farm' },
    { key: 'shed-wise-birds', label: 'Shed-wise Bird Report', group: 'Farm' },
    { key: 'bird-purchase-sales', label: 'Bird Purchase & Sales Report', group: 'Farm' },
    { key: 'daily-egg-production', label: 'Daily Egg Production Report', group: 'Farm' },
    { key: 'egg-grading', label: 'Egg Grading Report', group: 'Farm' },
    { key: 'feed-consumption', label: 'Feed Consumption Report', group: 'Farm' },
    { key: 'medicine-consumption', label: 'Medicine Consumption Report', group: 'Farm' },

    { key: 'egg-stock-register', label: 'Egg Stock Register', group: 'Inventory' },
    { key: 'feed-stock-register', label: 'Feed Stock Register', group: 'Inventory' },
    { key: 'medicine-stock-register', label: 'Medicine Stock Register', group: 'Inventory' },
    { key: 'bird-stock-register', label: 'Bird Stock Register', group: 'Inventory' },
    { key: 'stock-movement', label: 'Stock Movement Report', group: 'Inventory' },
    { key: 'stock-valuation', label: 'Stock Valuation Report', group: 'Inventory' },

    { key: 'cash-book', label: 'Cash Book', group: 'Financial' },
    { key: 'bank-book', label: 'Bank Book', group: 'Financial' },
    { key: 'day-book', label: 'Day Book', group: 'Financial' },
    { key: 'ledger-report', label: 'Ledger Report', group: 'Financial' },
    { key: 'trial-balance', label: 'Trial Balance', group: 'Financial' },
    { key: 'profit-and-loss', label: 'Profit and Loss Statement', group: 'Financial' },
    { key: 'balance-sheet', label: 'Balance Sheet', group: 'Financial' },
    { key: 'sales-register', label: 'Sales Register', group: 'Financial' },
    { key: 'purchase-register', label: 'Purchase Register', group: 'Financial' },
    { key: 'expense-report', label: 'Expense Report', group: 'Financial' },
    { key: 'sundry-debtors', label: 'Sundry Debtors Report', group: 'Financial' },
    { key: 'sundry-creditors', label: 'Sundry Creditors Report', group: 'Financial' },
    { key: 'outstanding-payments', label: 'Outstanding Payment Report', group: 'Financial' },
    { key: 'ageing-report', label: 'Receivables & Payables Ageing', group: 'Financial' }
  ];

  selectedKey = 'daily-egg-production';
  fromDate = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10);
  toDate = new Date().toISOString().slice(0, 10);
  ledgerId: number | null = null;
  godownId: number | null = null;
  gradeId: number | null = null;

  ledgers: AccountLedgerView[] = [];
  godowns: LayerGodown[] = [];
  grades: LayerEggGrade[] = [];
  activeReport: ReportTable | null = null;
  auditLogs: AuditLogView[] = [];

  constructor(
    private readonly api: LayerCommerceApiService,
    private readonly farmApi: LayerFarmApiService,
    private readonly accApi: AccountingApiService,
    private readonly toast: ToastService
  ) {}

  async ngOnInit(): Promise<void> {
    try {
      const [acc, godowns, grades, auditLogs] = await Promise.all([
        this.accApi.getOverview(),
        this.farmApi.listGodowns(),
        this.farmApi.listEggGrades(),
        this.api.listAuditLogs()
      ]);
      this.ledgers = acc.ledgers;
      this.godowns = godowns;
      this.grades = grades;
      this.auditLogs = auditLogs;
      if (this.ledgerId == null && this.ledgers.length) this.ledgerId = this.ledgers[0].id;
    } catch {
      // Ignore partial dropdown load failure
    }
    await this.loadReport();
  }

  get farmReports(): ReportDefinition[] {
    return this.reports.filter((r) => r.group === 'Farm');
  }

  get inventoryReports(): ReportDefinition[] {
    return this.reports.filter((r) => r.group === 'Inventory');
  }

  get financialReports(): ReportDefinition[] {
    return this.reports.filter((r) => r.group === 'Financial');
  }

  async selectMonthPreset(): Promise<void> {
    const now = new Date();
    this.fromDate = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
    this.toDate = now.toISOString().slice(0, 10);
    await this.loadReport();
  }

  async selectYearPreset(): Promise<void> {
    const now = new Date();
    const fy = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
    this.fromDate = `${fy}-04-01`;
    this.toDate = now.toISOString().slice(0, 10);
    await this.loadReport();
  }

  async loadReport(): Promise<void> {
    this.loading = true;
    try {
      this.activeReport = await this.api.getReport(this.selectedKey, {
        fromDate: this.fromDate,
        toDate: this.toDate,
        ledgerId: this.ledgerId,
        godownId: this.godownId,
        gradeId: this.gradeId
      });
    } catch {
      this.toast.error('Unable to generate report.');
    } finally {
      this.loading = false;
    }
  }

  async exportReport(format: 'pdf' | 'xlsx'): Promise<void> {
    this.exporting = true;
    try {
      const blob = await this.api.downloadReport(this.selectedKey, format, {
        fromDate: this.fromDate,
        toDate: this.toDate,
        ledgerId: this.ledgerId,
        godownId: this.godownId,
        gradeId: this.gradeId
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${this.selectedKey}.${format}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      this.toast.error(`Unable to export ${format.toUpperCase()} report.`);
    } finally {
      this.exporting = false;
    }
  }

  async refreshAudit(): Promise<void> {
    this.auditLogs = await this.api.listAuditLogs();
  }
}
