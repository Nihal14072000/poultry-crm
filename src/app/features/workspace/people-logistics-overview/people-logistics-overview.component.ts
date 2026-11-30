import { CommonModule, CurrencyPipe } from '@angular/common';
import { LoadingSkeletonComponent } from '../../../common/components/loading-skeleton/loading-skeleton.component';
import { Component, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TripRecord } from '../../../common/models/trip.model';
import { PeopleLogisticsOverviewApiService } from '../../../common/services/people-logistics-overview-api.service';
import { RolePermissionService } from '../../../common/services/role-permission.service';
import { StatusPillPipe } from '../../../common/pipes/status-pill.pipe';

type OverviewRecord = Record<string, string | number>;

export interface PartyDueSummary {
  id: number;
  name: string;
  contact: string;
  location: string;
  due: number;
}

@Component({
  selector: 'app-people-logistics-overview',
  standalone: true,
  imports: [CommonModule, CurrencyPipe, LoadingSkeletonComponent, RouterLink, StatusPillPipe],
  templateUrl: './people-logistics-overview.component.html',
  styleUrl: './people-logistics-overview.component.css'
})
export class PeopleLogisticsOverviewComponent implements OnInit {
  employees: OverviewRecord[] = [];
  trips: TripRecord[] = [];
  sellingPartiesWithDues: PartyDueSummary[] = [];
  buyingPartiesToClear: PartyDueSummary[] = [];
  loading = true;
  errorMessage = '';
  tripsLoading = true;
  tripsErrorMessage = '';
  tripsPage = 0;
  tripsPageSize = 10;
  tripsTotalElements = 0;
  tripsTotalPages = 0;
  activeTripsCount = 0;
  private tripsRequestId = 0;
  sellingPage = 0;
  sellingPageSize = 5;
  buyingPage = 0;
  buyingPageSize = 5;

  constructor(
    private readonly overviewApi: PeopleLogisticsOverviewApiService,
    readonly rolePermissions: RolePermissionService
  ) {}

  get canSeeEmployees(): boolean {
    return this.rolePermissions.canAccessRoute('employees');
  }

  get canSeeTrips(): boolean {
    return this.rolePermissions.canAccessRoute('trips');
  }

  get canSeeSellingParties(): boolean {
    return this.rolePermissions.canAccessRoute('vendor-destinations');
  }

  get canSeeBuyingParties(): boolean {
    return this.rolePermissions.canAccessRoute('suppliers');
  }

  get activeEmployees(): number {
    return this.employees.filter((employee) => String(employee['status']).toLowerCase() === 'active').length;
  }

  get totalSellingPartyDues(): number {
    return this.sellingPartiesWithDues.reduce((sum, party) => sum + party.due, 0);
  }

  get totalBuyingPartyClearance(): number {
    return this.buyingPartiesToClear.reduce((sum, party) => sum + party.due, 0);
  }

  get activeTrips(): number {
    return this.activeTripsCount;
  }

  get pagedTrips(): TripRecord[] {
    return this.trips;
  }
  get tripsRangeStart(): number { return this.tripsTotalElements ? this.tripsPage * this.tripsPageSize + 1 : 0; }
  get tripsRangeEnd(): number { return Math.min((this.tripsPage + 1) * this.tripsPageSize, this.tripsTotalElements); }
  setTripsPage(page: number): void {
    const nextPage = Math.max(0, Math.min(page, Math.max(0, this.tripsTotalPages - 1)));
    if (nextPage !== this.tripsPage) {
      this.tripsPage = nextPage;
      void this.loadRecentTrips();
    }
  }
  changeTripsPageSize(size: number): void {
    this.tripsPageSize = Number(size) || 10;
    this.tripsPage = 0;
    void this.loadRecentTrips();
  }

