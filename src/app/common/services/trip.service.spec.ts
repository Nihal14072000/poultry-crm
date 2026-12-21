import { of } from 'rxjs';
import { CreateTripInput, TripRecord } from '../models/trip.model';
import { UserSession } from '../models/auth.model';
import { DirectoryService } from './directory.service';
import { RolePermissionService } from './role-permission.service';
import { SessionAuthService } from './session-auth.service';
import { TripApiService, TripDeliveryData } from './trip-api.service';
import { summarizeTrip, TripService } from './trip.service';

describe('TripService', () => {
  let service: TripService;
  let directories: jasmine.SpyObj<DirectoryService>;
  let auth: jasmine.SpyObj<SessionAuthService>;
  let tripApi: jasmine.SpyObj<TripApiService>;
  let currentUser: UserSession | null;
  const records: Record<string, Record<string, string | number>[]> = {
    vehicles: [{ _demoId: 'vehicles-1', vehicle: 'MH-12-AB-4521', type: 'Truck', status: 'Active', birdCapacity: 100 }],
    employees: [{ _demoId: 'employees-1', name: 'S. Jadhav', department: 'Driver', status: 'Active' }],
    suppliers: [
      { _demoId: 'suppliers-1', name: 'Farm Vendor', status: 'Active' },
      { _demoId: 'suppliers-2', name: 'Second Farm Vendor', status: 'Active' }
    ],
    products: [{ _demoId: 'products-1', product: 'Feed', category: 'Feed', unit: 'kg', status: 'Active' }],
    'vendor-destinations': [{ _demoId: 'dest-1', name: 'Vendor Destination', status: 'Active' }],
    trips: []
  };
  const input: CreateTripInput = {
    tripDate: '2026-10-11',
    vehicleId: 'vehicles-1',
    driverId: 'employees-1',
    route: 'Nashik pickup',
    vendorPickups: [{
      vendorId: 'suppliers-1',
      broiler: { quantity: 12, rate: 100 },
      culls: { quantity: 2, rate: 30 },
      feed: { quantity: 10, rate: 20 }
    }],
    vendorDeliveries: [{
      vendorDestinationId: 'dest-1',
      broilerQuantity: 12,
      broilerRate: 120,
      cullsQuantity: 2,
      cullsRate: 40
    }]
  };

  beforeEach(() => {
    records['trips'] = [];
    directories = jasmine.createSpyObj<DirectoryService>('DirectoryService', ['getDirectory', 'createRecord', 'updateRecord']);
    directories.getDirectory.and.callFake((resource: string) => of({ records: records[resource] ?? [] }));
    directories.createRecord.and.callFake((_resource, record) => of({ ...record, _demoId: 'trips-1' }));
    directories.updateRecord.and.callFake((_resource, id, record) => of({ ...record, _demoId: id }));
    auth = jasmine.createSpyObj<SessionAuthService>('SessionAuthService', ['signIn', 'signOut']);
    currentUser = {
      name: 'Supervisor',
      email: 'supervisor@example.com',
      role: 'Supervisor',
      permissions: '',
      status: 'Active',
      authenticatedAt: '2026-10-11T00:00:00.000Z'
    };
    Object.defineProperty(auth, 'currentUser', { configurable: true, get: () => currentUser });
    tripApi = jasmine.createSpyObj<TripApiService>('TripApiService', [
      'getTrips', 'getDeliveryData', 'linkSupplierPickups', 'linkVendorDeliveries', 'updateTripStatus', 'deleteTrip',
      'saveMortality', 'deleteMortality', 'saveVendorDelivery', 'saveSupplierPickup'
    ]);
    tripApi.getTrips.and.resolveTo([]);
    const permissions = new RolePermissionService(auth);
    spyOn(permissions, 'canAccessRecord').and.returnValue(true);
    service = new TripService(directories, permissions, tripApi, auth);
  });

  it('lists all non-deleted trips the current delivery user can access', async () => {
    const availableTrip: TripRecord = {
      _demoId: 'trip-not-assigned-to-user',
      tripNumber: 'TR-0002',
      status: 'Assigned',
      supervisorEmail: 'another.supervisor@example.com'
    };
    tripApi.getTrips.and.resolveTo([availableTrip, { _demoId: 'deleted-trip', status: 'Deleted' }]);

    expect(await service.getDeliveryTrips()).toEqual([availableTrip]);
    expect(tripApi.getTrips).toHaveBeenCalled();
  });

  it('lets Organization Admin update an actual delivery on a completed trip', async () => {
    currentUser = {
      name: 'Admin', email: 'admin@example.com', role: 'Organization Admin', permissions: '',
      status: 'Active', authenticatedAt: ''
    };
    tripApi.getDeliveryData.and.resolveTo({
      trip: { _demoId: 'trip-12', status: 'Completed' },
      supplierPickups: [],
      supplierReceipts: [],
      destinations: [{ vendorDestinationId: '51', orderedBroiler: 5, orderedCulls: 1 }],
      deliveries: [{
        _demoId: '83', vendorDestinationId: '51', broiler: 4, broilerWeight: 8,
        culls: 0, cullsWeight: 0, feed: 0, feedWeight: 0
      }],
      mortalities: [],
      loadedBroiler: 0, loadedCulls: 0, loadedBirds: 0
    });

    tripApi.saveVendorDelivery.and.resolveTo('83');
    tripApi.saveSupplierPickup.and.resolveTo('77');

    const savedId = await service.saveDelivery('trip-12', '51', {
      broiler: 4, broilerWeight: 8, broilerRate: 120,
      culls: 0, cullsWeight: 0, cullsRate: 45,
      feed: 0, feedWeight: 0, feedRate: 25,
      remarks: '', reason: 'Corrected quantity'
    }, [], [], '83');

    expect(savedId).toBe('83');
    expect(tripApi.saveVendorDelivery).toHaveBeenCalledWith('trip-12', '51', jasmine.objectContaining({
      broiler: 4, broilerWeight: 8, broilerRate: 120,
      culls: 0, cullsWeight: 0, cullsRate: 45,
      feed: 0, feedWeight: 0, feedRate: 25
    }), '83');
  });

  it('uses proposed destination rates when actual delivery rates are missing', async () => {
    currentUser = {
      name: 'Booker', email: 'booker@example.com', role: 'Booker', permissions: '',
      status: 'Active', authenticatedAt: ''
    };
    tripApi.getDeliveryData.and.resolveTo({
      trip: { _demoId: 'trip-12', status: 'In transit', feedUnit: 'kg' },
      supplierPickups: [],
      supplierReceipts: [],
      destinations: [{
        vendorDestinationId: '51', orderedBroiler: 5, orderedCulls: 1,
        broilerRate: 120, cullsRate: 45, feedRate: 25
      }],
      deliveries: [],
      mortalities: [],
      loadedBroiler: 5, loadedCulls: 1, loadedBirds: 6
    });
    tripApi.saveVendorDelivery.and.resolveTo('delivery-1');

    await service.saveDelivery('trip-12', '51', {
      broiler: 5, broilerWeight: 10, broilerRate: 0,
      culls: 1, cullsWeight: 2, cullsRate: undefined,
      feed: 0, feedWeight: 0, feedRate: 0,
      remarks: '', reason: ''
    });

    expect(tripApi.saveVendorDelivery).toHaveBeenCalledWith('trip-12', '51', jasmine.objectContaining({
      broilerRate: 120, cullsRate: 45, feedRate: 25
    }), undefined);
  });

  it('keeps Booker-entered actual delivery rates when provided', async () => {
    currentUser = {
      name: 'Booker', email: 'booker@example.com', role: 'Booker', permissions: '',
      status: 'Active', authenticatedAt: ''
    };
    tripApi.getDeliveryData.and.resolveTo({
      trip: { _demoId: 'trip-12', status: 'In transit', feedUnit: 'kg' },
      supplierPickups: [],
      supplierReceipts: [],
      destinations: [{
        vendorDestinationId: '51', orderedBroiler: 5, orderedCulls: 1,
        broilerRate: 100, cullsRate: 30, feedRate: 20
      }],
      deliveries: [],
      mortalities: [],
      loadedBroiler: 5, loadedCulls: 1, loadedBirds: 6
    });
    tripApi.saveVendorDelivery.and.resolveTo('delivery-1');

    await service.saveDelivery('trip-12', '51', {
      broiler: 5, broilerWeight: 10, broilerRate: 125,
      culls: 1, cullsWeight: 2, cullsRate: 50,
      feed: 0, feedWeight: 0, feedRate: 27,
      remarks: '', reason: ''
    });

    expect(tripApi.saveVendorDelivery).toHaveBeenCalledWith('trip-12', '51', jasmine.objectContaining({
      broilerRate: 125, cullsRate: 50, feedRate: 27
    }), undefined);
  });

  it('saves delivery quantities and weights above the planned stop amounts', async () => {
    tripApi.getDeliveryData.and.resolveTo({
      trip: { _demoId: 'trip-12', status: 'In transit', feedUnit: 'kg' },
      supplierPickups: [],
      supplierReceipts: [],
      destinations: [{
        vendorDestinationId: '51', orderedBroiler: 5, orderedCulls: 0,
        orderedBroilerWeight: 10, orderedCullsWeight: 0, orderedFeedWeight: 0
      }],
      deliveries: [],
      mortalities: [],
      loadedBroiler: 6, loadedCulls: 0, loadedBirds: 6
    });
    tripApi.saveVendorDelivery.and.resolveTo('delivery-1');

    await expectAsync(service.saveDelivery('trip-12', '51', {
      broiler: 6, broilerWeight: 12, broilerRate: 120,
      culls: 0, cullsWeight: 0, cullsRate: 45,
      feed: 0, feedWeight: 0, feedRate: 25,
      remarks: '', reason: ''
    })).toBeResolvedTo('delivery-1');

    expect(tripApi.saveVendorDelivery).toHaveBeenCalledWith('trip-12', '51', jasmine.objectContaining({
      broiler: 6, broilerWeight: 12
    }), undefined);
  });

  it('lets Organization Admin update an existing supplier pickup on a completed trip', async () => {
    currentUser = {
      name: 'Admin', email: 'admin@example.com', role: 'Organization Admin', permissions: '',
      status: 'Active', authenticatedAt: ''
    };
    tripApi.getDeliveryData.and.resolveTo({
      trip: { _demoId: 'trip-12', status: 'Completed', feedUnit: 'kg' },
      supplierPickups: [{
        vendorId: 'supplier-1', vendorName: 'Farm Vendor',
        broiler: { quantity: 10, weight: 10, rate: 100, total: 1000 },
        culls: { quantity: 0, weight: 0, rate: 0, total: 0 },
        feed: { quantity: 0, weight: 0, rate: 0, total: 0 },
        total: 1000
      }],
      supplierReceipts: [{ _demoId: '77', vendorId: 'supplier-1' }],
      destinations: [],
      deliveries: [],
      mortalities: [],
      loadedBroiler: 10, loadedCulls: 0, loadedBirds: 10
    });

    const savedId = await service.saveSupplierPickup('trip-12', 'supplier-1', {
      broiler: 10, broilerWeight: 10, culls: 0, cullsWeight: 0,
      feed: 0, feedWeight: 0, reason: 'Corrected supplier receipt'
    });

    expect(savedId).toBe('77');
    expect(tripApi.saveSupplierPickup).toHaveBeenCalledWith('trip-12', 'supplier-1', jasmine.objectContaining({
      broiler: 10, broilerWeight: 10, culls: 0, cullsWeight: 0, feed: 0, feedWeight: 0
    }), '77');
  });

  it('returns a completed trip to pending reconciliation when a completed supplier pickup edit creates a weight mismatch', async () => {
    currentUser = {
      name: 'Admin', email: 'admin@example.com', role: 'Organization Admin', permissions: '',
      status: 'Active', authenticatedAt: ''
    };
    const completedTrip: TripDeliveryData = {
      trip: { _demoId: 'trip-12', status: 'Completed', feedUnit: 'kg' },
      supplierPickups: [{
        vendorId: 'supplier-1', vendorName: 'Farm Vendor',
        broiler: { quantity: 10, weight: 30, rate: 100, total: 3000 },
        culls: { quantity: 0, weight: 0, rate: 0, total: 0 },
        feed: { quantity: 0, weight: 0, rate: 0, total: 0 },
        total: 3000
      }],
      supplierReceipts: [{ _demoId: '77', vendorId: 'supplier-1', broilerWeight: 30, cullsWeight: 0, feedWeight: 0 }],
      destinations: [{ vendorDestinationId: '51' }],
      deliveries: [{ vendorDestinationId: '51', broiler: 10, broilerWeight: 28.5, cullsWeight: 0, feedWeight: 0 }],
      mortalities: [],
      loadedBroiler: 10, loadedCulls: 0, loadedBirds: 10
    };
    tripApi.getDeliveryData.and.returnValues(Promise.resolve(completedTrip), Promise.resolve(completedTrip));
    tripApi.saveSupplierPickup.and.resolveTo('77');
    tripApi.linkSupplierPickups.and.resolveTo();

    await service.saveSupplierPickup('trip-12', 'supplier-1', {
      broiler: 10, broilerWeight: 30, culls: 0, cullsWeight: 0,
      feed: 0, feedWeight: 0, reason: 'Admin correction'
    });

    expect(tripApi.updateTripStatus).toHaveBeenCalledWith('trip-12', 'Pending reconciliation');
  });

  it('lets a Supervisor update an existing supplier pickup on a completed trip', async () => {
    currentUser = {
      name: 'Supervisor', email: 'supervisor@example.com', role: 'Supervisor', permissions: '',
      status: 'Active', authenticatedAt: ''
    };
    tripApi.getDeliveryData.and.resolveTo({
      trip: { _demoId: 'trip-12', status: 'Completed', feedUnit: 'kg' },
      supplierPickups: [{
        vendorId: 'supplier-1', vendorName: 'Farm Vendor',
        broiler: { quantity: 10, weight: 10, rate: 100, total: 1000 },
        culls: { quantity: 0, weight: 0, rate: 0, total: 0 },
        feed: { quantity: 0, weight: 0, rate: 0, total: 0 },
        total: 1000
      }],
      supplierReceipts: [{ _demoId: '77', vendorId: 'supplier-1' }],
      destinations: [],
      deliveries: [],
      mortalities: [],
      loadedBroiler: 10, loadedCulls: 0, loadedBirds: 10
    });
    tripApi.saveSupplierPickup.and.resolveTo('77');

    const savedId = await service.saveSupplierPickup('trip-12', 'supplier-1', {
      broiler: 9, broilerWeight: 9.5, culls: 0, cullsWeight: 0,
      feed: 0, feedWeight: 0, reason: 'Supervisor corrected supplier receipt'
    });

    expect(savedId).toBe('77');
    expect(tripApi.saveSupplierPickup).toHaveBeenCalledWith('trip-12', 'supplier-1', jasmine.objectContaining({
      broiler: 9, broilerWeight: 9.5, culls: 0, cullsWeight: 0, feed: 0, feedWeight: 0
    }), '77');
  });

  it('soft deletes in-transit and completed trips even when they have operational records', async () => {
    await service.softDeleteTrip('trip-in-transit');
    await service.softDeleteTrip('trip-completed');

    expect(tripApi.deleteTrip).toHaveBeenCalledWith('trip-in-transit');
    expect(tripApi.deleteTrip).toHaveBeenCalledWith('trip-completed');
    expect(directories.updateRecord).not.toHaveBeenCalled();
  });

  it('completes a trip and links its pending records after every destination has a delivery', async () => {
    const deliveryData: TripDeliveryData = {
      trip: { _demoId: 'trip-1', status: 'Delivery in progress' },
      supplierPickups: [],
      supplierReceipts: [],
      destinations: [{ vendorDestinationId: 'destination-1' }, { vendorDestinationId: 'destination-2' }],
      deliveries: [{ vendorDestinationId: 'destination-1' }, { vendorDestinationId: 'destination-2' }],
      mortalities: [],
      loadedBroiler: 0,
      loadedCulls: 0,
      loadedBirds: 0
    };
    tripApi.getDeliveryData.and.resolveTo(deliveryData);
    tripApi.linkSupplierPickups.and.resolveTo();
    tripApi.linkVendorDeliveries.and.resolveTo();
    tripApi.updateTripStatus.and.resolveTo();

    await expectAsync(service.completeTripWhenDeliveriesSubmitted('trip-1', ['pickup-1'], ['delivery-1', 'delivery-2']))
      .toBeResolvedTo(true);

    expect(tripApi.linkSupplierPickups).toHaveBeenCalledWith('trip-1', ['pickup-1']);
    expect(tripApi.linkVendorDeliveries).toHaveBeenCalledWith('trip-1', ['delivery-1', 'delivery-2']);
    expect(tripApi.updateTripStatus).toHaveBeenCalledWith('trip-1', 'Completed');
  });

  it('recalculates and persists pickup totals for multiple vendors', async () => {
    const summary = summarizeTrip(input);
    expect(summary).toEqual({ vendors: 1, broiler: 12, broilerWeight: 0, culls: 2, cullsWeight: 0, feed: 10, feedWeight: 0, birds: 14, totalWeight: 0, dropBroilerWeight: 0, dropCullsWeight: 0, dropFeedWeight: 0, dropTotalWeight: 0, grandTotal: 1460 });

    const multiVendorInput: CreateTripInput = {
      ...input,
      vendorPickups: [
        ...input.vendorPickups,
        {
          vendorId: 'suppliers-2',
          broiler: { quantity: 8, rate: 110 },
          culls: { quantity: 1, rate: 25 },
          feed: { quantity: 5, rate: 22 }
        }
      ]
    };
    const multiSummary = summarizeTrip(multiVendorInput);
    expect(multiSummary).toEqual({ vendors: 2, broiler: 20, broilerWeight: 0, culls: 3, cullsWeight: 0, feed: 15, feedWeight: 0, birds: 23, totalWeight: 0, grandTotal: 2475 });

    const created = await service.createTrip(multiVendorInput, 'Sales Manager');

    expect(created['tripNumber']).toBe('TR-0001');
    expect(created['vendorId']).toBe('suppliers-1');
    expect(created['vendorCount']).toBe(2);
    expect(created['vendorNames']).toBe('Farm Vendor, Second Farm Vendor');
    expect(JSON.parse(String(created['vendorPickups'])).length).toBe(2);
    expect(created['broilerTotal']).toBe(2080);
    expect(created['cullsTotal']).toBe(85);
    expect(created['feedTotal']).toBe(310);
    expect(created['totalBirds']).toBe(23);
    expect(created['grandTotal']).toBe(2475);
    expect(created['feedUnit']).toBe('kg');
    expect(created['status']).toBe('Assigned');
  });

  it('updates an existing trip without changing its trip number, status, or creation metadata', async () => {
    records['trips'] = [{
      _demoId: 'trips-existing',
      tripNumber: 'TR-0007',
      status: 'Completed',
      createdBy: 'Original creator',
      createdAt: '2026-10-01T10:00:00.000Z'
    }];

    const updated = await service.updateTrip('trips-existing', input, 'Sales Manager');

    expect(directories.updateRecord).toHaveBeenCalled();
    expect(updated['_demoId']).toBe('trips-existing');
    expect(updated['tripNumber']).toBe('TR-0007');
    expect(updated['status']).toBe('Completed');
    expect(updated['createdBy']).toBe('Original creator');
    expect(updated['createdAt']).toBe('2026-10-01T10:00:00.000Z');
    expect(updated['grandTotal']).toBe(1460);
  });

  it('rejects selecting the same vendor more than once', async () => {
    const duplicateVendors: CreateTripInput = {
      ...input,
      vendorPickups: [...input.vendorPickups, { ...input.vendorPickups[0] }]
    };

    await expectAsync(service.createTrip(duplicateVendors, 'Sales Manager'))
      .toBeRejectedWithError('Select each vendor only once per trip.');
    expect(directories.createRecord).not.toHaveBeenCalled();
  });

  it('loads saved trip data and individual vendor pickups for details', async () => {
    const storedPickup = {
      vendorId: 'suppliers-1',
      vendorName: 'Farm Vendor',
      broiler: { quantity: 12, rate: 100, total: 1200 },
      culls: { quantity: 2, rate: 30, total: 60 },
      feed: { quantity: 10, rate: 20, total: 200 },
      total: 1460
    };
    records['trips'] = [{
      _demoId: 'demo-trip-1',
      tripNumber: 'TR-0001',
      vendorPickups: JSON.stringify([storedPickup])
    }];

    const details = await service.getTripDetails('demo-trip-1');

    expect(details.trip['tripNumber']).toBe('TR-0001');
    expect(details.vendorPickups).toEqual([storedPickup]);
    records['trips'] = [];
  });

  it('rejects bird capacity overflow and fractional bird counts', async () => {
    await expectAsync(service.createTrip({
      ...input,
      vendorPickups: [{
        ...input.vendorPickups[0],
        broiler: { quantity: 100, rate: 1 }
      }]
    }, 'Sales Manager')).toBeRejectedWithError(/exceed this vehicle's capacity/);

    await expectAsync(service.createTrip({
      ...input,
      vendorPickups: [{
        ...input.vendorPickups[0],
        broiler: { quantity: 1.5, rate: 1 }
      }]
    }, 'Sales Manager')).toBeRejectedWithError('Broiler quantity must be a non-negative whole number.');
  });

  it('totals entered pickup weights separately from quantities', () => {
    const summary = summarizeTrip({
      ...input,
      vendorPickups: [{
        vendorId: 'suppliers-1',
        broiler: { quantity: 12, weight: 24.5, rate: 100 },
        culls: { quantity: 2, weight: 3.25, rate: 30 },
        feed: { quantity: 10, weight: 50, rate: 20 }
      }],
      vendorDeliveries: [{
        vendorDestinationId: 'destination-1',
        broilerQuantity: 10, broilerWeight: 20, broilerRate: 1,
        cullsQuantity: 2, cullsWeight: 5.5, cullsRate: 1,
        feedQuantity: 8, feedWeight: 40, feedRate: 1
      }]
    });

    expect(summary.broiler).toBe(12);
    expect(summary.broilerWeight).toBe(24.5);
    expect(summary.culls).toBe(2);
    expect(summary.cullsWeight).toBe(3.25);
    expect(summary.feed).toBe(10);
    expect(summary.feedWeight).toBe(50);
    expect(summary.totalWeight).toBe(77.75);
    expect(summary.dropBroilerWeight).toBe(20);
    expect(summary.dropFeedWeight).toBe(40);
    expect(summary.dropCullsWeight).toBe(5.5);
    expect(summary.dropTotalWeight).toBe(65.5);
  });

  it('shows empty and invalid totals as finite non-negative values', () => {
    const summary = summarizeTrip({
      ...input,
      vendorPickups: [{
        ...input.vendorPickups[0],
        broiler: { quantity: -1, rate: 5 },
        culls: { quantity: null, rate: Number.POSITIVE_INFINITY },
        feed: { quantity: Number.NaN, rate: 2 }
      }]
    });

    expect(Object.values(summary).every((value) => Number.isFinite(value) && value >= 0)).toBeTrue();
  });

  it('submits a discrepant trip for reconciliation when current user is not Organization Admin', async () => {
    const mockData: TripDeliveryData = {
      trip: { status: 'In transit', _demoId: 'trip-1' },
      destinations: [{ vendorDestinationId: 'dest-1' }],
      deliveries: [{ vendorDestinationId: 'dest-1', broiler: 10, culls: 0 }],
      supplierPickups: [{ vendorId: 'sup-1', vendorName: 'Supplier 1', broiler: { quantity: 15, rate: 10, total: 150 }, culls: { quantity: 0, rate: 0, total: 0 }, feed: { quantity: 0, rate: 0, total: 0 }, total: 150 }],
      supplierReceipts: [{ vendorId: 'sup-1', broilerQuantity: 15, broilerWeight: 30 }],
      mortalities: [{ quantity: 2, _demoId: 'mort-1' }],
      loadedBroiler: 15,
      loadedCulls: 0,
      loadedBirds: 15
    };
    tripApi.getDeliveryData.and.resolveTo(mockData);

    const result = await service.submitForReconciliation('trip-1');

    expect(result).toBe('submitted');
    expect(tripApi.updateTripStatus).toHaveBeenCalledWith('trip-1', 'Pending reconciliation');
  });

  it('requires reconciliation when delivery quantity or weight exceeds the planned stop', async () => {
    tripApi.getDeliveryData.and.resolveTo({
      trip: { status: 'In transit', _demoId: 'trip-excess', feedUnit: 'kg' },
      destinations: [
        {
          vendorDestinationId: 'dest-quantity', orderedBroiler: 5, orderedCulls: 0,
          orderedBroilerWeight: 12, orderedCullsWeight: 0, orderedFeedWeight: 0
        },
        {
          vendorDestinationId: 'dest-weight', orderedBroiler: 5, orderedCulls: 0,
          orderedBroilerWeight: 10, orderedCullsWeight: 0, orderedFeedWeight: 0
        }
      ],
      deliveries: [
        { vendorDestinationId: 'dest-quantity', broiler: 6, broilerWeight: 12 },
        { vendorDestinationId: 'dest-weight', broiler: 5, broilerWeight: 12 }
      ],
      supplierPickups: [{
        vendorId: 'sup-1', vendorName: 'Supplier',
        broiler: { quantity: 11, weight: 24, rate: 10, total: 240 },
        culls: { quantity: 0, weight: 0, rate: 0, total: 0 },
        feed: { quantity: 0, weight: 0, rate: 0, total: 0 }, total: 240
      }],
      supplierReceipts: [{ vendorId: 'sup-1', broilerWeight: 24, cullsWeight: 0, feedWeight: 0 }],
      mortalities: [],
      loadedBroiler: 11,
      loadedCulls: 0,
      loadedBirds: 11
    });

    await expectAsync(service.submitForReconciliation('trip-excess')).toBeResolvedTo('submitted');
    expect(tripApi.updateTripStatus).toHaveBeenCalledWith('trip-excess', 'Pending reconciliation');
  });

  it('allows Organization Admin to approve and complete a discrepant trip', async () => {
    currentUser = {
      name: 'Admin',
      email: 'admin@example.com',
      role: 'Organization Admin',
      permissions: '',
      status: 'Active',
      authenticatedAt: '2026-10-11T00:00:00.000Z'
    };
    const mockData: TripDeliveryData = {
      trip: { status: 'Pending reconciliation', _demoId: 'trip-1' },
      destinations: [{ vendorDestinationId: 'dest-1' }],
      deliveries: [{ vendorDestinationId: 'dest-1', broiler: 10, culls: 0 }],
      supplierPickups: [{ vendorId: 'sup-1', vendorName: 'Supplier 1', broiler: { quantity: 15, rate: 10, total: 150 }, culls: { quantity: 0, rate: 0, total: 0 }, feed: { quantity: 0, rate: 0, total: 0 }, total: 150 }],
      supplierReceipts: [{ vendorId: 'sup-1', broilerQuantity: 15, broilerWeight: 30 }],
      mortalities: [{ quantity: 2, _demoId: 'mort-1' }],
      loadedBroiler: 15,
      loadedCulls: 0,
      loadedBirds: 15
    };
    tripApi.getDeliveryData.and.resolveTo(mockData);

    const result = await service.submitForReconciliation('trip-1');

    expect(result).toBe('completed');
    expect(tripApi.updateTripStatus).toHaveBeenCalledWith('trip-1', 'Completed');
  });

  it('submits a trip for Organization Admin approval when actual weights differ by more than 1 kg', async () => {
    tripApi.getDeliveryData.and.resolveTo({
      trip: { status: 'In transit', _demoId: 'trip-weight-1' },
      destinations: [{ vendorDestinationId: 'dest-1' }],
      deliveries: [{ vendorDestinationId: 'dest-1', broiler: 10, culls: 0, broilerWeight: 28.5 }],
      supplierPickups: [{ vendorId: 'sup-1', vendorName: 'Supplier 1', broiler: { quantity: 10, rate: 10, total: 150 }, culls: { quantity: 0, rate: 0, total: 0 }, feed: { quantity: 0, rate: 0, total: 0 }, total: 150 }],
      supplierReceipts: [{ vendorId: 'sup-1', broilerQuantity: 10, broilerWeight: 30 }],
      mortalities: [],
      loadedBroiler: 10,
      loadedCulls: 0,
      loadedBirds: 10
    });

    await expectAsync(service.submitForReconciliation('trip-weight-1')).toBeResolvedTo('submitted');
    expect(tripApi.updateTripStatus).toHaveBeenCalledWith('trip-weight-1', 'Pending reconciliation');
  });

  it('allows automatic completion when actual weight difference is exactly the 1 kg tolerance', async () => {
    tripApi.getDeliveryData.and.resolveTo({
      trip: { status: 'In transit', _demoId: 'trip-weight-2' },
      destinations: [{ vendorDestinationId: 'dest-1' }],
      deliveries: [{ vendorDestinationId: 'dest-1', broiler: 10, culls: 0, broilerWeight: 29 }],
      supplierPickups: [{ vendorId: 'sup-1', vendorName: 'Supplier 1', broiler: { quantity: 10, rate: 10, total: 150 }, culls: { quantity: 0, rate: 0, total: 0 }, feed: { quantity: 0, rate: 0, total: 0 }, total: 150 }],
      supplierReceipts: [{ vendorId: 'sup-1', broilerQuantity: 10, broilerWeight: 30 }],
      mortalities: [],
      loadedBroiler: 10,
      loadedCulls: 0,
      loadedBirds: 10
    });

    await expectAsync(service.submitForReconciliation('trip-weight-2')).toBeResolvedTo('completed');
    expect(tripApi.updateTripStatus).toHaveBeenCalledWith('trip-weight-2', 'Completed');
  });

  it('ignores non-broiler weights when checking weight reconciliation mismatch', async () => {
    tripApi.getDeliveryData.and.resolveTo({
      trip: { status: 'In transit', _demoId: 'trip-weight-broiler' },
      orderTypes: [
        { id: 1, name: 'Broiler' },
        { id: 2, name: 'Culls' }
      ],
      destinations: [{ vendorDestinationId: 'dest-1' }],
      deliveries: [{
        vendorDestinationId: 'dest-1',
        broiler: 10,
        culls: 5,
        broilerWeight: 30,
        cullsWeight: 2,
        orderLines: JSON.stringify([
          { orderTypeId: 1, quantity: 10, weight: 30, rate: 100 },
          { orderTypeId: 2, quantity: 5, weight: 2, rate: 80 }
        ])
      }],
      supplierPickups: [{ vendorId: 'sup-1', vendorName: 'Supplier 1', broiler: { quantity: 10, rate: 10, total: 150 }, culls: { quantity: 5, rate: 10, total: 50 }, feed: { quantity: 0, rate: 0, total: 0 }, total: 200 }],
      supplierReceipts: [{
        vendorId: 'sup-1',
        broilerQuantity: 10,
        cullsQuantity: 5,
        broilerWeight: 30,
        cullsWeight: 10,
        orderLines: JSON.stringify([
          { orderTypeId: 1, quantity: 10, weight: 30, rate: 100 },
          { orderTypeId: 2, quantity: 5, weight: 10, rate: 80 }
        ])
      }],
      mortalities: [],
      expenses: [],
      loadedBroiler: 10,
      loadedCulls: 5,
      loadedBirds: 15
    });

    await expectAsync(service.submitForReconciliation('trip-weight-broiler')).toBeResolvedTo('completed');
    expect(tripApi.updateTripStatus).toHaveBeenCalledWith('trip-weight-broiler', 'Completed');
  });

  it('ignores culls mortality weight when reconciling broiler weights', async () => {
    tripApi.getDeliveryData.and.resolveTo({
      trip: { status: 'In transit', _demoId: 'trip-weight-cull-mort' },
      orderTypes: [
        { id: 1, name: 'Broiler' },
        { id: 2, name: 'Culls' }
      ],
      destinations: [{ vendorDestinationId: 'dest-1' }],
      deliveries: [{
        vendorDestinationId: 'dest-1',
        broiler: 8,
        culls: 3,
        broilerWeight: 25.5,
        cullsWeight: 3,
        orderLines: JSON.stringify([
          { orderTypeId: 1, quantity: 8, weight: 25.5, rate: 100 },
          { orderTypeId: 2, quantity: 3, weight: 3, rate: 80 }
        ])
      }],
      supplierPickups: [{ vendorId: 'sup-1', vendorName: 'Supplier 1', broiler: { quantity: 10, rate: 10, total: 150 }, culls: { quantity: 5, rate: 10, total: 50 }, feed: { quantity: 0, rate: 0, total: 0 }, total: 200 }],
      supplierReceipts: [{
        vendorId: 'sup-1',
        broilerQuantity: 10,
        cullsQuantity: 5,
        broilerWeight: 30,
        cullsWeight: 5,
        orderLines: JSON.stringify([
          { orderTypeId: 1, quantity: 10, weight: 30, rate: 100 },
          { orderTypeId: 2, quantity: 5, weight: 5, rate: 80 }
        ])
      }],
      mortalities: [
        { quantity: 2, weight: 4.5, remarks: 'Broiler transit loss' },
        { quantity: 2, weight: 3.5, remarks: 'Culls died in crate' }
      ],
      expenses: [],
      loadedBroiler: 10,
      loadedCulls: 5,
      loadedBirds: 15
    });

    await expectAsync(service.submitForReconciliation('trip-weight-cull-mort')).toBeResolvedTo('completed');
    expect(tripApi.updateTripStatus).toHaveBeenCalledWith('trip-weight-cull-mort', 'Completed');
  });

  it('updates one mortality record without counting its prior quantity twice', async () => {
    tripApi.getDeliveryData.and.resolveTo({
      trip: { status: 'In transit', _demoId: 'trip-1' },
      destinations: [],
      deliveries: [{ broiler: 10, culls: 0 }],
      supplierPickups: [],
      supplierReceipts: [],
      mortalities: [{ _demoId: 'mort-1', quantity: 2 }, { _demoId: 'mort-2', quantity: 3 }],
      loadedBroiler: 20,
      loadedCulls: 0,
      loadedBirds: 20
    });
    tripApi.saveMortality.and.resolveTo();

    await service.saveTripMortality('trip-1', 7, 'Updated record', [], [], 'mort-1');

    expect(tripApi.saveMortality).toHaveBeenCalledWith('trip-1', 7, 'Updated record', 'mort-1');
  });

  it('deletes only a mortality record belonging to the trip', async () => {
    tripApi.getDeliveryData.and.resolveTo({
      trip: { status: 'In transit', _demoId: 'trip-1' },
      destinations: [],
      deliveries: [],
      supplierPickups: [],
      supplierReceipts: [],
      mortalities: [{ _demoId: 'mort-1', quantity: 2, remarks: 'Loss' }],
      loadedBroiler: 2,
      loadedCulls: 0,
      loadedBirds: 2
    });
    tripApi.deleteMortality.and.resolveTo();

    await service.deleteTripMortality('trip-1', 'mort-1');

    expect(tripApi.deleteMortality).toHaveBeenCalledWith('trip-1', { _demoId: 'mort-1', quantity: 2, remarks: 'Loss' });
  });

  it('completes a trip without a mortality record when birds reconcile exactly', async () => {
    tripApi.getDeliveryData.and.resolveTo({
      trip: { status: 'In transit', _demoId: 'trip-1' },
      destinations: [{ vendorDestinationId: 'dest-1' }],
      deliveries: [{ vendorDestinationId: 'dest-1', broiler: 15, culls: 0, broilerWeight: 30 }],
      supplierPickups: [{ vendorId: 'sup-1', vendorName: 'Supplier 1', broiler: { quantity: 15, rate: 10, total: 150 }, culls: { quantity: 0, rate: 0, total: 0 }, feed: { quantity: 0, rate: 0, total: 0 }, total: 150 }],
      supplierReceipts: [{ vendorId: 'sup-1', broilerQuantity: 15, broilerWeight: 30 }],
      mortalities: [],
      loadedBroiler: 15,
      loadedCulls: 0,
      loadedBirds: 15
    });

    await expectAsync(service.submitForReconciliation('trip-1')).toBeResolvedTo('completed');
    expect(tripApi.updateTripStatus).toHaveBeenCalledWith('trip-1', 'Completed');
  });

  it('rejects trip creation if the driver is already assigned to an active trip', async () => {
    records['trips'] = [{
      _demoId: 'trip-active',
      tripNumber: 'TR-0002',
      driverId: 'employees-1',
      status: 'In transit'
    }];

    await expectAsync(service.createTrip(input, 'Sales Manager'))
      .toBeRejectedWithError('The selected driver is already assigned to an active trip.');
  });

  it('allows trip creation if the driver was assigned to a completed trip', async () => {
    records['trips'] = [{
      _demoId: 'trip-old',
      tripNumber: 'TR-0001',
      driverId: 'employees-1',
      status: 'Completed'
    }];

    const created = await service.createTrip(input, 'Sales Manager');
    expect(created['tripNumber']).toBe('TR-0002');
  });

  it('rejects trip creation if the supervisor is already assigned to an active trip', async () => {
    records['trips'] = [{
      _demoId: 'trip-active',
      tripNumber: 'TR-0002',
      driverId: 'other-driver',
      supervisorId: 'sup-1',
      status: 'Assigned'
    }];

    const inputWithSupervisor: CreateTripInput = {
      ...input,
      supervisorId: 'sup-1'
    };

    await expectAsync(service.createTrip(inputWithSupervisor, 'Sales Manager'))
      .toBeRejectedWithError('The selected supervisor is already assigned to an active trip.');
  });
});
