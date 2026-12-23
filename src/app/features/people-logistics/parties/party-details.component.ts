import { CommonModule, CurrencyPipe, DatePipe } from '@angular/common';
import { Component, OnDestroy, OnInit, Optional } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FinanceApiService, FinanceRecord } from '../../../common/services/finance-api.service';
import { TenantConfigService } from '../../../common/services/tenant-config.service';
import { PartyDirectoryRecord, TripApiService } from '../../../common/services/trip-api.service';
import { PartyLoadingSkeletonComponent } from './party-loading-skeleton.component';

type PartyType = 'buying' | 'selling';

@Component({
  selector: 'app-party-details',
  standalone: true,
  imports: [CommonModule, FormsModule, CurrencyPipe, DatePipe, RouterLink, PartyLoadingSkeletonComponent],
  templateUrl: './party-details.component.html',
  styleUrl: './party-details.component.css'
})
export class PartyDetailsComponent implements OnInit, OnDestroy {
  partyType: PartyType = 'buying';
  party?: PartyDirectoryRecord;
  orders: Record<string, unknown>[] = [];
  payments: FinanceRecord[] = [];
  activeTab: 'orders' | 'payments' = 'orders';
  readonly orderColumns = ['tripId', 'orderTypeId', 'qty', 'weight', 'rate', 'sales', 'createDate'];
  partyOrderTotal = 0;
  partyPaymentTotal = 0;
  loading = true;
  errorMessage = '';

  ledgerFromDate = PartyDetailsComponent.defaultMonthStart();
  ledgerToDate = PartyDetailsComponent.defaultToday();
  ledgerPdfLoading = false;
  ledgerPdfError = '';
  ledgerPdfModalOpen = false;
  ledgerPdfSafeUrl?: SafeResourceUrl;
  private ledgerPdfObjectUrl?: string;

  constructor(
    private readonly route: ActivatedRoute,
    private readonly tripsApi: TripApiService,
    private readonly financeApi: FinanceApiService,
    @Optional() private readonly tenantConfig?: TenantConfigService,
    @Optional() private readonly sanitizer?: DomSanitizer
  ) {}

  async ngOnInit(): Promise<void> {
    void this.tenantConfig?.ensureLoaded();
    this.partyType = this.route.snapshot.data['partyType'] === 'selling' ? 'selling' : 'buying';
    const partyId = this.route.snapshot.paramMap.get('partyId') ?? '';
    if (!/^\d+$/.test(partyId) || Number(partyId) < 1) {
      this.errorMessage = 'A valid party ID was not provided.';
      this.loading = false;
      return;
    }

    try {
      const partyTypeCode = this.partyType === 'buying' ? 'B' : 'S';
      const [parties, partyOrderTotal, partyPaymentTotal, orders, payments] = await Promise.all([
        this.partyType === 'buying' ? this.tripsApi.getBuyingParties() : this.tripsApi.getSellingParties(),
        this.tripsApi.getPartyOrderTotal(partyId, partyTypeCode),
        this.financeApi.sumCompletedPaymentsByParty(partyId, partyTypeCode),
        this.tripsApi.getPartyOrders(partyId, partyTypeCode),
        this.financeApi.paymentsForParty(partyId, partyTypeCode)
      ]);
      this.party = parties.find((party) => String(party.id) === partyId);
      if (!this.party) throw new Error('This party could not be found.');
      this.orders = orders;
      this.partyOrderTotal = partyOrderTotal;
      this.partyPaymentTotal = partyPaymentTotal;
      this.payments = payments.filter((payment) => payment['isDeleted'] !== true);

    } catch (error) {
      this.errorMessage = error instanceof Error ? error.message : 'Party details could not be loaded.';
    } finally {
      this.loading = false;
    }
  }

  ngOnDestroy(): void {
    this.revokeLedgerObjectUrl();
  }

  get ledgerPdfEnabled(): boolean {
    return !!this.tenantConfig?.isFeatureEnabled('party_ledger_pdf_enabled');
  }

  get ledgerReportTitle(): string {
    return this.partyType === 'selling' ? 'Customer Ledger Report' : 'Supplier Ledger Report';
  }

  async viewLedgerPdf(): Promise<void> {
    const blob = await this.fetchLedgerPdfBlob();
    if (!blob) return;
    this.revokeLedgerObjectUrl();
    this.ledgerPdfObjectUrl = URL.createObjectURL(blob);
    this.ledgerPdfSafeUrl = this.sanitizer?.bypassSecurityTrustResourceUrl(this.ledgerPdfObjectUrl);
    this.ledgerPdfModalOpen = true;
  }

