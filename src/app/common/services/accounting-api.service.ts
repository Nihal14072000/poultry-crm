import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

export type VoucherType =
  | 'PAYMENT'
  | 'RECEIPT'
  | 'CONTRA'
  | 'JOURNAL'
  | 'SALES'
  | 'PURCHASE'
  | 'DEBIT_NOTE'
  | 'CREDIT_NOTE';

export interface AccountGroupView {
  id: number;
  name: string;
  nature: string;
  parentGroupId?: number | null;
  isSystem: boolean;
}

export interface AccountLedgerView {
  id: number;
  name: string;
  accountGroupId: number;
  groupName: string;
  nature: string;
  partyType?: string | null;
  partyId?: number | null;
  bankName?: string | null;
  accountNumber?: string | null;
  ifscCode?: string | null;
  openingBalance: number;
  openingType: 'DR' | 'CR';
  closingBalance: number;
  closingType: 'DR' | 'CR';
  isSystem: boolean;
  isActive: boolean;
}

export interface AccountingOverview {
  cashBalance: number;
  bankBalance: number;
  sundryDebtorsTotal: number;
  sundryCreditorsTotal: number;
  postedVouchersCount: number;
  groups: AccountGroupView[];
  ledgers: AccountLedgerView[];
}

export interface VoucherLineInput {
  ledgerId: number;
  debitAmount: number;
  creditAmount: number;
  lineNarration?: string;
}

export interface VoucherLineView {
  id: number;
  lineOrder: number;
  ledgerId: number;
  ledgerName: string;
  groupName: string;
  debitAmount: number;
  creditAmount: number;
  bankCleared: boolean;
  bankClearDate?: string | null;
  lineNarration?: string | null;
}

export interface VoucherView {
  id: number;
  voucherNo: string;
  voucherType: VoucherType | string;
  voucherDate: string;
  financialYear: string;
  referenceNo?: string | null;
  partyLedgerId?: number | null;
  partyLedgerName?: string | null;
  totalAmount: number;
  narration?: string | null;
  sourceType?: string | null;
  sourceId?: number | null;
  status: string;
  reversedByVoucherId?: number | null;
  reversalOfVoucherId?: number | null;
  lines: VoucherLineView[];
}

export interface CashBankAccountSummary {
  ledgerId: number;
  name: string;
  groupName: string;
  bankName?: string | null;
  accountNumber?: string | null;
  bookBalance: number;
  bookBalanceType: 'DR' | 'CR';
  reconciledBalance: number;
  reconciledBalanceType: 'DR' | 'CR';
  pendingEntriesCount: number;
}

export interface CashBankEntryView {
  voucherLineId: number;
  voucherId: number;
  voucherNo: string;
  voucherType: string;
  voucherDate: string;
  bankLedgerId: number;
  bankLedgerName: string;
  debitAmount: number;
  creditAmount: number;
  bankCleared: boolean;
  bankClearDate?: string | null;
  narration?: string | null;
}

export interface CashBankOverview {
  accounts: CashBankAccountSummary[];
  bankEntries: CashBankEntryView[];
}

export interface PartyLedgerSummaryRow {
  ledgerId: number;
  partyId?: number | null;
  partyName: string;
  partyType: 'SELLING' | 'BUYING' | string;
  openingBalance: number;
  openingType: 'DR' | 'CR';
  totalDebit: number;
  totalCredit: number;
  paymentsReceived: number;
  paymentsMade: number;
  closingBalance: number;
  closingType: 'DR' | 'CR';
  pendingOutstanding: number;
}

export interface PartyLedgerEntryView {
  date: string;
  voucherNo: string;
  voucherType: string;
  particulars: string;
  narration?: string | null;
  debitAmount: number;
  creditAmount: number;
  runningBalance: number;
  runningType: 'DR' | 'CR';
}

export interface PartyLedgerStatementView {
  summary: PartyLedgerSummaryRow;
  fromDate?: string | null;
  toDate?: string | null;
  entries: PartyLedgerEntryView[];
}

@Injectable({ providedIn: 'root' })
export class AccountingApiService {
  private readonly base = `${environment.apiUrl}/layer/accounting`;

  constructor(private readonly http: HttpClient) {}

  getOverview(): Promise<AccountingOverview> {
    return firstValueFrom(this.http.get<AccountingOverview>(`${this.base}/overview`));
  }

  saveLedger(payload: Partial<AccountLedgerView>): Promise<AccountLedgerView> {
    return firstValueFrom(this.http.post<AccountLedgerView>(`${this.base}/ledgers`, payload));
  }

  listVouchers(filters: { voucherType?: string; fromDate?: string; toDate?: string }): Promise<VoucherView[]> {
    const params: Record<string, string> = {};
    if (filters.voucherType) params['voucherType'] = filters.voucherType;
    if (filters.fromDate) params['fromDate'] = filters.fromDate;
    if (filters.toDate) params['toDate'] = filters.toDate;
    return firstValueFrom(this.http.get<VoucherView[]>(`${this.base}/vouchers`, { params }));
  }

  createVoucher(payload: {
    voucherType: VoucherType;
    voucherDate: string;
    referenceNo?: string;
    partyLedgerId?: number | null;
    narration?: string;
    lines: VoucherLineInput[];
  }): Promise<VoucherView> {
    return firstValueFrom(this.http.post<VoucherView>(`${this.base}/vouchers`, payload));
  }

  reverseVoucher(voucherId: number, payload: { reversalDate?: string; reason?: string }): Promise<VoucherView> {
    return firstValueFrom(this.http.post<VoucherView>(`${this.base}/vouchers/${voucherId}/reverse`, payload));
  }

  getCashBank(bankLedgerId?: number | null): Promise<CashBankOverview> {
    const params: Record<string, string | number> = {};
    if (bankLedgerId != null) params['bankLedgerId'] = bankLedgerId;
    return firstValueFrom(this.http.get<CashBankOverview>(`${this.base}/cash-bank`, { params }));
  }

  reconcileBankLine(payload: { voucherLineId: number; cleared: boolean; clearDate?: string }): Promise<void> {
    return firstValueFrom(this.http.post<void>(`${this.base}/cash-bank/reconcile`, payload));
  }

  listPartyLedgers(partyType?: 'SELLING' | 'BUYING' | ''): Promise<PartyLedgerSummaryRow[]> {
    const params: Record<string, string> = {};
    if (partyType) params['partyType'] = partyType;
    return firstValueFrom(this.http.get<PartyLedgerSummaryRow[]>(`${this.base}/party-ledgers`, { params }));
  }

  getPartyStatement(ledgerId: number, filters: { fromDate?: string; toDate?: string }): Promise<PartyLedgerStatementView> {
    const params: Record<string, string> = {};
    if (filters.fromDate) params['fromDate'] = filters.fromDate;
    if (filters.toDate) params['toDate'] = filters.toDate;
    return firstValueFrom(this.http.get<PartyLedgerStatementView>(`${this.base}/party-ledgers/${ledgerId}`, { params }));
  }
}