  async loadRecentTrips(): Promise<void> {
    const requestId = ++this.tripsRequestId;
    this.tripsLoading = true;
    this.tripsErrorMessage = '';
    try {
      const response = await this.overviewApi.getRecentTrips(this.tripsPage, this.tripsPageSize);
      if (requestId !== this.tripsRequestId) return;
      this.trips = (response.content ?? [])
        .map((trip) => ({
          _demoId: String(trip.id),
          tripNumber: 'TR-' + String(trip.id).padStart(4, '0'),
          tripDate: trip.date ?? '',
          vehicleId: String(trip.vehicleId ?? ''),
          vehicleName: trip.vehicleName ?? '',
          driverId: String(trip.driverId ?? ''),
          driverName: trip.driverName ?? '',
          route: trip.route ?? '',
          status: trip.status ?? 'Assigned'
        }))
        .filter((record) => this.rolePermissions.canAccessRecord('trips', record));
      this.tripsTotalElements = response.totalElements ?? 0;
      this.tripsTotalPages = response.totalPages ?? 0;
      this.activeTripsCount = response.activeTrips ?? 0;
    } catch {
      if (requestId === this.tripsRequestId) {
        this.tripsErrorMessage = 'Recent trips could not be loaded. Please try again.';
      }
    } finally {
      if (requestId === this.tripsRequestId) this.tripsLoading = false;
    }
  }

  get pagedSellingParties(): PartyDueSummary[] {
    return this.sellingPartiesWithDues.slice(this.sellingPage * this.sellingPageSize, (this.sellingPage + 1) * this.sellingPageSize);
  }
  get sellingTotalPages(): number { return Math.ceil(this.sellingPartiesWithDues.length / this.sellingPageSize); }
  get sellingRangeStart(): number { return this.sellingPartiesWithDues.length ? this.sellingPage * this.sellingPageSize + 1 : 0; }
  get sellingRangeEnd(): number { return Math.min((this.sellingPage + 1) * this.sellingPageSize, this.sellingPartiesWithDues.length); }
  setSellingPage(page: number): void { this.sellingPage = Math.max(0, Math.min(page, Math.max(0, this.sellingTotalPages - 1))); }
  changeSellingPageSize(size: number): void { this.sellingPageSize = Number(size) || 5; this.sellingPage = 0; }

  get pagedBuyingParties(): PartyDueSummary[] {
    return this.buyingPartiesToClear.slice(this.buyingPage * this.buyingPageSize, (this.buyingPage + 1) * this.buyingPageSize);
  }
  get buyingTotalPages(): number { return Math.ceil(this.buyingPartiesToClear.length / this.buyingPageSize); }
  get buyingRangeStart(): number { return this.buyingPartiesToClear.length ? this.buyingPage * this.buyingPageSize + 1 : 0; }
  get buyingRangeEnd(): number { return Math.min((this.buyingPage + 1) * this.buyingPageSize, this.buyingPartiesToClear.length); }
  setBuyingPage(page: number): void { this.buyingPage = Math.max(0, Math.min(page, Math.max(0, this.buyingTotalPages - 1))); }
  changeBuyingPageSize(size: number): void { this.buyingPageSize = Number(size) || 5; this.buyingPage = 0; }

  scrollToSection(sectionId: string): void {
    document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async ngOnInit(): Promise<void> {
    if (this.canSeeTrips) void this.loadRecentTrips();
    try {
      const response = await this.overviewApi.getOverview({
        employees: this.canSeeEmployees,
        trips: false,
        sellingParties: this.canSeeSellingParties,
        buyingParties: this.canSeeBuyingParties
      });

      this.employees = (response.employees ?? [])
        .map((employee) => ({
          id: employee.id,
          name: employee.name,
          status: employee.status
        }))
        .filter((record) => this.rolePermissions.canAccessRecord('employees', record));

      this.sellingPartiesWithDues = (response.sellingPartiesWithDues ?? [])
        .map((party) => ({ ...party, due: Number(party.due) || 0 }));
      this.buyingPartiesToClear = (response.buyingPartiesToClear ?? [])
        .map((party) => ({ ...party, due: Number(party.due) || 0 }));
    } catch {
      this.errorMessage = 'People and logistics data could not be loaded. Please refresh to try again.';
    } finally {
      this.loading = false;
    }
  }
}
