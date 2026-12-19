import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AccountLedgerView, AccountingApiService } from '../../common/services/accounting-api.service';
import {
  LayerCommerceApiService,
  SaleLineInput,
  SaleView
} from '../../common/services/layer-commerce-api.service';
import {
  LayerBirdBatch,
  LayerEggGrade,
  LayerFarmApiService,
  LayerGodown,
  LayerShed
} from '../../common/services/layer-farm-api.service';
import { ToastService } from '../../common/services/toast.service';
import { PartyDirectoryRecord, TripApiService } from '../../common/services/trip-api.service';

@Component({
  selector: 'app-layer-sales',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './layer-sales.component.html',
  styleUrl: './layer-farm.css'
})
export class LayerSalesComponent implements OnInit {
  loading = false;
  saving = false;

  sales: SaleView[] = [];
  customers: PartyDirectoryRecord[] = [];
  grades: LayerEggGrade[] = [];
  godowns: LayerGodown[] = [];
  batches: LayerBirdBatch[] = [];
  sheds: LayerShed[] = [];
  cashBankLedgers: AccountLedgerView[] = [];

  form: {
    invoiceNo: string;
    saleDate: string;
    sellingPartyId: number | null;
    paymentMode: 'CREDIT' | 'CASH' | 'BANK';
    cashBankLedgerId: number | null;
    paymentStatus: 'UNPAID' | 'PAID' | 'PARTIAL';
    notes: string;
  } = {
    invoiceNo: '',
    saleDate: new Date().toISOString().slice(0, 10),
    sellingPartyId: null,
    paymentMode: 'CREDIT',
    cashBankLedgerId: null,
    paymentStatus: 'UNPAID',
    notes: ''
  };

  lines: SaleLineInput[] = [
    { saleType: 'EGG', eggGradeId: null, godownId: null, batchId: null, shedId: null, description: '', qty: 1, rate: 0, gstPercent: 0 }
  ];

  constructor(
    private readonly api: LayerCommerceApiService,
    private readonly farmApi: LayerFarmApiService,
    private readonly tripApi: TripApiService,
    private readonly accApi: AccountingApiService,
    private readonly toast: ToastService
  ) {}

  async ngOnInit(): Promise<void> {
    await this.loadAll();
  }

  get computedSubtotal(): number {
    return this.lines.reduce((s, l) => s + (Number(l.qty) || 0) * (Number(l.rate) || 0), 0);
  }

  get computedGst(): number {
    return this.lines.reduce((s, l) => {
      const base = (Number(l.qty) || 0) * (Number(l.rate) || 0);
      return s + (base * (Number(l.gstPercent) || 0)) / 100;
    }, 0);
  }

  get computedTotal(): number {
    return this.computedSubtotal + this.computedGst;
  }

  onModeChange(): void {
    this.form.paymentStatus = this.form.paymentMode === 'CREDIT' ? 'UNPAID' : 'PAID';
  }

  addLine(): void {
    this.lines = [
      ...this.lines,
      {
        saleType: 'EGG',
        eggGradeId: this.grades.find((g) => !g.isSystem)?.id ?? this.grades[0]?.id ?? null,
        godownId: this.godowns[0]?.id ?? null,
        batchId: null,
        shedId: null,
        description: '',
        qty: 1,
        rate: 0,
        gstPercent: 0
      }
    ];
  }

  removeLine(index: number): void {
    if (this.lines.length <= 1) return;
    this.lines = this.lines.filter((_, i) => i !== index);
  }

  onLineTypeChange(line: SaleLineInput): void {
    if (line.saleType === 'EGG') {
      line.eggGradeId = this.grades.find((g) => !g.isSystem)?.id ?? this.grades[0]?.id ?? null;
      line.godownId = this.godowns[0]?.id ?? null;
      line.batchId = null;
      line.shedId = null;
    } else if (line.saleType === 'BIRD') {
      line.eggGradeId = null;
      line.godownId = null;
      line.batchId = this.batches[0]?.id ?? null;
      line.shedId = this.sheds[0]?.id ?? null;
    } else {
      line.eggGradeId = null;
      line.godownId = null;
      line.batchId = null;
      line.shedId = null;
    }
  }

  async loadAll(): Promise<void> {
    this.loading = true;
    try {
      const [sales, customersPage, grades, godowns, batches, sheds, acc] = await Promise.all([
        this.api.listSales(),
        this.tripApi.getPartiesPage('selling', 0, 100),
        this.farmApi.listEggGrades(),
        this.farmApi.listGodowns(),
        this.farmApi.listBatches(),
        this.farmApi.listSheds(),
        this.accApi.getOverview()
      ]);
      this.sales = sales;
      this.customers = customersPage.items;
      this.grades = grades;
      this.godowns = godowns;
      this.batches = batches;
      this.sheds = sheds;
      this.cashBankLedgers = acc.ledgers.filter((l) => l.groupName === 'Cash-in-Hand' || l.groupName === 'Bank Accounts');
      if (this.form.sellingPartyId == null && this.customers.length) {
        this.form.sellingPartyId = Number(this.customers[0]['_demoId']);
      }
      if (this.form.cashBankLedgerId == null && this.cashBankLedgers.length) {
        this.form.cashBankLedgerId = this.cashBankLedgers[0].id;
      }
      if (this.lines[0] && this.lines[0].saleType === 'EGG' && this.lines[0].eggGradeId == null) {
        this.lines[0].eggGradeId = this.grades.find((g) => !g.isSystem)?.id ?? this.grades[0]?.id ?? null;
        this.lines[0].godownId = this.godowns[0]?.id ?? null;
      }
    } catch {
      this.toast.error('Failed to load sales data.');
    } finally {
      this.loading = false;
    }
  }

  async saveSale(): Promise<void> {
    this.saving = true;
    try {
      await this.api.createSale({
        ...this.form,
        lines: this.lines
      });
      this.toast.success('Sale posted — stock deducted & customer ledger updated.');
      this.form.invoiceNo = '';
      this.form.notes = '';
      this.lines = [{
        saleType: 'EGG',
        eggGradeId: this.grades.find((g) => !g.isSystem)?.id ?? this.grades[0]?.id ?? null,
        godownId: this.godowns[0]?.id ?? null,
        batchId: null,
        shedId: null,
        description: '',
        qty: 1,
        rate: 0,
        gstPercent: 0
      }];
      await this.loadAll();
    } catch (e: unknown) {
      const err = e as { error?: { message?: string }; message?: string };
      this.toast.error(err?.error?.message || err?.message || 'Could not post sale.');
    } finally {
      this.saving = false;
    }
  }

  async cancelSale(s: SaleView): Promise<void> {
    try {
      await this.api.cancelSale(s.id);
      this.toast.success(`Sale ${s.invoiceNo} cancelled with stock & accounting reversal.`);
      await this.loadAll();
    } catch (e: unknown) {
      const err = e as { error?: { message?: string }; message?: string };
      this.toast.error(err?.error?.message || err?.message || 'Could not cancel sale.');
    }
  }
}
