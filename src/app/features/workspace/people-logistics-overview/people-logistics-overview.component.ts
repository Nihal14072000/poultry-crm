import { CommonModule, CurrencyPipe } from '@angular/common';
import { LoadingSkeletonComponent } from '../../../common/components/loading-skeleton/loading-skeleton.component';
import { Component, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TripRecord } from '../../../common/models/trip.model';
import { PeopleLogisticsOverviewApiService } from '../../../common/services/people-logistics-overview-api.service';
import { RolePermissionService } from '../../../common/services/role-permission.service';
import { SessionAuthService } from '../../../common/services/session-auth.service';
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
  tripsPage = 0;
  tripsPageSize = 5;
  sellingPage = 0;
  sellingPageSize = 5;
  buyingPage = 0;
  buyingPageSize = 5;

  constructor(
    private readonly overviewApi: PeopleLogisticsOverviewApiService,
    readonly rolePermissions: RolePermissionService,
    private readonly auth: SessionAuthService
  ) {}

  get canSeeEmployees(): boolean {
    return this.rolePermissions.canAccessRoute('employees');
  }

  get canSeeTrips(): boolean {
    return this.rolePermissions.canAccessRoute('trips');
  }

  get canSeeSellingParties(): boolean {
    return this.rolePermissions.canAccessRoute('vendor-destinations') ||
      this.auth.currentUser?.role === 'Supervisor';
  }

  get canSeeSellingPartyDuesCard(): boolean {
    return this.rolePermissions.canAccessRoute('vendor-destinations');
  }

  get canOpenSellingPartyDirectory(): boolean {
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
    return this.trips.filter((trip) => !['completed', 'closed', 'deleted'].includes(String(trip['status']).toLowerCase())).length;
  }

  get pagedTrips(): TripRecord[] {
    return this.trips.slice(this.tripsPage * this.tripsPageSize, (this.tripsPage + 1) * this.tripsPageSize);
  }
  get tripsTotalPages(): number { return Math.ceil(this.trips.length / this.tripsPageSize); }
  get tripsRangeStart(): number { return this.trips.length ? this.tripsPage * this.tripsPageSize + 1 : 0; }
  get tripsRangeEnd(): number { return Math.min((this.tripsPage + 1) * this.tripsPageSize, this.trips.length); }
  setTripsPage(page: number): void { this.tripsPage = Math.max(0, Math.min(page, Math.max(0, this.tripsTotalPages - 1))); }
  changeTripsPageSize(size: number): void { this.tripsPageSize = Number(size) || 5; this.tripsPage = 0; }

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
    try {
      const response = await this.overviewApi.getOverview({
        employees: this.canSeeEmployees,
        trips: this.canSeeTrips,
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

      this.trips = (response.trips ?? [])
        .map((trip) => ({
          _demoId: String(trip.id),
          tripNumber: String(trip.tripNumber ?? '').trim() || `TR-${String(trip.id).padStart(4, '0')}`,
          tripDate: trip.date ?? '',
          vehicleId: String(trip.vehicleId ?? ''),
          vehicleName: trip.vehicleName ?? '',
          driverId: String(trip.driverId ?? ''),
          driverName: trip.driverName ?? '',
          route: trip.route ?? '',
          status: trip.status ?? 'Assigned'
        }))
        .filter((record) => this.rolePermissions.canAccessRecord('trips', record));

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
