import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  AccountGroupView,
  AccountLedgerView,
  AccountingApiService,
  AccountingOverview,
  CashBankEntryView,
  CashBankOverview,
  PartyLedgerStatementView,
  PartyLedgerSummaryRow,
  VoucherLineInput,
  VoucherType,
  VoucherView
} from '../../common/services/accounting-api.service';
import { ToastService } from '../../common/services/toast.service';

type AccTab = 'vouchers' | 'cash-bank' | 'party-ledgers' | 'coa';

@Component({
  selector: 'app-layer-accounting',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './layer-accounting.component.html',
  styleUrl: './layer-farm.css'
})
export class LayerAccountingComponent implements OnInit {
  tab: AccTab = 'vouchers';
  loading = false;
  saving = false;

  overview: AccountingOverview | null = null;
  vouchers: VoucherView[] = [];
  cashBank: CashBankOverview | null = null;
  partySummaries: PartyLedgerSummaryRow[] = [];
  selectedStatement: PartyLedgerStatementView | null = null;
  expandedVoucherId: number | null = null;

  voucherTypes: Array<{ code: VoucherType; label: string }> = [
    { code: 'PAYMENT', label: 'Payment Voucher' },
    { code: 'RECEIPT', label: 'Receipt Voucher' },
    { code: 'CONTRA', label: 'Contra Voucher' },
    { code: 'JOURNAL', label: 'Journal Voucher' },
    { code: 'SALES', label: 'Sales Voucher' },
    { code: 'PURCHASE', label: 'Purchase Voucher' },
    { code: 'DEBIT_NOTE', label: 'Debit Note' },
    { code: 'CREDIT_NOTE', label: 'Credit Note' }
  ];

  // --- Voucher Entry State ---
  multiLineMode = false;
  voucherForm: {
    voucherType: VoucherType;
    voucherDate: string;
    referenceNo: string;
    debitLedgerId: number;
    creditLedgerId: number;
    amount: number;
    narration: string;
  } = {
    voucherType: 'PAYMENT',
    voucherDate: new Date().toISOString().slice(0, 10),
    referenceNo: '',
    debitLedgerId: 0,
    creditLedgerId: 0,
    amount: 0,
    narration: ''
  };

  journalLines: VoucherLineInput[] = [
    { ledgerId: 0, debitAmount: 0, creditAmount: 0, lineNarration: '' },
    { ledgerId: 0, debitAmount: 0, creditAmount: 0, lineNarration: '' }
  ];

  voucherFilter: { voucherType: string; fromDate: string; toDate: string } = {
    voucherType: '',
    fromDate: '',
    toDate: ''
  };

  // --- Contra Quick Form ---
  contraForm: { date: string; fromLedgerId: number; toLedgerId: number; amount: number; notes: string } = {
    date: new Date().toISOString().slice(0, 10),
    fromLedgerId: 0,
    toLedgerId: 0,
    amount: 0,
    notes: ''
  };

  // --- Party Ledger Filters ---
  partyTypeFilter: '' | 'SELLING' | 'BUYING' = '';
  statementFilter: { ledgerId: number | null; fromDate: string; toDate: string } = {
    ledgerId: null,
    fromDate: '',
    toDate: ''
  };

  // --- Chart of Accounts Ledger Form ---
  ledgerForm: {
    id?: number;
    name: string;
    accountGroupId: number;
    bankName: string;
    accountNumber: string;
    ifscCode: string;
    openingBalance: number;
    openingType: 'DR' | 'CR';
  } = {
    name: '',
    accountGroupId: 0,
    bankName: '',
    accountNumber: '',
    ifscCode: '',
    openingBalance: 0,
    openingType: 'DR'
  };

  constructor(
    private readonly api: AccountingApiService,
    private readonly toast: ToastService
  ) {}

  async ngOnInit(): Promise<void> {
    await this.loadAll();
  }

  get groups(): AccountGroupView[] {
    return this.overview?.groups ?? [];
  }

  get ledgers(): AccountLedgerView[] {
    return this.overview?.ledgers ?? [];
  }

  get cashBankLedgers(): AccountLedgerView[] {
    return this.ledgers.filter((l) => l.groupName === 'Cash-in-Hand' || l.groupName === 'Bank Accounts');
  }

  get voucherLedgerOptions(): AccountLedgerView[] {
    return this.voucherForm.voucherType === 'CONTRA' ? this.cashBankLedgers : this.ledgers;
  }

