import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

export type PaymentType = 'BUYER_RECEIPT' | 'SELLER_PAYOUT';
export type PaymentMethod = 'BANK_TRANSFER' | 'CASH' | 'CHEQUE' | 'UPI' | 'CARD' | 'OTHER';
export type PaymentStatus = 'PENDING' | 'COMPLETED' | 'FAILED' | 'VOID';
export interface FinanceRecord { [key: string]: unknown; }

export interface TradeRegisterRow {
  date: string | null;
  partyId: number | null;
  partyName: string;
  orderType: string;
  qty: number | null;
  weight: number | null;
  rate: number | null;
  amount: number | null;
}

export interface TradeRegisterPage {
  items: TradeRegisterRow[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  totalAmount: number;
}

export type PartyGroupType = 'DEBTORS' | 'CREDITORS';

export interface GroupSummaryRow {
  partyId: number;
  partyName: string;
  openingBalance: number;
  debit: number;
  credit: number;
  closingBalance: number;
  highLowBalance: number;
}

export interface GroupSummaryTotals {
  openingBalance: number;
  debit: number;
  credit: number;
  closingBalance: number;
  highLowBalance: number;
}

export interface GroupSummaryPage {
  group: PartyGroupType;
  groupLabel: string;
  fromDate: string;
  toDate: string;
  items: GroupSummaryRow[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  grandTotal: GroupSummaryTotals;
}

export interface PaymentInput {
  paymentType: PaymentType;
  partyId: number;
  partyRole?: 'BUYING' | 'SELLING';
  amount: number;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  reference?: string;
  billNumber?: string;
  status: PaymentStatus;
  note?: string;
  tripId?: number;
}

@Injectable({ providedIn: 'root' })
export class FinanceApiService {
  private readonly baseUrl = environment.apiUrl;

  constructor(private readonly http: HttpClient) {}

  payments(): Promise<FinanceRecord[]> { return this.getList(`${this.baseUrl}/payments/retrieve`).then(rows => rows.map(row => this.paymentRow(row))); }
  paymentsPage(filter: {
    page?: number;
    size?: number;
    tripId?: string;
    status?: string;
    paymentType?: string;
    partyId?: string;
    partyTyp?: 'B' | 'S';
    query?: string;
  } = {}): Promise<{ items: FinanceRecord[]; page: number; size: number; totalElements: number; totalPages: number }> {
    return firstValueFrom(this.http.get<{
      items: FinanceRecord[];
      page: number;
      size: number;
      totalElements: number;
      totalPages: number;
    }>(`${this.baseUrl}/payments/retrieve/paged`, {
      params: this.params({
        page: filter.page !== undefined ? String(filter.page) : undefined,
        size: filter.size !== undefined ? String(filter.size) : undefined,
        tripId: filter.tripId,
        status: filter.status,
        paymentType: filter.paymentType,
        partyId: filter.partyId,
        partyTyp: filter.partyTyp,
        query: filter.query
      })
    })).then(res => ({
      ...res,
      items: (res.items ?? []).map(row => this.paymentRow(row))
    }));
  }
  async paymentsForParty(partyId: string, partyTyp: 'B' | 'S'): Promise<FinanceRecord[]> {
    const first = await this.paymentsPage({ page: 0, size: 100, partyId, partyTyp });
    if (first.totalPages <= 1) return first.items;
    const rest = await Promise.all(
      Array.from({ length: first.totalPages - 1 }, (_, i) =>
        this.paymentsPage({ page: i + 1, size: 100, partyId, partyTyp }).then(res => res.items)
      )
    );
    return [first.items, ...rest].flat();
  }
  sumCompletedPaymentsByParty(partyId: string, partyType: 'B' | 'S'): Promise<number> {
    return firstValueFrom(this.http.get<number | string | FinanceRecord>(`${this.baseUrl}/payments/party/sum`, {
      params: this.params({ partyId, partyType })
    })).then((response) => {
      if (typeof response === 'number' || typeof response === 'string') return Number(response) || 0;
      const row = this.camelCaseRow(response);
      const value = row['completedAmount'] ?? row['totalAmount'] ?? row['total'] ?? row['sum'] ?? row['amount'];
      const total = Number(value);
      return Number.isFinite(total) ? total : 0;
    });
  }
  paymentsForTrip(tripId: string): Promise<FinanceRecord[]> {
    return this.getList(`${this.baseUrl}/payments/trip/${encodeURIComponent(tripId)}/retrieve`).then(rows => rows.map(row => this.paymentRow(row)));
  }
  payment(id: string): Promise<FinanceRecord> { return firstValueFrom(this.http.get<FinanceRecord>(`${this.baseUrl}/payments/${encodeURIComponent(id)}/retrieve`)); }
  createPayment(input: PaymentInput): Promise<FinanceRecord> {
    const { partyId, partyRole, reference, ...payment } = input;
    return firstValueFrom(this.http.post<FinanceRecord>(`${this.baseUrl}/payments`, {
      ...payment,
      ...this.partyIdPayload(partyId, partyRole, input.paymentType),
      externalReference: reference
    })).then(row => this.paymentRow(row));
  }
  updatePayment(id: string, input: Omit<Partial<PaymentInput>, 'status'> & { status?: PaymentStatus; isDeleted?: boolean; isActive?: boolean }): Promise<FinanceRecord> {
    const { partyId, partyRole, reference, ...payment } = input;
    return firstValueFrom(this.http.put<FinanceRecord>(`${this.baseUrl}/payments/${encodeURIComponent(id)}`, {
      ...payment,
      ...(partyId !== undefined && (partyRole || input.paymentType)
        ? this.partyIdPayload(partyId, partyRole, input.paymentType)
        : {}),
      ...(reference !== undefined ? { externalReference: reference } : {})
    })).then(row => this.paymentRow(row));
  }

