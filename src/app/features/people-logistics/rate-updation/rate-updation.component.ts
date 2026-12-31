import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { LoadingSkeletonComponent } from '../../../common/components/loading-skeleton/loading-skeleton.component';
import { TripRecord } from '../../../common/models/trip.model';
import { StatusPillPipe } from '../../../common/pipes/status-pill.pipe';
import { TripApiService } from '../../../common/services/trip-api.service';

@Component({
  selector: 'app-rate-updation',
  standalone: true,
  imports: [CommonModule, LoadingSkeletonComponent, RouterLink, StatusPillPipe],
  templateUrl: './rate-updation.component.html',
  styleUrl: './rate-updation.component.css'
})
export class RateUpdationComponent implements OnInit {
  trips: TripRecord[] = [];
  loading = true;
  errorMessage = '';
  page = 0;
  pageSize = 10;
  totalElements = 0;
  totalPages = 0;

  constructor(
    private readonly tripApi: TripApiService,
    private readonly router: Router
  ) {}

  isDeleted(trip: TripRecord): boolean {
    return trip['status'] === 'Deleted';
  }

  openTrip(trip: TripRecord): void {
    const id = String(trip['_demoId'] ?? '');
    if (!id || this.isDeleted(trip)) return;
    void this.router.navigate(['/people-logistics/rate-updation', id]);
  }

  get rangeStart(): number {
    return this.totalElements === 0 ? 0 : this.page * this.pageSize + 1;
  }

  get rangeEnd(): number {
    return Math.min((this.page + 1) * this.pageSize, this.totalElements);
  }

  async changePageSize(size: number): Promise<void> {
    this.pageSize = Number(size) || 10;
    await this.loadPage(0);
  }

  async loadPage(targetPage: number): Promise<void> {
    this.loading = true;
    this.errorMessage = '';
    try {
      const result = await this.tripApi.getTripsPage(targetPage, this.pageSize);
      this.trips = result.items;
      this.page = result.page;
      this.pageSize = result.size;
      this.totalElements = result.totalElements;
      this.totalPages = result.totalPages;
    } catch {
      this.errorMessage = 'Trips could not be loaded. Refresh the page to try again.';
    } finally {
      this.loading = false;
    }
  }

  async ngOnInit(): Promise<void> {
    await this.loadPage(0);
  }
}