  get journalDebitTotal(): number {
    return this.journalLines.reduce((sum, l) => sum + (Number(l.debitAmount) || 0), 0);
  }

  get journalCreditTotal(): number {
    return this.journalLines.reduce((sum, l) => sum + (Number(l.creditAmount) || 0), 0);
  }

  get isSelectedGroupBank(): boolean {
    const g = this.groups.find((gr) => gr.id === this.ledgerForm.accountGroupId);
    return g?.name === 'Bank Accounts';
  }

  get filteredPartySummaries(): PartyLedgerSummaryRow[] {
    if (!this.partyTypeFilter) return this.partySummaries;
    return this.partySummaries.filter((p) => p.partyType === this.partyTypeFilter);
  }

  async loadAll(): Promise<void> {
    this.loading = true;
    try {
      const [overview, vouchers, cashBank, partySummaries] = await Promise.all([
        this.api.getOverview(),
        this.api.listVouchers(this.voucherFilter),
        this.api.getCashBank(),
        this.api.listPartyLedgers()
      ]);
      this.overview = overview;
      this.vouchers = vouchers;
      this.cashBank = cashBank;
      this.partySummaries = partySummaries;
      this.applyDefaults();
      if (this.statementFilter.ledgerId != null) {
        this.selectedStatement = await this.api.getPartyStatement(this.statementFilter.ledgerId, this.statementFilter);
      }
    } catch {
      this.toast.error('Failed to load accounting data.');
    } finally {
      this.loading = false;
    }
  }

  private applyDefaults(): void {
    const first = this.ledgers[0]?.id ?? 0;
    const second = this.ledgers[1]?.id ?? first;
    if (!this.voucherForm.debitLedgerId && first) this.voucherForm.debitLedgerId = first;
    if (!this.voucherForm.creditLedgerId && second) this.voucherForm.creditLedgerId = second;
    for (const jl of this.journalLines) {
      if (!jl.ledgerId && first) jl.ledgerId = first;
    }
    if (!this.ledgerForm.accountGroupId && this.groups.length) {
      this.ledgerForm.accountGroupId = this.groups[0].id;
    }
    const cb = this.cashBankLedgers;
    if (!this.contraForm.fromLedgerId && cb.length) {
      this.contraForm.fromLedgerId = cb[0].id;
      this.contraForm.toLedgerId = cb[1]?.id ?? cb[0].id;
    }
  }

  onVoucherTypeChange(): void {
    if (this.voucherForm.voucherType === 'JOURNAL') {
      this.multiLineMode = true;
    } else if (this.voucherForm.voucherType === 'CONTRA') {
      this.multiLineMode = false;
      const cb = this.cashBankLedgers;
      if (cb.length >= 2) {
        this.voucherForm.debitLedgerId = cb[1].id;
        this.voucherForm.creditLedgerId = cb[0].id;
      }
    }
  }

  addJournalLine(): void {
    this.journalLines = [
      ...this.journalLines,
      { ledgerId: this.ledgers[0]?.id ?? 0, debitAmount: 0, creditAmount: 0, lineNarration: '' }
    ];
  }

  removeJournalLine(index: number): void {
    if (this.journalLines.length <= 2) return;
    this.journalLines = this.journalLines.filter((_, i) => i !== index);
  }

  async saveVoucher(): Promise<void> {
    const lines: VoucherLineInput[] = this.multiLineMode
      ? this.journalLines.filter((l) => l.ledgerId && ((Number(l.debitAmount) || 0) > 0 || (Number(l.creditAmount) || 0) > 0))
      : [
          { ledgerId: this.voucherForm.debitLedgerId, debitAmount: Number(this.voucherForm.amount), creditAmount: 0 },
          { ledgerId: this.voucherForm.creditLedgerId, debitAmount: 0, creditAmount: Number(this.voucherForm.amount) }
        ];

    this.saving = true;
    try {
      await this.api.createVoucher({
        voucherType: this.voucherForm.voucherType,
        voucherDate: this.voucherForm.voucherDate,
        referenceNo: this.voucherForm.referenceNo,
        partyLedgerId: this.multiLineMode ? null : this.voucherForm.debitLedgerId,
        narration: this.voucherForm.narration,
        lines
      });
      this.toast.success('Double-entry voucher posted.');
      this.voucherForm.amount = 0;
      this.voucherForm.referenceNo = '';
      this.voucherForm.narration = '';
      this.journalLines = [
        { ledgerId: this.ledgers[0]?.id ?? 0, debitAmount: 0, creditAmount: 0, lineNarration: '' },
        { ledgerId: this.ledgers[1]?.id ?? this.ledgers[0]?.id ?? 0, debitAmount: 0, creditAmount: 0, lineNarration: '' }
      ];
      await this.loadAll();
    } catch (e: unknown) {
      this.toast.error(this.extractError(e, 'Could not post voucher.'));
    } finally {
      this.saving = false;
    }
  }

