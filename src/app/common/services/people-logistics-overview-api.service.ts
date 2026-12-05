import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface PeopleLogisticsOverviewResponse {
  employees: Array<{
    id: number;
    name: string;
    status: string;
  }>;
  trips: Array<{
    id: number;
    tripNumber?: string;
    date: string | null;
    vehicleId: number | null;
    vehicleName: string;
    driverId: number | null;
    driverName: string;
    route: string;
    status: string;
  }>;
  sellingPartiesWithDues: Array<{
    id: number;
    name: string;
    contact: string;
    location: string;
    due: number | string;
  }>;
  buyingPartiesToClear: Array<{
    id: number;
    name: string;
    contact: string;
    location: string;
    due: number | string;
  }>;
}

export interface PeopleLogisticsOverviewSections {
  employees: boolean;
  trips: boolean;
  sellingParties: boolean;
  buyingParties: boolean;
}

@Injectable({ providedIn: 'root' })
export class PeopleLogisticsOverviewApiService {
  private readonly endpoint = `${environment.apiUrl}/dashboard/people-logistics-overview`;

  constructor(private readonly http: HttpClient) {}

  getOverview(sections: PeopleLogisticsOverviewSections): Promise<PeopleLogisticsOverviewResponse> {
    const params = {
      includeEmployees: String(sections.employees),
      includeTrips: String(sections.trips),
      includeSellingParties: String(sections.sellingParties),
      includeBuyingParties: String(sections.buyingParties)
    };
    return firstValueFrom(this.http.get<PeopleLogisticsOverviewResponse>(this.endpoint, { params }));
  }
}
