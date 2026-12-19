import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface PurchaseLineInput {
  itemType: 'BIRD' | 'FEED' | 'MEDICINE' | 'MATERIAL';
  itemId?: number | null;
  batchId?: number | null;
  shedId?: number | null;
  description?: string;
  qty: number;
  rate: number;
  gstPercent: number;
}

export interface PurchaseLineView extends PurchaseLineInput {
  id: number;
  itemLabel: string;
  lineAmount: number;
  gstAmount: number;
  lineTotal: number;
}

export interface PurchaseView {
  id: number;
  invoiceNo: string;
  purchaseDate: string;
  buyingPartyId?: number | null;
  supplierName: string;
  paymentMode: 'CASH' | 'BANK' | 'CREDIT' | string;
  cashBankLedgerId?: number | null;
  paymentStatus: string;
  subtotal: number;
  gstAmount: number;
  totalAmount: number;
  voucherId?: number | null;
  status: string;
  notes?: string | null;
  lines: PurchaseLineView[];
}

export interface SaleLineInput {
  saleType: 'EGG' | 'BIRD' | 'OTHER';
  eggGradeId?: number | null;
  godownId?: number | null;
  batchId?: number | null;
  shedId?: number | null;
  description?: string;
  qty: number;
  rate: number;
  gstPercent: number;
}

export interface SaleLineView extends SaleLineInput {
  id: number;
  itemLabel: string;
  lineAmount: number;
  gstAmount: number;
  lineTotal: number;
}

export interface SaleView {
  id: number;
  invoiceNo: string;
  saleDate: string;
  sellingPartyId?: number | null;
  customerName: string;
  paymentMode: 'CASH' | 'BANK' | 'CREDIT' | string;
  cashBankLedgerId?: number | null;
  paymentStatus: string;
  subtotal: number;
  gstAmount: number;
  totalAmount: number;
  voucherId?: number | null;
  status: string;
  notes?: string | null;
  lines: SaleLineView[];
}

export interface LayerExpenseView {
  id: number;
  expenseDate: string;
  category: string;
  amount: number;
  paymentMode: 'CASH' | 'BANK' | string;
  cashBankLedgerId: number;
  cashBankLedgerName: string;
  expenseLedgerId: number;
  expenseLedgerName: string;
  description?: string | null;
  attachmentRef?: string | null;
  voucherId?: number | null;
  status: string;
}

export interface AlertView {
  severity: 'HIGH' | 'MEDIUM' | 'LOW' | string;
  category: string;
  title: string;
  detail: string;
}

export interface ExecutiveDashboardView {
  fromDate: string;
  toDate: string;
  totalBirdsAvailable: number;
  currentBirdStock: number;
  periodMortality: number;
  periodEggsProduced: number;
  totalEggsAvailableInStock: number;
  periodFeedConsumed: number;
  periodMedicineConsumed: number;
  periodEggSalesQty: number;
  periodEggSalesValue: number;
  periodPurchaseValue: number;
  periodSalesValue: number;
  cashBalance: number;
  bankBalance: number;
  customerOutstanding: number;
  supplierOutstanding: number;
  periodFarmExpenses: number;
  alerts: AlertView[];
}

export interface AuditLogView {
  id: number;
  action: string;
  entityType: string;
  entityId?: number | null;
  summary: string;
  performedBy?: string | null;
  createdAt: string;
}

export interface ReportTable {
  reportKey: string;
  title: string;
  subtitle: string;
  columns: string[];
  rows: string[][];
  totalsRow: string[];
}

@Injectable({ providedIn: 'root' })
export class LayerCommerceApiService {
  private readonly base = `${environment.apiUrl}/layer`;

  constructor(private readonly http: HttpClient) {}

  getDashboard(fromDate?: string, toDate?: string): Promise<ExecutiveDashboardView> {
    const params: Record<string, string> = {};
    if (fromDate) params['fromDate'] = fromDate;
    if (toDate) params['toDate'] = toDate;
    return firstValueFrom(this.http.get<ExecutiveDashboardView>(`${this.base}/dashboard`, { params }));
  }