  async reverseVoucher(v: VoucherView): Promise<void> {
    const reason = prompt(`Reverse posted voucher ${v.voucherNo}? Enter reason (required for audit trail):`, 'Entry correction');
    if (reason === null) return;
    try {
      await this.api.reverseVoucher(v.id, { reason });
      this.toast.success(`Reversal voucher posted for ${v.voucherNo}.`);
      await this.loadAll();
    } catch (e: unknown) {
      this.toast.error(this.extractError(e, 'Could not reverse voucher.'));
    }
  }

  async applyVoucherFilters(): Promise<void> {
    this.vouchers = await this.api.listVouchers(this.voucherFilter);
  }

  async saveContraTransfer(): Promise<void> {
    if (!this.contraForm.fromLedgerId || !this.contraForm.toLedgerId || this.contraForm.fromLedgerId === this.contraForm.toLedgerId) {
      this.toast.error('Select distinct source and destination Cash/Bank accounts.');
      return;
    }
    this.saving = true;
    try {
      await this.api.createVoucher({
        voucherType: 'CONTRA',
        voucherDate: this.contraForm.date,
        narration: this.contraForm.notes || 'Cash / Bank Transfer',
        lines: [
          { ledgerId: this.contraForm.toLedgerId, debitAmount: Number(this.contraForm.amount), creditAmount: 0 },
          { ledgerId: this.contraForm.fromLedgerId, debitAmount: 0, creditAmount: Number(this.contraForm.amount) }
        ]
      });
      this.toast.success('Contra transfer posted.');
      this.contraForm.amount = 0;
      this.contraForm.notes = '';
      await this.loadAll();
    } catch (e: unknown) {
      this.toast.error(this.extractError(e, 'Could not save contra entry.'));
    } finally {
      this.saving = false;
    }
  }

  async toggleReconcile(entry: CashBankEntryView): Promise<void> {
    try {
      await this.api.reconcileBankLine({
        voucherLineId: entry.voucherLineId,
        cleared: !entry.bankCleared
      });
      this.toast.success(entry.bankCleared ? 'Marked uncleared.' : 'Bank entry reconciled.');
      await this.loadAll();
    } catch (e: unknown) {
      this.toast.error(this.extractError(e, 'Could not update reconciliation status.'));
    }
  }

  async viewPartyStatement(row: PartyLedgerSummaryRow): Promise<void> {
    this.statementFilter.ledgerId = row.ledgerId;
    this.selectedStatement = await this.api.getPartyStatement(row.ledgerId, this.statementFilter);
  }

  async reloadStatement(): Promise<void> {
    if (this.statementFilter.ledgerId == null) return;
    this.selectedStatement = await this.api.getPartyStatement(this.statementFilter.ledgerId, this.statementFilter);
  }

  editLedger(l: AccountLedgerView): void {
    this.ledgerForm = {
      id: l.id,
      name: l.name,
      accountGroupId: l.accountGroupId,
      bankName: l.bankName ?? '',
      accountNumber: l.accountNumber ?? '',
      ifscCode: l.ifscCode ?? '',
      openingBalance: l.openingBalance,
      openingType: l.openingType
    };
  }

  resetLedgerForm(): void {
    this.ledgerForm = {
      name: '',
      accountGroupId: this.groups[0]?.id ?? 0,
      bankName: '',
      accountNumber: '',
      ifscCode: '',
      openingBalance: 0,
      openingType: 'DR'
    };
  }

  async saveLedger(): Promise<void> {
    this.saving = true;
    try {
      await this.api.saveLedger(this.ledgerForm);
      this.toast.success('Ledger saved.');
      this.resetLedgerForm();
      await this.loadAll();
    } catch (e: unknown) {
      this.toast.error(this.extractError(e, 'Could not save ledger.'));
    } finally {
      this.saving = false;
    }
  }

  private extractError(e: unknown, fallback: string): string {
    const err = e as { error?: { message?: string }; message?: string };
    return err?.error?.message || err?.message || fallback;
  }
}
