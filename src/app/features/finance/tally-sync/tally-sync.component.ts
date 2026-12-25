import { CommonModule, DatePipe } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  TallyConfigDto,
  TallySyncApiService,
  TallySyncStatusResponse
} from './tally-sync-api.service';

@Component({
  selector: 'app-tally-sync',
  standalone: true,
  imports: [CommonModule, FormsModule, DatePipe],
  templateUrl: './tally-sync.component.html',
  styleUrl: './tally-sync.component.css'
})
export class TallySyncComponent implements OnInit {
  status?: TallySyncStatusResponse;
  config: TallyConfigDto = {
    companyName: '',
    salesLedger: 'Poultry Sales',
    purchaseLedger: 'Poultry Purchase',
    cashLedger: 'Cash',
    bankLedger: 'Bank / UPI'
  };
  loading = true;
  saving = false;
  message = '';
  errorMessage = '';

  constructor(private readonly api: TallySyncApiService) {}

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  async load(): Promise<void> {
    this.loading = true;
    this.errorMessage = '';
    try {
      const res = await this.api.status();
      this.status = res;
      this.config = { ...res.config };
    } catch (error) {
      this.errorMessage = this.extractError(error, 'Unable to load Tally sync status.');
    } finally {
      this.loading = false;
    }
  }

  async saveConfig(): Promise<void> {
    if (this.saving) return;
    this.saving = true;
    this.message = '';
    this.errorMessage = '';
    try {
      this.config = await this.api.saveConfig(this.config);
      this.message = 'Tally settings saved.';
      await this.load();
    } catch (error) {
      this.errorMessage = this.extractError(error, 'Unable to save Tally settings.');
    } finally {
      this.saving = false;
    }
  }

  async downloadScript(): Promise<void> {
    await this.triggerBlobDownload(() => this.api.downloadSyncScript(), 'sync-tally.ps1');
  }

  async downloadMasters(): Promise<void> {
    await this.triggerBlobDownload(() => this.api.downloadMastersXml(), 'tally-masters.xml');
  }

  async downloadVouchers(): Promise<void> {
    await this.triggerBlobDownload(() => this.api.downloadVouchersXml(250), 'tally-vouchers.xml');
  }

  async resetSync(): Promise<void> {
    if (this.saving) return;
    if (!window.confirm('Reset all Tally sync history? Use this only when syncing into a brand-new empty Tally company.')) {
      return;
    }
    this.saving = true;
    this.message = '';
    this.errorMessage = '';
    try {
      await this.api.resetSync();
      this.message = 'Tally sync log cleared. Ready to sync from start.';
      await this.load();
    } catch (error) {
      this.errorMessage = this.extractError(error, 'Unable to reset Tally sync log.');
    } finally {
      this.saving = false;
    }
  }

  private async triggerBlobDownload(fetcher: () => Promise<Blob>, filename: string): Promise<void> {
    this.saving = true;
    this.errorMessage = '';
    try {
      const blob = await fetcher();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      this.errorMessage = this.extractError(error, `Failed to download ${filename}.`);
    } finally {
      this.saving = false;
    }
  }

  private extractError(error: unknown, fallback: string): string {
    const httpErr = error as { error?: { message?: string; detail?: string } };
    return httpErr?.error?.message || httpErr?.error?.detail || (error instanceof Error ? error.message : fallback);
  }
}
