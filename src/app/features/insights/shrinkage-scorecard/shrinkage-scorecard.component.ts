import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LoadingSkeletonComponent } from '../../../common/components/loading-skeleton/loading-skeleton.component';
import {
  ScorecardRow,
  ShrinkageScorecardApiService,
  ShrinkageScorecardResponse
} from '../../../common/services/shrinkage-scorecard-api.service';

type ScorecardTab = 'all' | 'driver' | 'vehicle' | 'route' | 'supplier';

@Component({
  selector: 'app-shrinkage-scorecard',
  standalone: true,
  imports: [CommonModule, FormsModule, LoadingSkeletonComponent],
  templateUrl: './shrinkage-scorecard.component.html',
  styleUrl: './shrinkage-scorecard.component.css'
})
export class ShrinkageScorecardComponent implements OnInit {
  fromDate = '';
  toDate = '';
  activeTab: ScorecardTab = 'all';
  loading = true;
  errorMessage = '';
  data?: ShrinkageScorecardResponse;

  constructor(private readonly api: ShrinkageScorecardApiService) {}

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  async load(): Promise<void> {
    this.loading = true;
    this.errorMessage = '';
    try {
      this.data = await this.api.getScorecard(this.fromDate || undefined, this.toDate || undefined);
    } catch (error) {
      this.errorMessage = error instanceof Error ? error.message : 'Scorecard data could not be loaded.';
    } finally {
      this.loading = false;
    }
  }

  async resetFilters(): Promise<void> {
    this.fromDate = '';
    this.toDate = '';
    await this.load();
  }

  severityClass(pct: number): string {
    if (pct >= 3) return 'badge-danger';
    if (pct >= 1.5) return 'badge-warn';
    return 'badge-ok';
  }

  rowsFor(section: Exclude<ScorecardTab, 'all'>): ScorecardRow[] {
    if (!this.data) return [];
    switch (section) {
      case 'driver': return this.data.byDriver;
      case 'vehicle': return this.data.byVehicle;
      case 'route': return this.data.byRoute;
      case 'supplier': return this.data.bySupplier;
    }
  }
}
