import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AccountLedgerView, AccountingApiService } from '../../common/services/accounting-api.service';
import {
  LayerCommerceApiService,
  PurchaseLineInput,
  PurchaseView
} from '../../common/services/layer-commerce-api.service';
import {
  LayerBirdBatch,
  LayerFarmApiService,
  LayerItem,
  LayerShed
} from '../../common/services/layer-farm-api.service';
import { ToastService } from '../../common/services/toast.service';
import { PartyDirectoryRecord, TripApiService } from '../../common/services/trip-api.service';

@Component({
  selector: 'app-layer-purchases',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './layer-purchases.component.html',
  styleUrl: './layer-farm.css'
})
export class LayerPurchasesComponent implements OnInit {
  loading = false;
  saving = false;

  purchases: PurchaseView[] = [];
  suppliers: PartyDirectoryRecord[] = [];
  items: LayerItem[] = [];
  batches: LayerBirdBatch[] = [];
  sheds: LayerShed[] = [];
  cashBankLedgers: AccountLedgerView[] = [];

  form: {
    invoiceNo: string;
    purchaseDate: string;
    buyingPartyId: number | null;
    paymentMode: 'CREDIT' | 'CASH' | 'BANK';
    cashBankLedgerId: number | null;
    paymentStatus: 'UNPAID' | 'PAID' | 'PARTIAL';
    notes: string;
  } = {
    invoiceNo: '',
    purchaseDate: new Date().toISOString().slice(0, 10),
    buyingPartyId: null,
    paymentMode: 'CREDIT',
    cashBankLedgerId: null,
    paymentStatus: 'UNPAID',
    notes: ''
  };

  lines: PurchaseLineInput[] = [
    { itemType: 'FEED', itemId: null, batchId: null, shedId: null, description: '', qty: 1, rate: 0, gstPercent: 0 }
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

  itemsForType(type: PurchaseLineInput['itemType']): LayerItem[] {
    return this.items.filter((i) => i.category === type);
  }

  onModeChange(): void {
    this.form.paymentStatus = this.form.paymentMode === 'CREDIT' ? 'UNPAID' : 'PAID';
  }

  addLine(): void {
    this.lines = [
      ...this.lines,
      { itemType: 'FEED', itemId: null, batchId: null, shedId: null, description: '', qty: 1, rate: 0, gstPercent: 0 }
    ];
  }

  removeLine(index: number): void {
    if (this.lines.length <= 1) return;
    this.lines = this.lines.filter((_, i) => i !== index);
  }

  onLineTypeChange(line: PurchaseLineInput): void {
    if (line.itemType === 'BIRD') {
      line.itemId = null;
      line.batchId = this.batches[0]?.id ?? null;
      line.shedId = this.sheds[0]?.id ?? null;
    } else {
      line.batchId = null;
      line.shedId = null;
      line.itemId = this.itemsForType(line.itemType)[0]?.id ?? null;
    }
  }

  async loadAll(): Promise<void> {
    this.loading = true;
    try {
      const [purchases, suppliersPage, items, batches, sheds, acc] = await Promise.all([
        this.api.listPurchases(),
        this.tripApi.getPartiesPage('buying', 0, 100),
        this.farmApi.listItems(),
        this.farmApi.listBatches(),
        this.farmApi.listSheds(),
        this.accApi.getOverview()
      ]);
      this.purchases = purchases;
      this.suppliers = suppliersPage.items;
      this.items = items;
      this.batches = batches;
      this.sheds = sheds;
      this.cashBankLedgers = acc.ledgers.filter((l) => l.groupName === 'Cash-in-Hand' || l.groupName === 'Bank Accounts');
      if (this.form.buyingPartyId == null && this.suppliers.length) {
        this.form.buyingPartyId = Number(this.suppliers[0]['_demoId']);
      }
      if (this.form.cashBankLedgerId == null && this.cashBankLedgers.length) {
        this.form.cashBankLedgerId = this.cashBankLedgers[0].id;
      }
      if (this.lines[0] && this.lines[0].itemId == null && this.itemsForType(this.lines[0].itemType).length) {
        this.lines[0].itemId = this.itemsForType(this.lines[0].itemType)[0].id;
      }
    } catch {
      this.toast.error('Failed to load purchase data.');
    } finally {
      this.loading = false;
    }
  }

  async savePurchase(): Promise<void> {
    this.saving = true;
    try {
      await this.api.createPurchase({
        ...this.form,
        lines: this.lines
      });
      this.toast.success('Purchase saved — inventory & supplier ledger updated.');
      this.form.invoiceNo = '';
      this.form.notes = '';
      this.lines = [{ itemType: 'FEED', itemId: this.itemsForType('FEED')[0]?.id ?? null, batchId: null, shedId: null, description: '', qty: 1, rate: 0, gstPercent: 0 }];
      await this.loadAll();
    } catch (e: unknown) {
      const err = e as { error?: { message?: string }; message?: string };
      this.toast.error(err?.error?.message || err?.message || 'Could not save purchase.');
    } finally {
      this.saving = false;
    }
  }

  async cancelPurchase(p: PurchaseView): Promise<void> {
    try {
      await this.api.cancelPurchase(p.id);
      this.toast.success(`Purchase ${p.invoiceNo} cancelled with stock & accounting reversal.`);
      await this.loadAll();
    } catch (e: unknown) {
      const err = e as { error?: { message?: string }; message?: string };
      this.toast.error(err?.error?.message || err?.message || 'Could not cancel purchase.');
    }
  }
}
