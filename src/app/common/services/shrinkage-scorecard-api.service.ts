import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface ScorecardSummary {
  totalTrips: number;
  loadedBirds: number;
  deliveredBirds: number;
  mortalityBirds: number;
  loadedWeight: number;
  deliveredWeight: number;
  shrinkageWeight: number;
  shrinkagePct: number;
  mortalityPct: number;
}

export interface ScorecardRow {
  key: string;
  label: string;
  tripCount: number;
  loadedBirds: number;
  deliveredBirds: number;
  mortalityBirds: number;
  loadedWeight: number;
  deliveredWeight: number;
  shrinkageWeight: number;
  shrinkagePct: number;
  mortalityPct: number;
}

export interface ShrinkageScorecardResponse {
  summary: ScorecardSummary;
  byDriver: ScorecardRow[];
  byVehicle: ScorecardRow[];
  byRoute: ScorecardRow[];
  bySupplier: ScorecardRow[];
}

@Injectable({ providedIn: 'root' })
export class ShrinkageScorecardApiService {
  private readonly baseUrl = environment.apiUrl;

  constructor(private readonly http: HttpClient) {}

  getScorecard(fromDate?: string, toDate?: string): Promise<ShrinkageScorecardResponse> {
    let params = new HttpParams();
    if (fromDate) params = params.set('fromDate', fromDate);
    if (toDate) params = params.set('toDate', toDate);
    return firstValueFrom(
      this.http.get<ShrinkageScorecardResponse>(`${this.baseUrl}/analytics/shrinkage-scorecard`, { params })
    );
  }
}
