import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AccountLedgerView, AccountingApiService } from '../../common/services/accounting-api.service';
import { LayerCommerceApiService, LayerExpenseView } from '../../common/services/layer-commerce-api.service';
import { ToastService } from '../../common/services/toast.service';

@Component({
  selector: 'app-layer-expenses',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './layer-expenses.component.html',
  styleUrl: './layer-farm.css'
})
export class LayerExpensesComponent implements OnInit {
  loading = false;
  saving = false;

  readonly categories = [
    'Shed maintenance',
    'Labour expenses',
    'Electricity',
    'Transportation',
    'Feed-related expenses',
    'Medicine-related expenses',
    'Repairs',
    'Miscellaneous expenses'
  ];

  expenses: LayerExpenseView[] = [];
  cashBankLedgers: AccountLedgerView[] = [];
  expenseLedgers: AccountLedgerView[] = [];

  form: {
    expenseDate: string;
    category: string;
    amount: number;
    paymentMode: 'CASH' | 'BANK';
    cashBankLedgerId: number | null;
    expenseLedgerId: number | null;
    description: string;
    attachmentRef: string;
  } = {
    expenseDate: new Date().toISOString().slice(0, 10),
    category: 'Labour expenses',
    amount: 0,
    paymentMode: 'CASH',
    cashBankLedgerId: null,
    expenseLedgerId: null,
    description: '',
    attachmentRef: ''
  };

  constructor(
    private readonly api: LayerCommerceApiService,
    private readonly accApi: AccountingApiService,
    private readonly toast: ToastService
  ) {}

  async ngOnInit(): Promise<void> {
    await this.loadAll();
  }

  get postedTotal(): number {
    return this.expenses
      .filter((e) => e.status === 'POSTED')
      .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  }

  async loadAll(): Promise<void> {
    this.loading = true;
    try {
      const [expenses, acc] = await Promise.all([this.api.listExpenses(), this.accApi.getOverview()]);
      this.expenses = expenses;
      this.cashBankLedgers = acc.ledgers.filter((l) => l.groupName === 'Cash-in-Hand' || l.groupName === 'Bank Accounts');
      this.expenseLedgers = acc.ledgers.filter((l) => l.nature === 'EXPENSE');
      if (this.form.cashBankLedgerId == null && this.cashBankLedgers.length) {
        this.form.cashBankLedgerId = this.cashBankLedgers[0].id;
      }
      if (this.form.expenseLedgerId == null && this.expenseLedgers.length) {
        const direct = this.expenseLedgers.find((l) => l.name.toLowerCase().includes('direct expense'));
        this.form.expenseLedgerId = (direct ?? this.expenseLedgers[0]).id;
      }
    } catch {
      this.toast.error('Failed to load expenses.');
    } finally {
      this.loading = false;
    }
  }

  async saveExpense(): Promise<void> {
    this.saving = true;
    try {
      await this.api.createExpense(this.form);
      this.toast.success('Expense recorded and posted to accounting ledger.');
      this.form.amount = 0;
      this.form.description = '';
      this.form.attachmentRef = '';
      await this.loadAll();
    } catch (e: unknown) {
      const err = e as { error?: { message?: string }; message?: string };
      this.toast.error(err?.error?.message || err?.message || 'Could not record expense.');
    } finally {
      this.saving = false;
    }
  }

  async cancelExpense(e: LayerExpenseView): Promise<void> {
    try {
      await this.api.cancelExpense(e.id);
      this.toast.success('Expense cancelled and accounting voucher reversed.');
      await this.loadAll();
    } catch (err: unknown) {
      const httpErr = err as { error?: { message?: string }; message?: string };
      this.toast.error(httpErr?.error?.message || httpErr?.message || 'Could not cancel expense.');
    }
  }
}
