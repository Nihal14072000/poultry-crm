import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { UserSession } from '../models/auth.model';
import { CreateTripInput } from '../models/trip.model';
import { TripFormOptions, TripApiService } from './trip-api.service';
import { SessionAuthService } from './session-auth.service';

describe('TripApiService', () => {
  let service: TripApiService;
  let http: HttpTestingController;

  const options: TripFormOptions = {
    vehicles: [{ _demoId: '21', vehicle: 'MH-12-AB-4521', type: 'Truck', status: 'Active' }],
    drivers: [{ _demoId: '12', name: 'Asha Patil', address: 'Nashik', number: 'DL-12', status: 'Active' }],
    labourers: [{ _demoId: '13', name: 'Ravi Labour', address: 'Nashik', number: '', status: 'Active' }],
    suppliers: [{ _demoId: '31', name: 'Farm Vendor', contact: 'Vendor Desk', location: 'Nashik', status: 'Active' }],
    supervisors: [{ _demoId: '41', name: 'Supervisor One', address: 'Pune', number: 'SUP-41', status: 'Active' }],
    deliveryVendors: [{ _demoId: '51', name: 'Market Vendor', contact: 'Receiving', location: 'Pune', status: 'Active' }],
    trips: [],
    orderTypeIds: { broiler: 1, culls: 2, feed: 3 }
  };

  const input: CreateTripInput = {
    tripDate: '2026-10-23',
    vehicleId: '21',
    driverId: '12',
    labourId: '13',
    supervisorId: '41',
    route: 'Nashik to Pune',
    vendorPickups: [{
      vendorId: '31',
      broiler: { quantity: 10, weight: 22.5, rate: 100 },
      culls: { quantity: 2, weight: 3, rate: 40 },
      feed: { quantity: 5, weight: 5, rate: 20 }
    }],
    vendorDeliveries: [{
      vendorDestinationId: '51',
      broilerQuantity: 8, broilerWeight: 18, broilerRate: 110,
      cullsQuantity: 1, cullsWeight: 1.5, cullsRate: 45,
      feedQuantity: 2, feedWeight: 2, feedRate: 25
    }]
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [TripApiService, provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(TripApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads all supplier and delivery party records from their endpoints', async () => {
    const result = service.getFormOptions();
    http.expectOne('http://localhost:8080/api/vehicles').flush([]);
    http.expectOne('http://localhost:8080/api/drivers').flush([{
      id: 12, name: 'Asha Patil', address: 'Nashik', number: 'DL-12', type: 'DRIVER', status: 'Active',
      isActive: true, isDeleted: false, createDate: null, updatedDate: null, createdBy: null, updatedBy: null
    }]);
    http.expectOne('http://localhost:8080/api/employees').flush([
      { id: 13, name: 'Ravi Labour', address: 'Nashik', number: '', type: 'LABOUR', status: 'Active', isActive: true, isDeleted: false },
      { id: 14, name: 'Inactive Labour', address: 'Nashik', number: '', type: 'LABOUR', status: 'Inactive', isActive: false, isDeleted: false },
      { id: 15, name: 'Another Driver', address: 'Nashik', number: '', type: 'DRIVER', status: 'Active', isActive: true, isDeleted: false }
    ]);
    http.expectOne('http://localhost:8080/api/buying-parties').flush([
      { id: 31, name: 'Active supplier', location: 'Nashik', isActive: true, isDeleted: false },
      { id: 32, name: 'Inactive supplier', location: 'Pune', isActive: false, isDeleted: false }
    ]);
    http.expectOne('http://localhost:8080/api/supervisors').flush([{
      id: 41, name: 'Supervisor One', address: 'Pune', number: 'SUP-41', type: 'SUPERVISOR', status: 'Active',
      isActive: true, isDeleted: false, createDate: null, updatedDate: null, createdBy: null, updatedBy: null
    }]);
    http.expectOne('http://localhost:8080/api/selling-parties').flush([
      { id: 51, name: 'Active delivery vendor', location: 'Pune', isActive: true, isDeleted: false },
      { id: 52, name: 'Inactive delivery vendor', location: 'Mumbai', isActive: false, isDeleted: false }
    ]);
    http.expectOne('http://localhost:8080/api/trips').flush([]);
    http.expectOne('http://localhost:8080/api/order-types').flush([
      { id: 1, name: 'Broiler', isActive: true, isDeleted: false },
      { id: 2, name: 'Culls', isActive: true, isDeleted: false },
      { id: 3, name: 'Feed', isActive: true, isDeleted: false }
    ]);
    http.expectOne('http://localhost:8080/api/routes').flush([
      { id: 9, name: 'Pune - Mumbai', isActive: true, isDeleted: false },
      { id: 10, name: 'Inactive Route', isActive: false, isDeleted: false }
    ]);

    const options = await result;
    expect(options.routes).toEqual([{ id: 9, name: 'Pune - Mumbai' }]);
    expect(options.allRoutes).toEqual([
      { id: 10, name: 'Inactive Route', isActive: false },
      { id: 9, name: 'Pune - Mumbai', isActive: true }
    ]);
    expect(options.drivers).toEqual([{
      _demoId: '12', name: 'Asha Patil', address: 'Nashik', number: 'DL-12', status: 'Active'
    }]);
    expect(options.labourers).toEqual([{
      _demoId: '13', name: 'Ravi Labour', address: 'Nashik', number: '', status: 'Active'
    }]);
    expect(options.supervisors).toEqual([{
      _demoId: '41', name: 'Supervisor One', address: 'Pune', number: 'SUP-41', status: 'Active'
    }]);
    expect(options.suppliers.map((supplier) => supplier['name'])).toEqual(['Active supplier', 'Inactive supplier']);
    expect(options.deliveryVendors.map((vendor) => vendor['name'])).toEqual(['Active delivery vendor', 'Inactive delivery vendor']);
  });

  it('returns every buying party, including inactive and deleted records', async () => {
    const result = service.getBuyingParties();
    http.expectOne('http://localhost:8080/api/buying-parties').flush([
      { id: 31, name: 'Active supplier', outstanding: 125, isActive: true, isDeleted: false },
      { id: 32, name: 'Inactive supplier', isActive: false, isDeleted: false },
      { id: 33, name: 'Deleted supplier', outstanding: null, isActive: true, isDeleted: true }
    ]);

    await expectAsync(result).toBeResolvedTo([
      jasmine.objectContaining({ _demoId: '31', name: 'Active supplier', outstanding: 125, status: 'Active' }),
      jasmine.objectContaining({ _demoId: '32', name: 'Inactive supplier', status: 'Inactive' }),
      jasmine.objectContaining({ _demoId: '33', name: 'Deleted supplier', outstanding: null, status: 'Deleted' })
    ]);
  });

  it('returns every selling party without filtering inactive records', async () => {
    const result = service.getSellingParties();
    http.expectOne('http://localhost:8080/api/selling-parties').flush([
      { id: 51, name: 'Active buyer', isActive: true, isDeleted: false },
      { id: 52, name: 'Inactive buyer', isActive: false, isDeleted: false }
    ]);

    await expectAsync(result).toBeResolvedTo([
      jasmine.objectContaining({ _demoId: '51', name: 'Active buyer', status: 'Active' }),
      jasmine.objectContaining({ _demoId: '52', name: 'Inactive buyer', status: 'Inactive' })
    ]);
  });

  it('loads party orders with the requested party ID and type', async () => {
    const sellingResult = service.getPartyOrders('11', 'S');
    const sellingRequest = http.expectOne((request) =>
      request.url === 'http://localhost:8080/api/orders' &&
      request.params.get('partyId') === '11' &&
      request.params.get('partyType') === 'S'
    );
    sellingRequest.flush([{ id: 1, orderTypeId: 1 }]);

    const buyingResult = service.getPartyOrders('7', 'B');
    const buyingRequest = http.expectOne((request) =>
      request.url === 'http://localhost:8080/api/orders' &&
      request.params.get('partyId') === '7' &&
      request.params.get('partyType') === 'B'
    );
    buyingRequest.flush([{ id: 2, orderTypeId: 2 }]);
    http.expectOne('http://localhost:8080/api/order-types').flush([
      { id: 1, name: 'Broiler' },
      { id: 2, name: 'Culls' }
    ]);

    await expectAsync(sellingResult).toBeResolvedTo([{ id: 1, orderTypeId: 1, orderTypeName: 'Broiler' }]);
    await expectAsync(buyingResult).toBeResolvedTo([{ id: 2, orderTypeId: 2, orderTypeName: 'Culls' }]);

    await service.getOrderTypes();
    http.expectNone('http://localhost:8080/api/order-types');
  });

  it('loads a party order total for sales and purchases', async () => {
    const sellingResult = service.getPartyOrderTotal('11', 'S');
    http.expectOne((request) =>
      request.url === 'http://localhost:8080/api/orders/total' &&
      request.params.get('partyId') === '11' &&
      request.params.get('partyType') === 'S'
    ).flush(5500);

    const buyingResult = service.getPartyOrderTotal('7', 'B');
    http.expectOne((request) =>
      request.url === 'http://localhost:8080/api/orders/total' &&
      request.params.get('partyId') === '7' &&
      request.params.get('partyType') === 'B'
    ).flush('3200.50');

    await expectAsync(sellingResult).toBeResolvedTo(5500);
    await expectAsync(buyingResult).toBeResolvedTo(3200.5);
  });

  it('posts a buying party to the buying-parties endpoint', async () => {
    const party = { name: 'Farm supplier', contact: 'Pat', location: 'Nashik', outstanding: 275.5, isActive: true };
    const result = service.createParty('buying', party);
    const request = http.expectOne('http://localhost:8080/api/buying-parties');

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ ...party, isDeleted: false });
    request.flush({ id: 33 });

    await expectAsync(result).toBeResolved();
  });

  it('posts a selling party to the selling-parties endpoint', async () => {
    const party = { name: 'Market buyer', contact: 'Receiving', location: 'Pune', outstanding: 0, isActive: false };
    const result = service.createParty('selling', party);
    const request = http.expectOne('http://localhost:8080/api/selling-parties');

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ ...party, isDeleted: false });
    request.flush({ id: 54 });

    await expectAsync(result).toBeResolved();
  });

  it('updates a party through its matching endpoint with the party ID', async () => {
    const party = { name: 'Farm supplier', contact: 'Pat', location: 'Nashik', outstanding: 275.5, isActive: true, isDeleted: false };
    const result = service.updateParty('buying', '33', party);
    const request = http.expectOne('http://localhost:8080/api/buying-parties/33');

    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ ...party, id: 33 });
    request.flush({ id: 33 });

    await expectAsync(result).toBeResolved();
  });

  it('soft-deletes a selling party using the update endpoint', async () => {
    const party = { name: 'Market buyer', contact: 'Receiving', location: 'Pune', outstanding: 0, isActive: false, isDeleted: true };
    const result = service.updateParty('selling', '54', party);
    const request = http.expectOne('http://localhost:8080/api/selling-parties/54');

    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ ...party, id: 54 });
    request.flush({ id: 54 });

    await expectAsync(result).toBeResolved();
  });

  it('lists only trips assigned to the signed-in driver', async () => {
    spyOnProperty(TestBed.inject(SessionAuthService), 'currentUser', 'get').and.returnValue({
      id: 12, name: 'Asha Patil', email: 'asha@example.com', role: 'Driver', permissions: '',
      status: 'Active', authenticatedAt: ''
    } satisfies UserSession);
    const result = service.getTrips();
    http.expectOne('http://localhost:8080/api/trips').flush([
      { tripId: 101, date: '2026-10-23', route: 'A to B', driver: { id: 12 }, supervisor: { id: 41 } },
      { tripId: 102, date: '2026-10-24', route: 'C to D', driver: { id: 13 }, supervisor: { id: 41 } }
    ]);
    http.expectOne('http://localhost:8080/api/vehicles').flush([]);
    http.expectOne('http://localhost:8080/api/drivers').flush([]);

    await expectAsync(result).toBeResolvedTo([
      jasmine.objectContaining({ _demoId: '101', driverId: '12' })
    ]);
  });

  it('lists only trips assigned to the signed-in supervisor', async () => {
    spyOnProperty(TestBed.inject(SessionAuthService), 'currentUser', 'get').and.returnValue({
      id: 41, name: 'Supervisor One', email: 'supervisor@example.com', role: 'Supervisor', permissions: '',
      status: 'Active', authenticatedAt: ''
    } satisfies UserSession);
    const result = service.getTrips();
    http.expectOne('http://localhost:8080/api/trips').flush([
      { tripId: 101, date: '2026-10-23', route: 'A to B', driver: { id: 12 }, supervisor: { id: 41 } },
      { tripId: 102, date: '2026-10-24', route: 'C to D', driver: { id: 13 }, supervisor: { id: 42 } }
    ]);
    http.expectOne('http://localhost:8080/api/vehicles').flush([]);
    http.expectOne('http://localhost:8080/api/drivers').flush([]);

    await expectAsync(result).toBeResolvedTo([
      jasmine.objectContaining({ _demoId: '101', supervisorId: '41' })
    ]);
  });

  it('inserts the trip and all nested orders with one API request', async () => {
    const result = service.insertTrip(input, options);
    const request = http.expectOne('http://localhost:8080/api/trips/insert');

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      vehicle: {
        id: 21, name: 'Truck', vehNumber: 'MH-12-AB-4521', registrationNo: '',
        regValidity: null, insuranceNo: '', insuranceValidity: null, isActive: true, isDeleted: false
      },
      driver: {
        id: 12, name: 'Asha Patil', address: 'Nashik', number: 'DL-12', status: 'Active',
        isActive: true, isDeleted: false
      },
      labour: {
        id: 13, name: 'Ravi Labour', address: 'Nashik', number: '', status: 'Active',
        isActive: true, isDeleted: false
      },
      supervisor: {
        id: 41, name: 'Supervisor One', address: 'Pune', number: 'SUP-41', status: 'Active',
        isActive: true, isDeleted: false
      },
      buyingParties: [{
        id: 31, name: 'Farm Vendor', contact: 'Vendor Desk', location: 'Nashik',
        isActive: true, isDeleted: false,
        order: [
          { orderTypeId: 1, qty: 10, weight: 22.5, rate: 100, total: 2250, isActive: true, isDeleted: false },
          { orderTypeId: 2, qty: 2, weight: 3, rate: 40, total: 120, isActive: true, isDeleted: false },
          { orderTypeId: 3, qty: 5, weight: 5, rate: 20, total: 100, isActive: true, isDeleted: false }
        ]
      }],
      sellingParties: [{
        id: 51, name: 'Market Vendor', contact: 'Receiving', location: 'Pune',
        isActive: true, isDeleted: false,
        order: [
          { orderTypeId: 1, qty: 8, weight: 18, rate: 110, total: 1980, isActive: true, isDeleted: false },
          { orderTypeId: 2, qty: 1, weight: 1.5, rate: 45, total: 67.5, isActive: true, isDeleted: false },
          { tripId: 12, orderTypeId: 3, qty: 2, weight: 2, rate: 25, total: 50, isActive: true, isDeleted: false }
        ]
      }],
      route: 'Nashik to Pune',
      date: '2026-10-23',
      status: 'Assigned'
    });
    expect(request.request.body['driver']['type']).toBeUndefined();
    expect(request.request.body['supervisor']['type']).toBeUndefined();
    request.flush({ tripId: 107, date: '2026-10-23', route: 'Nashik to Pune', status: 'Assigned' });

    await expectAsync(result).toBeResolvedTo(jasmine.objectContaining({ _demoId: '107', tripDate: '2026-10-23' }));
  });

  it('updates an in-transit trip and sends the selected labour employee', async () => {
    const result = service.updateTrip('107', input, options);
    http.expectOne('http://localhost:8080/api/trips/107').flush({
      tripId: 107, date: '2026-10-23', route: 'Nashik to Pune', status: 'In transit'
    });
    const request = http.expectOne('http://localhost:8080/api/trips/107/update');

    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual(jasmine.objectContaining({
      labour: {
        id: 13, name: 'Ravi Labour', address: 'Nashik', number: '', status: 'Active',
        isActive: true, isDeleted: false
      },
      tripId: 107,
      status: 'In transit'
    }));
    request.flush({ tripId: 107, date: '2026-10-23', route: 'Nashik to Pune', status: 'In transit' });

    await expectAsync(result).toBeResolvedTo(jasmine.objectContaining({ status: 'In transit' }));
  });

  it('updates a completed trip', async () => {
    const result = service.updateTrip('107', input, options);
    http.expectOne('http://localhost:8080/api/trips/107').flush({
      tripId: 107, date: '2026-10-23', route: 'Nashik to Pune', status: 'Completed'
    });
    const request = http.expectOne('http://localhost:8080/api/trips/107/update');
    expect(request.request.body['status']).toBe('Completed');
    request.flush({ tripId: 107, date: '2026-10-23', route: 'Nashik to Pune', status: 'Completed' });

    await expectAsync(result).toBeResolvedTo(jasmine.objectContaining({ status: 'Completed' }));
  });

  it('deletes a trip through the trips API', async () => {
    const result = service.deleteTrip('12');
    const request = http.expectOne('http://localhost:8080/api/trips/12');

    expect(request.request.method).toBe('DELETE');
    request.flush(null);

    await expectAsync(result).toBeResolved();
  });

  it('loads all trip delivery data from the consolidated endpoint', async () => {
    const result = service.getDeliveryData('12', [], ['84']);
    const detailsRequest = http.expectOne('http://localhost:8080/api/trips/12/delivery-details');
    expect(detailsRequest.request.method).toBe('GET');
    detailsRequest.flush({
      trip: {
        tripId: 12,
        date: '2026-10-25',
        route: 'Nashik to Pune',
        status: 'In transit',
        vehicle: { id: 21, name: 'Truck', vehNumber: 'MH-12-AB-4521' },
        driver: { id: 12, name: 'Asha Patil' },
        labour: { id: 13, name: 'Ravi Labour' },
        supervisor: { id: 41, name: 'Supervisor One' },
        buyingParties: [{
          id: 31,
          name: 'Farm Vendor',
          order: [
            { orderTypeId: 1, qty: 10, weight: 22, rate: 100, total: 2200 },
            { orderTypeId: 2, qty: 0, weight: 0, rate: 40, total: 0 },
            { orderTypeId: 3, qty: 5, weight: 5, rate: 20, total: 100 }
          ]
        }],
        sellingParties: [{
          id: 51,
          name: 'Market Vendor',
          location: 'Pune',
          order: [
            { orderTypeId: 1, qty: 8, weight: 18, rate: 110, total: 1980 },
            { orderTypeId: 2, qty: 0, weight: 0, rate: 45, total: 0 },
            { orderTypeId: 3, qty: 0, weight: 0, rate: 25, total: 0 }
          ]
        }]
      },
      supplierPickups: [{
        id: 81,
        buyingParty: { id: 31, name: 'Farm Vendor' },
        actualOrders: [
          { orderTypeId: 1, qty: 9, weight: 20, rate: 100, total: 2000 },
          { orderTypeId: 3, qty: 4, weight: 4, rate: 20, total: 80 }
        ],
        note: 'Received at farm',
        isActive: true,
        isDeleted: false
      }],
      deliveries: [{
        id: 75,
        supplierPickup: { id: 81, isActive: true, isDeleted: false },
        vendorDeliveries: [{
          id: 82,
          sellingParty: { id: 51, name: 'Market Vendor' },
          actualOrders: [{ orderTypeId: 1, qty: 8, weight: 18, rate: 110, total: 1980 }],
          note: 'Received by vendor',
          isActive: true,
          isDeleted: false
        }],
        isActive: true,
        isDeleted: false
      }],
      mortalities: [
        { id: 91, tripId: 12, combinedMortality: 1, reason: 'Transit loss', isActive: true },
        { id: 92, tripId: 12, combinedMortality: 2, reason: 'Second loss', isActive: true }
      ],
      expenses: [{
        id: 101, tripId: 12, amount: 250, category: 'FUEL',
        expenseDate: '2026-10-25', isActive: true, isDeleted: false
      }]
    });
    http.expectOne('http://localhost:8080/api/order-types').flush([
      { id: 1, name: 'Broiler', isActive: true },
      { id: 2, name: 'Culls', isActive: true },
      { id: 3, name: 'Feed', isActive: true }
    ]);

    await Promise.resolve();
    await Promise.resolve();
    const pendingVendor = http.expectOne('http://localhost:8080/api/vendor-deliveries/84');
    const pendingOrders = http.expectOne('http://localhost:8080/api/vendor-deliveries/84/orders');
    pendingVendor.flush({ id: 84, sellingPartyId: 51, note: 'Second delivery', isActive: true });
    pendingOrders.flush([
      { orderTypeId: 1, qty: 1, weight: 2, rate: 110, total: 220 }
    ]);

    // Pending local drafts are included after their individual requests finish.
    await Promise.resolve();
    const finalData = await result;
    expect(finalData.trip['_demoId']).toBe('12');
    expect(finalData.trip['labourId']).toBe('13');
    expect(finalData.trip['labourName']).toBe('Ravi Labour');
    expect(finalData.supplierReceipts[0]['broilerQuantity']).toBe(9);
    expect(finalData.supplierReceipts[0]['vendorId']).toBe('31');
    expect(finalData.destinations[0]['_demoId']).toBe('51');
    expect(finalData.deliveries.map((delivery) => delivery['_demoId'])).toEqual(['82', '84']);
    expect(finalData.deliveries[0]['vendorDestinationId']).toBe('51');
    expect(finalData.deliveries[0]['broiler']).toBe(8);
    expect(finalData.deliveries[1]['broiler']).toBe(1);
    expect(finalData.mortalities).toEqual([
      jasmine.objectContaining({ quantity: 1, remarks: 'Transit loss' }),
      jasmine.objectContaining({ quantity: 2, remarks: 'Second loss' })
    ]);
    expect(finalData.expenses).toEqual([
      jasmine.objectContaining({ id: 101, amount: 250, category: 'FUEL' })
    ]);
    expect(finalData.loadedBirds).toBe(9);
    http.expectNone('http://localhost:8080/api/trips/12/retrieve');
    http.expectNone('http://localhost:8080/api/deliveries/trip/12/retrieve');
    http.expectNone('http://localhost:8080/api/mortalities/trip/12');
    http.expectNone('http://localhost:8080/api/deliveries/75/retrieve');
    http.expectNone('http://localhost:8080/api/supplier-pickups/81/retrieve');
  });

  it('creates supplier pickups and persists actual orders through the order endpoint', async () => {
    const result = service.saveSupplierPickup('12', '31', {
      broiler: 9, broilerWeight: 20, broilerRate: 100,
      culls: 0, cullsWeight: 0, cullsRate: 40,
      feed: 4, feedWeight: 4, feedRate: 20,
      note: 'Received at farm'
    });
    http.expectOne('http://localhost:8080/api/order-types').flush([
      { id: 1, name: 'Broiler', isActive: true },
      { id: 2, name: 'Culls', isActive: true },
      { id: 3, name: 'Feed', isActive: true }
    ]);

    const createPickup = http.expectOne('http://localhost:8080/api/supplier-pickups');
    expect(createPickup.request.method).toBe('POST');
    expect(createPickup.request.body).toEqual({
      buyingPartyId: 31,
      note: 'Received at farm',
      isActive: true,
      isDeleted: false
    });
    createPickup.flush({ id: 81 });

    const orders = http.expectOne('http://localhost:8080/api/supplier-pickups/81/orders');
    expect(orders.request.method).toBe('PUT');
    expect(orders.request.body).toEqual([
      { tripId: 12, orderTypeId: 1, qty: 9, weight: 20, rate: 100, total: 2000, isActive: true, isDeleted: false },
      { tripId: 12, orderTypeId: 3, qty: 4, weight: 4, rate: 20, total: 80, isActive: true, isDeleted: false }
    ]);
    orders.flush([]);
    http.expectNone('http://localhost:8080/api/deliveries');
    await expectAsync(result).toBeResolvedTo('81');
  });

  it('links pending supplier pickup IDs to the trip only when finalizing', async () => {
    const result = service.linkSupplierPickups('12', ['81', '82']);
    http.expectOne('http://localhost:8080/api/deliveries').flush([
      { id: 75, tripId: 12, supplierPickupId: 81, isActive: true, isDeleted: false }
    ]);
    const link = http.expectOne('http://localhost:8080/api/deliveries');
    expect(link.request.method).toBe('POST');
    expect(link.request.body).toEqual({
      tripId: 12, supplierPickupId: 82, isActive: true, isDeleted: false
    });
    link.flush({ id: 75 });
    await expectAsync(result).toBeResolved();
  });

  it('persists a vendor delivery through the documented entity and order endpoints', async () => {
    const result = service.saveVendorDelivery('12', '51', {
      broiler: 2, broilerWeight: 5.5, broilerRate: 110,
      culls: 0, cullsWeight: 0, cullsRate: 45,
      feed: 0, feedWeight: 0, feedRate: 25,
      note: 'Shortage noted'
    });
    http.expectOne('http://localhost:8080/api/order-types').flush([
      { id: 1, name: 'Broiler', isActive: true },
      { id: 2, name: 'Culls', isActive: true },
      { id: 3, name: 'Feed', isActive: true }
    ]);
    const createVendor = http.expectOne('http://localhost:8080/api/vendor-deliveries');
    expect(createVendor.request.method).toBe('POST');
    expect(createVendor.request.body).toEqual({
      sellingPartyId: 51, note: 'Shortage noted', isActive: true, isDeleted: false
    });
    createVendor.flush({ id: 83 });
    const orders = http.expectOne('http://localhost:8080/api/vendor-deliveries/83/orders');
    expect(orders.request.method).toBe('PUT');
    expect(orders.request.body).toEqual([{
      orderTypeId: 1, qty: 2, weight: 5.5, rate: 110, total: 605,
      isActive: true, isDeleted: false
    }]);
    orders.flush([]);
    http.expectNone('http://localhost:8080/api/deliveries');
    await expectAsync(result).toBeResolvedTo('83');
  });

  it('updates an existing vendor delivery and its actual orders', async () => {
    const result = service.saveVendorDelivery('12', '51', {
      broiler: 8, broilerWeight: 18, broilerRate: 115,
      culls: 1, cullsWeight: 1.5, cullsRate: 50,
      feed: 2, feedWeight: 2, feedRate: 25, note: 'Corrected receipt'
    }, '83');
    http.expectOne('http://localhost:8080/api/order-types').flush([
      { id: 1, name: 'Broiler', isActive: true },
      { id: 2, name: 'Culls', isActive: true },
      { id: 3, name: 'Feed', isActive: true }
    ]);

    const vendor = http.expectOne('http://localhost:8080/api/vendor-deliveries/83');
    expect(vendor.request.method).toBe('PUT');
    expect(vendor.request.body).toEqual({
      id: 83, sellingPartyId: 51, note: 'Corrected receipt', isActive: true, isDeleted: false
    });
    vendor.flush(null);

    const orders = http.expectOne('http://localhost:8080/api/vendor-deliveries/83/orders');
    expect(orders.request.method).toBe('PUT');
    expect(orders.request.body).toEqual([
      { tripId: 12, orderTypeId: 1, qty: 8, weight: 18, rate: 115, total: 2070, isActive: true, isDeleted: false },
      { tripId: 12, orderTypeId: 2, qty: 1, weight: 1.5, rate: 50, total: 75, isActive: true, isDeleted: false },
      { tripId: 12, orderTypeId: 3, qty: 2, weight: 2, rate: 25, total: 50, isActive: true, isDeleted: false }
    ]);
    orders.flush([]);
    await expectAsync(result).toBeResolvedTo('83');
  });

  it('creates a new trip mortality record', async () => {
    const result = service.saveMortality('12', 2, 'Transit loss');
    const request = http.expectOne('http://localhost:8080/api/mortalities');

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      tripId: 12,
      combinedMortality: 2,
      reason: 'Transit loss',
      isActive: true,
      isDeleted: false
    });
    request.flush({ id: 92 });

    await expectAsync(result).toBeResolved();
  });

  it('updates an existing trip mortality record', async () => {
    const result = service.saveMortality('12', 3, 'Updated loss', '91');
    const request = http.expectOne('http://localhost:8080/api/mortalities/91');

    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({
      id: 91,
      tripId: 12,
      combinedMortality: 3,
      reason: 'Updated loss',
      isActive: true,
      isDeleted: false
    });
    request.flush(null);

    await expectAsync(result).toBeResolved();
  });

  it('soft-deletes a trip mortality record', async () => {
    const result = service.deleteMortality('12', { _demoId: '91', quantity: 3, remarks: 'Transit loss' });
    const request = http.expectOne('http://localhost:8080/api/mortalities/91');

    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({
      id: 91,
      tripId: 12,
      combinedMortality: 3,
      reason: 'Transit loss',
      isActive: false,
      isDeleted: true
    });
    request.flush(null);

    await expectAsync(result).toBeResolved();
  });

  it('links pending vendor delivery IDs to the trip only when finalizing', async () => {
    const result = service.linkVendorDeliveries('12', ['83', '84']);
    http.expectOne('http://localhost:8080/api/deliveries').flush([
      { id: 75, tripId: 12, vendorDelieveryId: 83, isActive: true, isDeleted: false }
    ]);
    const link = http.expectOne('http://localhost:8080/api/deliveries');
    expect(link.request.method).toBe('POST');
    expect(link.request.body).toEqual({
      tripId: 12, vendorDelieveryId: 84, isActive: true, isDeleted: false
    });
    link.flush({ id: 75 });
    await expectAsync(result).toBeResolved();
  });

  it('rejects fractional order quantities rather than silently truncating them', async () => {
    const invalidInput: CreateTripInput = {
      ...input,
      vendorPickups: [{
        ...input.vendorPickups[0],
        feed: { quantity: 1.5, weight: 1.5, rate: 20 }
      }]
    };

    await expectAsync(service.insertTrip(invalidInput, options))
      .toBeRejectedWithError('The backend order API requires whole-number quantities.');
    http.expectNone('http://localhost:8080/api/trips/insert');
  });

  it('resolves routeId to the configured route name when inserting a trip', async () => {
    const optionsWithRoutes: TripFormOptions = {
      ...options,
      routes: [{ id: 9, name: 'Pune - Mumbai' }],
      allRoutes: [{ id: 9, name: 'Pune - Mumbai', isActive: true }]
    };
    const result = service.insertTrip({ ...input, routeId: '9', route: '' }, optionsWithRoutes);
    const request = http.expectOne('http://localhost:8080/api/trips/insert');

    expect(request.request.method).toBe('POST');
    expect(request.request.body['routeId']).toBe(9);
    expect(request.request.body['route']).toBe('Pune - Mumbai');
    request.flush({ tripId: 108, date: '2026-10-23', routeId: 9, route: 'Pune - Mumbai', status: 'Assigned' });

    await expectAsync(result).toBeResolvedTo(jasmine.objectContaining({
      _demoId: '108',
      routeId: '9',
      route: 'Pune - Mumbai'
    }));
  });
});
