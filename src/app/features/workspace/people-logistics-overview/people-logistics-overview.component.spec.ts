import { TestBed } from '@angular/core/testing';
import { PeopleLogisticsOverviewApiService } from '../../../common/services/people-logistics-overview-api.service';
import { RolePermissionService } from '../../../common/services/role-permission.service';
import { PeopleLogisticsOverviewComponent } from './people-logistics-overview.component';

describe('PeopleLogisticsOverviewComponent', () => {
  it('loads the overview through one API call and preserves record-scope filtering', async () => {
    const getOverview = jasmine.createSpy('getOverview').and.resolveTo({
      employees: [
        { id: 1, name: 'Ravi', status: 'ACTIVE' },
        { id: 2, name: 'Nisha', status: 'INACTIVE' },
        { id: 3, name: 'Hidden', status: 'ACTIVE' }
      ],
      trips: [],
      sellingPartiesWithDues: [
        { id: 31, name: 'Selling party', contact: '', location: '', due: 1250 }
      ],
      buyingPartiesToClear: [
        { id: 41, name: 'Buying party', contact: '', location: '', due: '750' }
      ]
    });
    const getRecentTrips = jasmine.createSpy('getRecentTrips').and.resolveTo({
      content: [
        {
          id: 1, date: '2026-11-29', vehicleId: 11, vehicleName: 'MH-01-AB-1234',
          driverId: 21, driverName: 'Ravi', route: 'Farm A - Market B', status: 'In progress'
        },
        {
          id: 2, date: '2026-11-28', vehicleId: 12, vehicleName: 'MH-02-CD-5678',
          driverId: 22, driverName: 'Nisha', route: 'Farm C - Market D', status: 'Completed'
        }
      ],
      number: 0, size: 10, totalElements: 2, totalPages: 1, activeTrips: 1
    });

    TestBed.configureTestingModule({
      imports: [PeopleLogisticsOverviewComponent],
      providers: [
        {
          provide: PeopleLogisticsOverviewApiService,
          useValue: { getOverview, getRecentTrips }
        },
        {
          provide: RolePermissionService,
          useValue: {
            canAccessRoute: () => true,
            canAccessRecord: (_resource: string, record: Record<string, string | number>) => record['name'] !== 'Hidden'
          }
        }
      ]
    });

    const fixture = TestBed.createComponent(PeopleLogisticsOverviewComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(getOverview).toHaveBeenCalledTimes(1);\n    expect(getRecentTrips).toHaveBeenCalledWith(0, 10);
    expect(getOverview).toHaveBeenCalledWith({
      employees: true,
      trips: true,
      sellingParties: true,
      buyingParties: true
    });
    expect(fixture.componentInstance.employees.length).toBe(2);
    expect(fixture.componentInstance.activeEmployees).toBe(1);
    expect(fixture.componentInstance.trips.length).toBe(2);
    expect(fixture.componentInstance.activeTrips).toBe(1);\n    expect(fixture.componentInstance.tripsTotalElements).toBe(2);
    expect(fixture.componentInstance.totalSellingPartyDues).toBe(1250);
    expect(fixture.componentInstance.totalBuyingPartyClearance).toBe(750);
  });
});