  private partyIdPayload(
    partyId: number,
    partyRole?: 'BUYING' | 'SELLING',
    paymentType?: PaymentType
  ): { buyingPartyId?: number; sellingPartyId?: number } {
    const isBuyingParty = partyRole === 'BUYING' || (!partyRole && paymentType === 'SELLER_PAYOUT');
    return isBuyingParty ? { buyingPartyId: partyId } : { sellingPartyId: partyId };
  }
  deletePayment(id: string): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${this.baseUrl}/payments/${encodeURIComponent(id)}`));
  }
  settlements(tripId?: string): Promise<FinanceRecord[]> {
    const path = tripId ? `${this.baseUrl}/finance/trips/${encodeURIComponent(tripId)}/settlements` : `${this.baseUrl}/finance/settlements`;
    return this.getList(path);
  }
  createSettlement(input: FinanceRecord): Promise<FinanceRecord> { return firstValueFrom(this.http.post<FinanceRecord>(`${this.baseUrl}/finance/settlements`, input)); }
  allocate(input: { paymentId: number; settlementId: number; amount: number }): Promise<FinanceRecord> {
    const { amount, ...allocation } = input;
    return firstValueFrom(this.http.post<FinanceRecord>(`${this.baseUrl}/finance/allocations`, { ...allocation, allocatedAmount: amount }));
  }
  receivables(filters: { tripId?: string; buyingPartyId?: string } = {}): Promise<FinanceRecord[]> {
    return this.getList(`${this.baseUrl}/finance/receivables`, filters).then(rows => rows.map(row => this.settlementRow(row, 'BUYER_RECEIPT')));
  }
  payables(filters: { tripId?: string; sellingPartyId?: string } = {}): Promise<FinanceRecord[]> {
    return this.getList(`${this.baseUrl}/finance/payables`, filters).then(rows => rows.map(row => this.settlementRow(row, 'SELLER_PAYOUT')));
  }
  async summary(filters: { buyingPartyId?: string; sellingPartyId?: string } = {}): Promise<FinanceRecord> {
    const row = await firstValueFrom(this.http.get<FinanceRecord>(`${this.baseUrl}/finance/summary`, { params: this.params(filters) }));
    return this.camelCaseRow(row);
  }
  async tripSummary(tripId: string): Promise<FinanceRecord> {
    const rows = await this.getList(`${this.baseUrl}/finance/trips/summary`, { tripId });
    const row = this.camelCaseRow(rows[0] ?? {});
    return { ...row, collections: row['totalReceived'], payouts: row['totalPaidToSellers'], brokerage: row['brokerageAssessed'] };
  }

  private params(values: Record<string, string | undefined>): HttpParams {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(values)) if (value) params = params.set(key, value);
    return params;
  }

  private async getList(url: string, values: Record<string, string | undefined> = {}): Promise<FinanceRecord[]> {
    const response = await firstValueFrom(this.http.get<FinanceRecord[] | { items?: FinanceRecord[]; data?: FinanceRecord[] }>(url, { params: this.params(values) }));
    return Array.isArray(response) ? response : response.items ?? response.data ?? [];
  }

  private paymentRow(row: FinanceRecord): FinanceRecord {
    // Normalize both camelCase and snake_case API responses before consumers
    // filter by trip, payment type, status, or deletion state.
    const value = this.camelCaseRow(row);
    const paymentType = String(value['paymentType'] ?? value['type'] ?? '').trim().toUpperCase();
    const status = String(value['status'] ?? '').trim().toUpperCase();
    const buyingPartyId = value['buyingPartyId'];
    const sellingPartyId = value['sellingPartyId'];
    const trip = value['trip'];
    return {
      ...value,
      ...(paymentType ? { paymentType } : {}),
      ...(status ? { status } : {}),
      tripId: value['tripId'] ?? (trip && typeof trip === 'object' ? (trip as FinanceRecord)['id'] : undefined),
      tripNumber: value['tripNumber'] ?? (trip && typeof trip === 'object' ? (trip as FinanceRecord)['tripNumber'] : undefined),
      reference: value['externalReference'] ?? value['reference'],
      billNumber: value['billNumber'],
      partyId: value['partyId'] ?? buyingPartyId ?? sellingPartyId,
      ...(buyingPartyId != null || sellingPartyId != null
        ? { partyRole: buyingPartyId != null ? 'BUYING' : 'SELLING' }
        : {})
    };
  }

  private settlementRow(row: FinanceRecord, settlementType: PaymentType): FinanceRecord {
    const value = this.camelCaseRow(row);
    const buyer = settlementType === 'BUYER_RECEIPT';
    return {
      ...value,
      id: value['settlementId'],
      settlementType,
      amountDue: buyer ? value['buyerDueAmount'] : undefined,
      amountPayable: buyer ? undefined : value['sellerDueAmount'],
      amountReceived: buyer ? value['receivedAmount'] : undefined,
      amountPaid: buyer ? undefined : value['paidAmount'],
      outstandingBalance: value['outstandingAmount'],
      brokerage: value['brokerageAmount'],
      buyerName: value['buyingPartyName'],
      sellerName: value['sellingPartyName'],
      status: value['balanceStatus']
    };
  }

  private camelCaseRow(row: FinanceRecord): FinanceRecord {
    return Object.fromEntries(Object.entries(row).map(([key, value]) => [key.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase()), value]));
  }

  salesRegisterPage(page = 0, size = 10, fromDate?: string, toDate?: string): Promise<TradeRegisterPage> {
    return firstValueFrom(
      this.http.get<TradeRegisterPage>(`${this.baseUrl}/finance/sales-register`, {
        params: this.params({ page: String(page), size: String(size), fromDate, toDate })
      })
    );
  }

  purchaseRegisterPage(page = 0, size = 10, fromDate?: string, toDate?: string): Promise<TradeRegisterPage> {
    return firstValueFrom(
      this.http.get<TradeRegisterPage>(`${this.baseUrl}/finance/purchase-register`, {
        params: this.params({ page: String(page), size: String(size), fromDate, toDate })
      })
    );
  }

  tradeRegisterPdfBlob(registerType: 'sales' | 'purchase', fromDate: string, toDate: string): Promise<Blob> {
    const segment = registerType === 'purchase' ? 'purchase-register' : 'sales-register';
    return firstValueFrom(
      this.http.get(`${this.baseUrl}/finance/${segment}/pdf`, {
        params: this.params({ fromDate, toDate }),
        responseType: 'blob'
      })
    );
  }

  tradeRegisterExcelBlob(registerType: 'sales' | 'purchase', fromDate: string, toDate: string): Promise<Blob> {
    const segment = registerType === 'purchase' ? 'purchase-register' : 'sales-register';
    return firstValueFrom(
      this.http.get(`${this.baseUrl}/finance/${segment}/excel`, {
        params: this.params({ fromDate, toDate }),
        responseType: 'blob'
      })
    );
  }

  salesRegisterMultiItemExcelBlob(fromDate: string, toDate: string): Promise<Blob> {
    return this.tradeRegisterMultiItemExcelBlob('sales', fromDate, toDate);
  }

  tradeRegisterMultiItemExcelBlob(registerType: 'sales' | 'purchase', fromDate: string, toDate: string): Promise<Blob> {
    const segment = registerType === 'purchase' ? 'purchase-register' : 'sales-register';
    return firstValueFrom(
      this.http.get(`${this.baseUrl}/finance/${segment}/multi-item-excel`, {
        params: this.params({ fromDate, toDate }),
        responseType: 'blob'
      })
    );
  }

  groupSummaryPage(
    group: PartyGroupType,
    fromDate: string,
    toDate: string,
    search = '',
    page = 0,
    size = 25
  ): Promise<GroupSummaryPage> {
    return firstValueFrom(
      this.http.get<GroupSummaryPage>(`${this.baseUrl}/finance/group-summary`, {
        params: this.params({
          group,
          fromDate,
          toDate,
          search: search.trim() || undefined,
          page: String(page),
          size: String(size)
        })
      })
    );
  }

  groupSummaryExcelBlob(
    group: PartyGroupType,
    fromDate: string,
    toDate: string,
    search = ''
  ): Promise<Blob> {
    return firstValueFrom(
      this.http.get(`${this.baseUrl}/finance/group-summary/excel`, {
        params: this.params({
          group,
          fromDate,
          toDate,
          search: search.trim() || undefined
        }),
        responseType: 'blob'
      })
    );
  }
}
