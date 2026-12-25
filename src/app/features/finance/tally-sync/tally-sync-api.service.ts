import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';

export interface TallyConfigDto {
  companyName: string;
  salesLedger: string;
  purchaseLedger: string;
  cashLedger: string;
  bankLedger: string;
}

export interface TallySyncErrorItem {
  entityType: string;
  entityId: number;
  remoteId: string;
  voucherType: string;
  errorMessage: string;
  syncedAt: string;
}

export interface TallySyncStatusResponse {
  config: TallyConfigDto;
  totalPurchases: number;
  totalSales: number;
  totalPayments: number;
  totalExpenses: number;
  syncedCount: number;
  failedCount: number;
  pendingCount: number;
  recentErrors: TallySyncErrorItem[];
}

@Injectable({ providedIn: 'root' })
export class TallySyncApiService {
  private readonly baseUrl = `${environment.apiUrl}/tally/sync`;

  constructor(private readonly http: HttpClient) {}

  status(): Promise<TallySyncStatusResponse> {
    return firstValueFrom(this.http.get<TallySyncStatusResponse>(`${this.baseUrl}/status`));
  }

  saveConfig(config: TallyConfigDto): Promise<TallyConfigDto> {
    return firstValueFrom(this.http.put<TallyConfigDto>(`${this.baseUrl}/config`, config));
  }

  resetSync(): Promise<void> {
    return firstValueFrom(this.http.post<void>(`${this.baseUrl}/reset`, {}));
  }

  downloadMastersXml(): Promise<Blob> {
    return firstValueFrom(this.http.get(`${this.baseUrl}/masters`, { responseType: 'blob' }));
  }

  downloadVouchersXml(batchSize = 250): Promise<Blob> {
    return firstValueFrom(this.http.get(`${this.baseUrl}/vouchers/xml`, {
      params: { batchSize: String(batchSize) },
      responseType: 'blob'
    }));
  }

  downloadSyncScript(): Promise<Blob> {
    return firstValueFrom(this.http.get(`${this.baseUrl}/script`, { responseType: 'blob' }));
  }
}
