import { of } from 'rxjs';
import { ActivatedRoute, Router } from '@angular/router';
import { DirectoryService } from '../../../common/services/directory.service';
import { RolePermissionService } from '../../../common/services/role-permission.service';
import { SessionAuthService } from '../../../common/services/session-auth.service';
import { TenantConfigService } from '../../../common/services/tenant-config.service';
import { TripApiService, TripFormOptions } from '../../../common/services/trip-api.service';
import { CreateTripComponent } from './create-trip.component';

describe('CreateTripComponent draft persistence', () => {
  const options: TripFormOptions = {
    vehicles: [],
    drivers: [],
    labourers: [{ _demoId: '13', name: 'Ravi Labour', status: 'Active' }],
    suppliers: [],
    supervisors: [],
    deliveryVendors: [],
    trips: [],
    orderTypeIds: { broiler: 1, culls: 2, feed: 3 }
  };
  let tripApi: jasmine.SpyObj<TripApiService>;
  let directories: jasmine.SpyObj<DirectoryService>;
  let permissions: jasmine.SpyObj<RolePermissionService>;
  let auth: jasmine.SpyObj<SessionAuthService>;
  let route: ActivatedRoute;
  let router: jasmine.SpyObj<Router>;

  beforeEach(() => {
    window.sessionStorage.clear();
    tripApi = jasmine.createSpyObj<TripApiService>('TripApiService', ['getFormOptions', 'getTripDetails']);
    tripApi.getFormOptions.and.resolveTo(options);
    directories = jasmine.createSpyObj<DirectoryService>('DirectoryService', ['getDirectory']);
    directories.getDirectory.and.returnValue(of({ records: [{ category: 'feed', status: 'active', unit: 'kg' }] }));
    permissions = jasmine.createSpyObj<RolePermissionService>('RolePermissionService', ['can', 'canAccessRecord']);
    permissions.can.and.returnValue(true);
    permissions.canAccessRecord.and.returnValue(true);
    auth = jasmine.createSpyObj<SessionAuthService>('SessionAuthService', [], ['currentUser']);
    Object.defineProperty(auth, 'currentUser', {
      get: () => ({ id: 7, email: 'user@example.test' })
    });
    route = { snapshot: { paramMap: { get: () => null } } } as unknown as ActivatedRoute;
    router = jasmine.createSpyObj<Router>('Router', ['navigateByUrl']);
  });

  afterEach(() => window.sessionStorage.clear());

  it('restores trip form fields and nested rows after component recreation', async () => {
    const first = new CreateTripComponent(directories, tripApi, route, router, permissions, auth);
    await first.ngOnInit();
    first.selectedVehicleId = '21';
    first.selectedDriverId = '12';
    first.selectedLabourId = '13';
    first.selectedSupervisorId = '41';
    first.route = 'Nashik to Pune';
    first.tripDate = '2026-11-10';
    first.vendorPickups = [{
      key: 3,
      vendorId: '31',
      broiler: { quantity: 10, weight: 20, rate: 100 },
      culls: { quantity: null, weight: null, rate: null },
      feed: { quantity: null, weight: null, rate: null }
    }];
    first.deliveryStops = [{
      key: 4, vendorDestinationId: '51', broilerQuantity: 8, broilerWeight: 18, broilerRate: 110,
      cullsQuantity: null, cullsWeight: null, cullsRate: null,
      feedQuantity: null, feedWeight: null, feedRate: null
    }];
    first.payments = [{
      paymentType: 'BUYER_RECEIPT', partyId: '51', amount: 250, paymentDate: '2026-11-10', paymentMethod: 'UPI'
    }];
    first.expenses = [{ category: 'Fuel', amount: 100, expenseDate: '2026-11-10', note: 'Route fuel' }];
    first.ngDoCheck();

    const restored = new CreateTripComponent(directories, tripApi, route, router, permissions, auth);
    await restored.ngOnInit();

    expect(restored.selectedVehicleId).toBe('21');
    expect(restored.selectedDriverId).toBe('12');
    expect(restored.selectedLabourId).toBe('13');
    expect(restored.selectedSupervisorId).toBe('41');
    expect(restored.route).toBe('Nashik to Pune');
    expect(restored.tripDate).toBe('2026-11-10');
    expect(restored.vendorPickups).toEqual(first.vendorPickups);
    expect(restored.deliveryStops).toEqual(first.deliveryStops);
    expect(restored.payments).toEqual(first.payments);
    expect(restored.expenses).toEqual(first.expenses);
  });

  it('selects the labour assigned to a trip when editing', async () => {
    tripApi.getTripDetails.and.resolveTo({
      trip: { labourId: '13' },
      vendorPickups: [],
      supplierReceipts: [],
      vendorDestinations: [],
      deliveryEntries: []
    });
    const editRoute = {
      snapshot: { paramMap: { get: () => '107' } }
    } as unknown as ActivatedRoute;
    const editing = new CreateTripComponent(directories, tripApi, editRoute, router, permissions, auth);

    await editing.ngOnInit();

    expect(editing.selectedLabourId).toBe('13');
    expect(editing.labourers).toContain(jasmine.objectContaining({ _demoId: '13', name: 'Ravi Labour' }));
  });

  it('sorts available supplier pickup parties alphabetically', async () => {
    const component = new CreateTripComponent(directories, tripApi, route, router, permissions, auth);
    await component.ngOnInit();
    component.vendors = [
      { _demoId: '3', name: 'Charlie' },
      { _demoId: '1', name: 'alpha' },
      { _demoId: '2', name: 'Bravo' }
    ];

    expect(component.availableVendors({ key: 1, vendorId: '', broiler: { quantity: null, weight: null, rate: null }, culls: { quantity: null, weight: null, rate: null }, feed: { quantity: null, weight: null, rate: null } }).map((vendor) => vendor['name']))
      .toEqual(['alpha', 'Bravo', 'Charlie']);
  });

  it('sorts available vendor sales destinations alphabetically', async () => {
    const component = new CreateTripComponent(directories, tripApi, route, router, permissions, auth);
    await component.ngOnInit();
    component.deliveryVendors = [
      { _demoId: '3', name: 'Charlie' },
      { _demoId: '1', name: 'alpha' },
      { _demoId: '2', name: 'Bravo' }
    ];

    expect(component.availableDeliveryVendors({ key: 1, vendorDestinationId: '', broilerQuantity: null, broilerWeight: null, broilerRate: null, cullsQuantity: null, cullsWeight: null, cullsRate: null, feedQuantity: null, feedWeight: null, feedRate: null }).map((vendor) => vendor['name']))
      .toEqual(['alpha', 'Bravo', 'Charlie']);
  });

  it('allows Booker to enter all rates and submit Open Trip without vehicle, driver, labour, supervisor, or route', async () => {
    tripApi = jasmine.createSpyObj<TripApiService>('TripApiService', ['getFormOptions', 'getTripDetails', 'insertTrip']);
    tripApi.getFormOptions.and.resolveTo({
      ...options,
      suppliers: [{ _demoId: '31', name: 'Supplier 1', status: 'Active' }],
      deliveryVendors: [{ _demoId: '51', name: 'Buyer 1', status: 'Active' }]
    });
    tripApi.insertTrip.and.resolveTo({ _demoId: '88', tripType: 'OPEN', status: 'Completed' });
    Object.defineProperty(auth, 'currentUser', {
      get: () => ({ id: 7, email: 'booker@example.test', role: 'Booker' })
    });
    const tenantConfig = jasmine.createSpyObj<TenantConfigService>('TenantConfigService', ['isFeatureEnabled', 'ensureLoaded']);
    tenantConfig.isFeatureEnabled.and.callFake((key: string) => key === 'open_trips_enabled');
    tenantConfig.ensureLoaded.and.resolveTo({ open_trips_enabled: true });

    const component = new CreateTripComponent(directories, tripApi, route, router, permissions, auth, tenantConfig);
    await component.ngOnInit();

    expect(component.openTripsEnabled).toBeTrue();
    expect(component.canViewPickupFinancials).toBeFalse();
    expect(component.canViewDestinationRates).toBeFalse();

    component.setTripType('OPEN');
    expect(component.isOpenTrip).toBeTrue();
    expect(component.canViewPickupFinancials).toBeTrue();
    expect(component.canViewDestinationRates).toBeTrue();

    component.tripDate = '2026-12-23';
    component.vendorPickups[0].vendorId = '31';
    component.vendorPickups[0].lines[0] = { key: 1, orderTypeId: 1, quantity: 100, weight: 200, rate: 105 };
    component.syncPickupKinds(component.vendorPickups[0]);
    component.deliveryStops[0].vendorDestinationId = '51';
    component.deliveryStops[0].lines[0] = { key: 1, orderTypeId: 1, quantity: 100, weight: 200, rate: 120 };
    component.syncDeliveryKinds(component.deliveryStops[0]);

    await component.submitTrip();

    expect(tripApi.insertTrip).toHaveBeenCalledWith(
      jasmine.objectContaining({
        tripType: 'OPEN',
        vehicleId: '',
        driverId: '',
        labourId: '',
        supervisorId: '',
        route: ''
      }),
      jasmine.anything()
    );
    expect(router.navigateByUrl).toHaveBeenCalledWith(
      '/people-logistics/trips/deliveries/88',
      jasmine.anything()
    );
  });

  it('shows weight input when order type is spelled Boiler as well as Broiler', async () => {
    tripApi.getFormOptions.and.resolveTo({
      ...options,
      orderTypes: [{ id: 10, name: 'Boiler' }, { id: 11, name: 'Culls' }]
    });
    const component = new CreateTripComponent(directories, tripApi, route, router, permissions, auth);
    await component.ngOnInit();

    expect(component.isBroilerOrderTypeId(10)).toBeTrue();
    expect(component.usesQuantityAsWeightOrderTypeId(10)).toBeFalse();
    expect(component.isBroilerOrderTypeId(11)).toBeFalse();
    expect(component.usesQuantityAsWeightOrderTypeId(11)).toBeTrue();
  });
});