  listPurchases(): Promise<PurchaseView[]> {
    return firstValueFrom(this.http.get<PurchaseView[]>(`${this.base}/purchases`));
  }

  createPurchase(payload: {
    invoiceNo?: string;
    purchaseDate: string;
    buyingPartyId?: number | null;
    paymentMode: 'CASH' | 'BANK' | 'CREDIT';
    cashBankLedgerId?: number | null;
    paymentStatus: string;
    notes?: string;
    lines: PurchaseLineInput[];
  }): Promise<PurchaseView> {
    return firstValueFrom(this.http.post<PurchaseView>(`${this.base}/purchases`, payload));
  }

  cancelPurchase(id: number): Promise<PurchaseView> {
    return firstValueFrom(this.http.post<PurchaseView>(`${this.base}/purchases/${id}/cancel`, {}));
  }

  listSales(): Promise<SaleView[]> {
    return firstValueFrom(this.http.get<SaleView[]>(`${this.base}/sales`));
  }

  createSale(payload: {
    invoiceNo?: string;
    saleDate: string;
    sellingPartyId?: number | null;
    paymentMode: 'CASH' | 'BANK' | 'CREDIT';
    cashBankLedgerId?: number | null;
    paymentStatus: string;
    notes?: string;
    lines: SaleLineInput[];
  }): Promise<SaleView> {
    return firstValueFrom(this.http.post<SaleView>(`${this.base}/sales`, payload));
  }

  cancelSale(id: number): Promise<SaleView> {
    return firstValueFrom(this.http.post<SaleView>(`${this.base}/sales/${id}/cancel`, {}));
  }

  listExpenses(): Promise<LayerExpenseView[]> {
    return firstValueFrom(this.http.get<LayerExpenseView[]>(`${this.base}/expenses`));
  }

  createExpense(payload: {
    expenseDate: string;
    category: string;
    amount: number;
    paymentMode: 'CASH' | 'BANK';
    cashBankLedgerId?: number | null;
    expenseLedgerId?: number | null;
    description?: string;
    attachmentRef?: string;
  }): Promise<LayerExpenseView> {
    return firstValueFrom(this.http.post<LayerExpenseView>(`${this.base}/expenses`, payload));
  }

  cancelExpense(id: number): Promise<LayerExpenseView> {
    return firstValueFrom(this.http.post<LayerExpenseView>(`${this.base}/expenses/${id}/cancel`, {}));
  }

  listAuditLogs(): Promise<AuditLogView[]> {
    return firstValueFrom(this.http.get<AuditLogView[]>(`${this.base}/audit-logs`));
  }

  getReport(
    reportKey: string,
    filters: { fromDate?: string; toDate?: string; ledgerId?: number | null; godownId?: number | null; gradeId?: number | null }
  ): Promise<ReportTable> {
    const params = this.buildReportParams(filters);
    return firstValueFrom(this.http.get<ReportTable>(`${this.base}/reports/${reportKey}`, { params }));
  }

  downloadReport(
    reportKey: string,
    format: 'pdf' | 'xlsx',
    filters: { fromDate?: string; toDate?: string; ledgerId?: number | null; godownId?: number | null; gradeId?: number | null }
  ): Promise<Blob> {
    const params = { ...this.buildReportParams(filters), format };
    return firstValueFrom(this.http.get(`${this.base}/reports/${reportKey}/export`, { params, responseType: 'blob' }));
  }

  private buildReportParams(filters: {
    fromDate?: string;
    toDate?: string;
    ledgerId?: number | null;
    godownId?: number | null;
    gradeId?: number | null;
  }): Record<string, string | number> {
    const params: Record<string, string | number> = {};
    if (filters.fromDate) params['fromDate'] = filters.fromDate;
    if (filters.toDate) params['toDate'] = filters.toDate;
    if (filters.ledgerId != null) params['ledgerId'] = filters.ledgerId;
    if (filters.godownId != null) params['godownId'] = filters.godownId;
    if (filters.gradeId != null) params['gradeId'] = filters.gradeId;
    return params;
  }
}