  async downloadLedgerPdf(): Promise<void> {
    const blob = await this.fetchLedgerPdfBlob();
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    this.triggerDownload(url);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  downloadCurrentLedgerPdf(): void {
    if (!this.ledgerPdfObjectUrl) return;
    this.triggerDownload(this.ledgerPdfObjectUrl);
  }

  openLedgerPdfInNewTab(): void {
    if (!this.ledgerPdfObjectUrl) return;
    window.open(this.ledgerPdfObjectUrl, '_blank', 'noopener');
  }

  closeLedgerModal(): void {
    this.ledgerPdfModalOpen = false;
  }

  private async fetchLedgerPdfBlob(): Promise<Blob | null> {
    if (!this.party || this.ledgerPdfLoading) return null;
    if (!this.ledgerFromDate || !this.ledgerToDate || this.ledgerFromDate > this.ledgerToDate) {
      this.ledgerPdfError = 'Select a valid From Date and To Date.';
      return null;
    }
    this.ledgerPdfLoading = true;
    this.ledgerPdfError = '';
    try {
      return await this.tripsApi.getPartyLedgerPdfBlob(
        this.partyType,
        this.party.id,
        this.ledgerFromDate,
        this.ledgerToDate
      );
    } catch (error) {
      this.ledgerPdfError = error instanceof Error ? error.message : 'Unable to generate ledger PDF.';
      return null;
    } finally {
      this.ledgerPdfLoading = false;
    }
  }

  private triggerDownload(objectUrl: string): void {
    const safeParty = (this.party?.name ?? 'party')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'party';
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = `${safeParty}-ledger-${this.ledgerFromDate}-to-${this.ledgerToDate}.pdf`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  }

  private revokeLedgerObjectUrl(): void {
    if (this.ledgerPdfObjectUrl) {
      URL.revokeObjectURL(this.ledgerPdfObjectUrl);
      this.ledgerPdfObjectUrl = undefined;
      this.ledgerPdfSafeUrl = undefined;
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

  get partyLabel(): string {
    return this.partyType === 'buying' ? 'Sundry Creditors' : 'Sundry Debtors';
  }

  get paymentsTotal(): number {
    return this.partyPaymentTotal;
  }

  get transactionTotal(): number {
    return this.partyOrderTotal;
  }

  get dueTotal(): number {
    return (this.party?.outstanding ?? 0) + this.transactionTotal - this.paymentsTotal;
  }

  get transactionLabel(): string {
    return this.partyType === 'buying' ? 'Purchase' : 'Sales';
  }

  orderColumnLabel(column: string): string {
    const labels: Record<string, string> = {
      tripId: 'TRIP ID',
      orderTypeId: 'ORDER TYPE',
      qty: 'QTY',
      weight: 'WT',
      rate: 'RATE',
      sales: 'SALES',
      createDate: 'CREATED DATE'
    };
    return labels[column] ?? column;
  }

  orderValue(value: unknown, column: string, order: Record<string, unknown>): string {
    if (column === 'orderTypeId' && order['orderTypeName']) return String(order['orderTypeName']);
    if (column === 'tripId') return String(order['tripNumber'] || value || '—');
    if (column === 'sales') {
      const weight = Number(order['weight']);
      const rate = Number(order['rate']);
      return order['weight'] != null && order['weight'] !== '' &&
        order['rate'] != null && order['rate'] !== '' && Number.isFinite(weight * rate)
        ? `₹ ${Math.round(weight * rate)}`
        : '—';
    }
    if (value == null || value === '') return '—';
    return typeof value === 'object' ? JSON.stringify(value) ?? String(value) : String(value);
  }

  orderCreatedDate(order: Record<string, unknown>): string | null {
    const value = order['createDate'] ?? order['createdDate'] ?? order['createdAt'];
    return value == null || value === '' ? null : String(value);
  }

  paymentText(payment: FinanceRecord, ...keys: string[]): string {
    for (const key of keys) {
      const value = payment[key];
      if (value != null && value !== '') return String(value);
    }
    return '—';
  }

  paymentDate(payment: FinanceRecord): string | null {
    const value = payment['paymentDate'] ?? payment['date'] ?? payment['createdAt'];
    return value == null || value === '' ? null : String(value);
  }

  paymentAmount(payment: FinanceRecord): number {
    return this.money(payment, 'amount');
  }

  private money(record: FinanceRecord, ...keys: string[]): number {
    for (const key of keys) {
      const value = Number(record[key]);
      if (record[key] != null && Number.isFinite(value)) return value;
    }
    return 0;
  }
}
