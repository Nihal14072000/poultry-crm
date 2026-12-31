import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LoadingSkeletonComponent } from '../../../common/components/loading-skeleton/loading-skeleton.component';
import { StatusPillPipe } from '../../../common/pipes/status-pill.pipe';
import { ToastService } from '../../../common/services/toast.service';
import { TripApiService, TripRateItem, TripRatesData } from '../../../common/services/trip-api.service';

interface RateFormRow extends TripRateItem {
  rowKey: string;
  rateInput: number | null;
}

@Component({
  selector: 'app-rate-updation-form',
  standalone: true,
  imports: [CommonModule, FormsModule, LoadingSkeletonComponent, RouterLink, StatusPillPipe],
  templateUrl: './rate-updation-form.component.html',
  styleUrl: './rate-updation-form.component.css'
})
export class RateUpdationFormComponent implements OnInit {
  tripId = '';
  tripMeta: TripRatesData | null = null;
  rows: RateFormRow[] = [];
  loading = true;
  saving = false;
  errorMessage = '';

  get partyCards(): Array<{ key: 'BUYING' | 'SELLING'; step: string; title: string; emptyLabel: string; rows: RateFormRow[] }> {
    return [
      {
        key: 'BUYING',
        step: 'BUYING PARTIES',
        title: 'Buying parties (Pickups)',
        emptyLabel: 'No buying party orders on this trip.',
        rows: this.rows.filter((row) => row.partyRole === 'BUYING')
      },
      {
        key: 'SELLING',
        step: 'SELLING PARTIES',
        title: 'Selling parties (Deliveries)',
        emptyLabel: 'No selling party orders on this trip.',
        rows: this.rows.filter((row) => row.partyRole === 'SELLING')
      }
    ];
  }

  constructor(
    private readonly route: ActivatedRoute,
    private readonly tripApi: TripApiService,
    private readonly toast: ToastService
  ) {}

  async ngOnInit(): Promise<void> {
    this.tripId = String(this.route.snapshot.paramMap.get('tripId') ?? '').trim();
    await this.loadRates();
  }

  async loadRates(): Promise<void> {
    if (!this.tripId) {
      this.errorMessage = 'Invalid trip ID.';
      this.loading = false;
      return;
    }
    this.loading = true;
    this.errorMessage = '';
    try {
      const response = await this.tripApi.getTripRates(this.tripId);
      this.applyResponse(response);
    } catch (err) {
      const httpErr = err as HttpErrorResponse;
      this.errorMessage = httpErr.error?.message || httpErr.message || 'Unable to load trip rates.';
    } finally {
      this.loading = false;
    }
  }

  async updateRates(): Promise<void> {
    if (!this.tripId || this.saving || !this.rows.length) return;
    this.errorMessage = '';

    const payloadItems = [];
    for (const row of this.rows) {
      const numeric = row.rateInput === null || row.rateInput === undefined ? 0 : Number(row.rateInput);
      if (!Number.isFinite(numeric)) {
        this.errorMessage = `Enter a valid rate for ${row.partyName} (${row.orderTypeName}).`;
        return;
      }
      payloadItems.push({
        partyRole: row.partyRole,
        partyId: row.partyId,
        orderTypeId: row.orderTypeId,
        rate: Math.round(numeric * 100) / 100
      });
    }

    this.saving = true;
    try {
      const updated = await this.tripApi.updateTripRates(this.tripId, payloadItems);
      this.applyResponse(updated);
      this.toast.success('Actual and proposed rates updated.');
    } catch (err) {
      const httpErr = err as HttpErrorResponse;
      const msg = httpErr.error?.message || httpErr.message || 'Unable to update rates.';
      this.errorMessage = msg;
      this.toast.error(msg);
    } finally {
      this.saving = false;
    }
  }

  private applyResponse(response: TripRatesData): void {
    this.tripMeta = response;
    this.rows = (response.items ?? []).map((item) => ({
      ...item,
      rowKey: `${item.partyRole}:${item.partyId}:${item.orderTypeId}`,
      rateInput: Number.isFinite(Number(item.rate)) ? Number(item.rate) : 0
    }));
  }
}
