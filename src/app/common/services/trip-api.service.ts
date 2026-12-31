import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Employee } from '../models/directory.model';
import { CreateTripInput, isBroilerOrderTypeName, TripRecord, TripVendorPickup } from '../models/trip.model';
import { ExpenseRecord } from './expenses-api.service';
import { SessionAuthService } from './session-auth.service';

type OrderKind = 'broiler' | 'culls' | 'feed';

interface ApiEntity extends Record<string, unknown> {
  id: number;
  name?: string;
  isActive?: boolean;
  isDeleted?: boolean;
}

interface ApiOrder extends Record<string, unknown> {
  orderTypeId: number;
  qty: number;
  weight: number;
  rate: number;
  total: number;
}

interface ApiParty extends ApiEntity {
  contact?: string;
  location?: string;
  outstanding?: number | null;
  order?: ApiOrder[];
}

interface ApiTrip extends Record<string, unknown> {
  tripId?: number;
  tripNumber?: string;
  tripType?: string;
  id?: number;
  vehicle?: ApiEntity;
  driver?: Employee;
  labour?: Employee;
  supervisor?: Employee;
  buyingParties?: ApiParty[];
  sellingParties?: ApiParty[];
  routeId?: number;
  route?: string;
  date?: string;
  status?: string;
}

interface ApiDelivery extends Record<string, unknown> {
  id?: number;
  tripId?: number;
  supplierPickupId?: number;
  vendorDelieveryId?: number;
  mortalityId?: number;
  isActive?: boolean;
  isDeleted?: boolean;
}

interface ApiActualOrder extends ApiOrder {
  id?: number;
  tripId?: number;
  isActive?: boolean;
  isDeleted?: boolean;
}

interface ApiSupplierPickup extends Record<string, unknown> {
  id?: number;
  buyingPartyId?: number;
  buyingParty?: ApiParty;
  actualOrders?: ApiActualOrder[];
  note?: string;
  billNumber?: string;
  isActive?: boolean;
  isDeleted?: boolean;
}

interface ApiVendorDelivery extends Record<string, unknown> {
  id?: number;
  sellingParty?: ApiParty;
  sellingPartyId?: number;
  actualOrders?: ApiActualOrder[];
  note?: string;
  billNumber?: string;
  createDate?: string;
  isActive?: boolean;
  isDeleted?: boolean;
}

interface ApiMortality extends Record<string, unknown> {
  id?: number;
  tripId?: number;
  combinedMortality?: number;
  weight?: number;
  reason?: string;
  imagePath?: string;
  createDate?: string;
  isActive?: boolean;
  isDeleted?: boolean;
}

interface ApiDeliveryDetails extends ApiDelivery {
  supplierPickup?: ApiSupplierPickup;
  vendorDeliveries?: ApiVendorDelivery[];
}

interface ApiTripDeliveryDetailsResponse {
  trip: ApiTrip;
  supplierPickups?: ApiSupplierPickup[];
  deliveries?: ApiDeliveryDetails[];
  mortalities?: ApiMortality[];
  expenses?: ExpenseRecord[];
}

export interface DeliveryInvoiceRecord {
  id: number;
  tripId: number;
  vendorDeliveryId: number;
  sellingPartyId: number;
  sellingPartyName?: string;
  sellingPartyPhone?: string;
  invoiceNumber: string;
  totalBillAmount: number;
  outstandingBalance: number;
  amountReceived: number;
  balanceDue: number;
  pdfPath: string;
  regenerationCount?: number;
  updatedAt: string;
}

export interface TripRateItem {
  partyRole: 'SELLING' | 'BUYING';
  partyId: number;
  partyName: string;
  orderTypeId: number;
  orderTypeName: string;
  rate: number;
  hasActualOrder: boolean;
  hasProposedOrder: boolean;
}

export interface TripRatesData {
  tripId: number;
  tripNumber?: string;
  date?: string;
  route?: string;
  status?: string;
  items: TripRateItem[];
}

export interface TripRateUpdateItem {
  partyRole: 'SELLING' | 'BUYING';
  partyId: number;
  orderTypeId: number;
  rate: number;
}

export interface TripDeliveryData {
  trip: TripRecord;
  supplierPickups: TripVendorPickup[];
  supplierReceipts: TripRecord[];
  destinations: TripRecord[];
  deliveries: TripRecord[];
  mortalities: TripRecord[];
  expenses: ExpenseRecord[];
  loadedBroiler: number;
  loadedCulls: number;
  loadedBirds: number;
  orderTypes?: Array<{ id: number; name: string }>;
}

export interface TripFormOptions {
  vehicles: TripRecord[];
  drivers: TripRecord[];
  labourers: TripRecord[];
  suppliers: TripRecord[];
  supervisors: TripRecord[];
  deliveryVendors: TripRecord[];
  trips: TripRecord[];
  orderTypeIds: Record<OrderKind, number>;
  orderTypes?: Array<{ id: number; name: string }>;
  allOrderTypes?: Array<{ id: number; name: string; isActive: boolean }>;
  routes?: Array<{ id: number; name: string }>;
  allRoutes?: Array<{ id: number; name: string; isActive: boolean }>;
}

export interface TripDetailsResponse {
  trip: TripRecord;
  vendorPickups: TripVendorPickup[];
  supplierReceipts: TripRecord[];
  vendorDestinations: TripRecord[];
  deliveryEntries: TripRecord[];
}

export interface CollidingTripSummary {
  tripId: number;
  tripNumber?: string | null;
  tripDate?: string | null;
}

export interface PartyMergePreviewResponse {
  partyType: string;
  sourcePartyId: number;
  sourcePartyName: string;
  sourceContact?: string | null;
  sourceLocation?: string | null;
  sourceOutstanding?: number | null;
  targetPartyId: number;
  targetPartyName: string;
  targetContact?: string | null;
  targetLocation?: string | null;
  targetOutstanding?: number | null;
  plannedRelationsToMigrate: number;
  actualRecordsToMigrate: number;
  ordersToMigrate: number;
  paymentsToMigrate: number;
  expensesToMigrate: number;
  settlementsToMigrate: number;
  invoicesToMigrate: number;
  layerTransactionsToMigrate: number;
  collidingTripsCount: number;
  collidingTrips: CollidingTripSummary[];
  collidingOrdersToSoftDelete: number;
  collidingPaymentsToSoftDelete: number;
}

export interface PartyMergeExecuteResponse {
  partyType: string;
  sourcePartyId: number;
  sourcePartyName: string;
  targetPartyId: number;
  targetPartyName: string;
  preservedOutstanding?: number | null;
  collidingTripsHandled: number;
  migratedTripRelations: number;
  migratedOrders: number;
  migratedActualRecords: number;
  migratedPayments: number;
  migratedExpenses: number;
  migratedSettlements: number;
  migratedInvoices: number;
  migratedLayerTransactions: number;
  softDeletedCollidingRecords: number;
}

export interface PartyDirectoryRecord {
  [key: string]: string | number | boolean | null | undefined;
  _demoId: string;
  id: number;
  name: string;
  contact: string;
  location: string;
  outstanding?: number | null;
  isActive: boolean;
  isDeleted: boolean;
  status: string;
}

@Injectable({ providedIn: 'root' })
export class TripApiService {
  private readonly baseUrl = environment.apiUrl;
  private orderTypesRequest?: Promise<ApiEntity[]>;
  private cachedOrderTypesOwner: string | null = null;
  private routesRequest?: Promise<ApiEntity[]>;
  private cachedRoutesOwner: string | null = null;

  constructor(
    private readonly http: HttpClient,
    private readonly auth: SessionAuthService
  ) {}

  async getFormOptions(): Promise<TripFormOptions> {
    const [vehicles, drivers, employees, suppliers, supervisors, deliveryVendors, trips, orderTypes, routes] = await Promise.all([
      firstValueFrom(this.http.get<ApiEntity[]>(`${this.baseUrl}/vehicles`)),
      firstValueFrom(this.http.get<Employee[]>(`${this.baseUrl}/drivers`)),
      firstValueFrom(this.http.get<Employee[]>(`${this.baseUrl}/employees`)),
      firstValueFrom(this.http.get<ApiParty[]>(`${this.baseUrl}/buying-parties`)),
      firstValueFrom(this.http.get<Employee[]>(`${this.baseUrl}/supervisors`)),
      firstValueFrom(this.http.get<ApiParty[]>(`${this.baseUrl}/selling-parties`)),
      firstValueFrom(this.http.get<ApiTrip[]>(`${this.baseUrl}/trips`)),
      this.getOrderTypes(),
      this.getRoutes()
    ]);
    const orderTypeIds = this.getOrderTypeIds(orderTypes);
    const vehicleById = new Map(vehicles.filter(this.isActive).map((vehicle) => [String(vehicle.id), vehicle]));
    const driverById = new Map(drivers.filter(this.isActive).map((driver) => [String(driver.id), driver]));
    return {
      vehicles: vehicles.filter(this.isActive).map((vehicle) => this.vehicleRecord(vehicle)),
      drivers: drivers.filter(this.isActive).map((driver) => this.employeeRecord(driver)),
      labourers: employees.filter((employee) =>
        this.isActive(employee) && employee.type.trim().toLowerCase() === 'labour'
      ).map((employee) => this.employeeRecord(employee)),
      suppliers: suppliers.map((party) => this.partyRecord(party)),
      supervisors: supervisors.filter(this.isActive).map((supervisor) => this.supervisorRecord(supervisor)),
      deliveryVendors: deliveryVendors.map((party) => this.partyRecord(party)),
      trips: trips.filter((trip) => !trip['isDeleted']).map((trip) => this.tripRecord(trip, vehicleById, driverById)),
      orderTypeIds,
      orderTypes: orderTypes
        .filter(this.isActive)
        .map((ot) => ({ id: Number(ot.id), name: String(ot.name ?? '').trim() }))
        .filter((ot) => Number.isSafeInteger(ot.id) && ot.id > 0 && ot.name.length > 0)
        .sort((a, b) => a.name.localeCompare(b.name)),
      allOrderTypes: orderTypes
        .filter((ot) => ot.isDeleted !== true)
        .map((ot) => ({ id: Number(ot.id), name: String(ot.name ?? '').trim(), isActive: ot.isActive !== false }))
        .filter((ot) => Number.isSafeInteger(ot.id) && ot.id > 0 && ot.name.length > 0)
        .sort((a, b) => a.name.localeCompare(b.name)),
      routes: routes
        .filter(this.isActive)
        .map((route) => ({ id: Number(route.id), name: String(route.name ?? '').trim() }))
        .filter((route) => Number.isSafeInteger(route.id) && route.id > 0 && route.name.length > 0)
        .sort((a, b) => a.name.localeCompare(b.name)),
      allRoutes: routes
        .filter((route) => route.isDeleted !== true)
        .map((route) => ({ id: Number(route.id), name: String(route.name ?? '').trim(), isActive: route.isActive !== false }))
        .filter((route) => Number.isSafeInteger(route.id) && route.id > 0 && route.name.length > 0)
        .sort((a, b) => a.name.localeCompare(b.name))
    };
  }

  async getPartiesPage(partyType: 'buying' | 'selling', page = 0, size = 10, search = ''): Promise<{
    items: PartyDirectoryRecord[];
    page: number;
    size: number;
    totalElements: number;
    totalPages: number;
  }> {
    const endpoint = partyType === 'buying' ? 'buying-parties' : 'selling-parties';
    const trimmedSearch = search.trim();
    const params: Record<string, string | number> = { page, size };
    if (trimmedSearch) {
      params['search'] = trimmedSearch;
    }
    const paged = await firstValueFrom(this.http.get<{
      items: ApiParty[];
      page: number;
      size: number;
      totalElements: number;
      totalPages: number;
    }>(`${this.baseUrl}/${endpoint}/paged`, { params }));
    return {
      items: (paged.items ?? []).map((party) => this.partyDirectoryRecord(party)),
      page: paged.page,
      size: paged.size,
      totalElements: paged.totalElements,
      totalPages: paged.totalPages
    };
  }

  async getBuyingParties(): Promise<PartyDirectoryRecord[]> {
    const parties = await firstValueFrom(this.http.get<ApiParty[]>(`${this.baseUrl}/buying-parties`));
    return parties.map((party) => this.partyDirectoryRecord(party));
  }

  async getSellingParties(): Promise<PartyDirectoryRecord[]> {
    const parties = await firstValueFrom(this.http.get<ApiParty[]>(`${this.baseUrl}/selling-parties`));
    return parties.map((party) => this.partyDirectoryRecord(party));
  }

  getPartyOrderTotal(
    partyId: string,
    partyType: 'B' | 'S' | 'SUPPLIER_PICKUP' | 'VENDOR_DELIVERY',
    tripId?: string | number
  ): Promise<number> {
    const params: Record<string, string> = { partyId, partyType };
    if (tripId !== undefined && tripId !== null && String(tripId).trim() !== '') {
      params['tripId'] = String(tripId);
    }
    return firstValueFrom(this.http.get<number | string>(`${this.baseUrl}/orders/total`, { params }))
      .then((value) => {
        const total = Number(value);
        return Number.isFinite(total) ? total : 0;
      });
  }

  getPartyOrders(partyId: string, partyType: 'B' | 'S'): Promise<Record<string, unknown>[]> {
    return Promise.all([
      firstValueFrom(this.http.get<Record<string, unknown>[]>(`${this.baseUrl}/orders`, { params: { partyId, partyType } })),
      this.getOrderTypes()
    ]).then(([orders, orderTypes]) => {
      const names = new Map(orderTypes.map((orderType) => [String(orderType.id), String(orderType.name ?? '')] as const));
      return orders.map((order) => ({
        ...order,
        orderTypeName: names.get(String(order['orderTypeId'] ?? '')) ?? ''
      }));
    });
  }

  private static readonly orderTypesCacheKey = 'flockwise.orderTypes.cache';
  private static readonly routesCacheKey = 'flockwise.routes.cache';

  private currentTenantCacheKey(prefix: string): string {
    const user = this.auth.currentUser;
    return `${prefix}:${user?.email ?? 'anon'}:${user?.tenantName ?? 'default'}`;
  }

  private getCachedApiEntities(
    cacheKey: string,
    endpoint: string,
    currentOwner: string | null,
    currentRequest: Promise<ApiEntity[]> | undefined,
    assign: (owner: string, req: Promise<ApiEntity[]> | undefined) => void
  ): Promise<ApiEntity[]> {
    if (currentOwner !== cacheKey) {
      currentRequest = undefined;
    }
    if (!currentRequest) {
      if (typeof window !== 'undefined') {
        try {
          const cached = window.sessionStorage.getItem(cacheKey);
          if (cached) {
            const parsed: unknown = JSON.parse(cached);
            if (Array.isArray(parsed) && parsed.length > 0) {
              const resolved = Promise.resolve(parsed as ApiEntity[]);
              assign(cacheKey, resolved);
              return resolved;
            }
          }
        } catch {
          // Ignore invalid cache and fetch fresh records.
        }
      }
      const req = firstValueFrom(this.http.get<ApiEntity[]>(`${this.baseUrl}/${endpoint}`))
        .then((rows) => {
          if (typeof window !== 'undefined' && Array.isArray(rows)) {
            try {
              window.sessionStorage.setItem(cacheKey, JSON.stringify(rows));
            } catch {
              // Ignore storage quota errors.
            }
          }
          return rows;
        })
        .catch((error) => {
          assign(cacheKey, undefined);
          throw error;
        });
      assign(cacheKey, req);
      return req;
    }
    assign(cacheKey, currentRequest);
    return currentRequest;
  }

  getOrderTypes(): Promise<ApiEntity[]> {
    return this.getCachedApiEntities(
      this.currentTenantCacheKey(TripApiService.orderTypesCacheKey),
      'order-types',
      this.cachedOrderTypesOwner,
      this.orderTypesRequest,
      (owner, req) => {
        this.cachedOrderTypesOwner = owner;
        this.orderTypesRequest = req;
      }
    );
  }

  invalidateOrderTypesCache(): void {
    this.orderTypesRequest = undefined;
    this.cachedOrderTypesOwner = null;
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage.removeItem(TripApiService.orderTypesCacheKey);
        window.sessionStorage.removeItem(this.currentTenantCacheKey(TripApiService.orderTypesCacheKey));
      } catch {
        // Ignore storage errors.
      }
    }
  }

  getRoutes(): Promise<ApiEntity[]> {
    return this.getCachedApiEntities(
      this.currentTenantCacheKey(TripApiService.routesCacheKey),
      'routes',
      this.cachedRoutesOwner,
      this.routesRequest,
      (owner, req) => {
        this.cachedRoutesOwner = owner;
        this.routesRequest = req;
      }
    );
  }

  invalidateRoutesCache(): void {
    this.routesRequest = undefined;
    this.cachedRoutesOwner = null;
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage.removeItem(TripApiService.routesCacheKey);
        window.sessionStorage.removeItem(this.currentTenantCacheKey(TripApiService.routesCacheKey));
      } catch {
        // Ignore storage errors.
      }
    }
  }

  async createParty(type: 'buying' | 'selling', party: { name: string; contact: string; location: string; outstanding: number | null; isActive: boolean }): Promise<void> {
    const endpoint = type === 'buying' ? 'buying-parties' : 'selling-parties';
    await firstValueFrom(this.http.post(`${this.baseUrl}/${endpoint}`, { ...party, isDeleted: false }));
  }

  async updateParty(
    type: 'buying' | 'selling',
    id: string,
    party: { name: string; contact: string; location: string; outstanding: number | null; isActive: boolean; isDeleted: boolean }
  ): Promise<void> {
    const endpoint = type === 'buying' ? 'buying-parties' : 'selling-parties';
    const partyId = this.parseId(id);
    await firstValueFrom(this.http.put(`${this.baseUrl}/${endpoint}/${partyId}`, { ...party, id: partyId }));
  }

  async previewPartyMerge(
    type: 'buying' | 'selling',
    sourcePartyId: number,
    targetPartyId: number
  ): Promise<PartyMergePreviewResponse> {
    const endpoint = type === 'buying' ? 'buying-parties' : 'selling-parties';
    return await firstValueFrom(
      this.http.post<PartyMergePreviewResponse>(`${this.baseUrl}/${endpoint}/merge/preview`, {
        sourcePartyId,
        targetPartyId
      })
    );
  }

  async mergeParties(
    type: 'buying' | 'selling',
    sourcePartyId: number,
    targetPartyId: number
  ): Promise<PartyMergeExecuteResponse> {
    const endpoint = type === 'buying' ? 'buying-parties' : 'selling-parties';
    return await firstValueFrom(
      this.http.post<PartyMergeExecuteResponse>(`${this.baseUrl}/${endpoint}/merge`, {
        sourcePartyId,
        targetPartyId
      })
    );
  }

  async getPartyLedgerPdfBlob(
    type: 'buying' | 'selling',
    partyId: number | string,
    fromDate: string,
    toDate: string
  ): Promise<Blob> {
    const endpoint = type === 'buying' ? 'buying-parties' : 'selling-parties';
    const id = this.parseId(String(partyId));
    return await firstValueFrom(
      this.http.get(`${this.baseUrl}/${endpoint}/${id}/ledger/pdf`, {
        params: { fromDate, toDate },
        responseType: 'blob'
      })
    );
  }

  async getTripsPage(page = 0, size = 10): Promise<{
    items: TripRecord[];
    page: number;
    size: number;
    totalElements: number;
    totalPages: number;
  }> {
    const user = this.auth.currentUser;
    const role = user?.role.toLowerCase() ?? '';
    const userId = user?.id ?? user?._demoId;
    const params: Record<string, string | number> = { page, size };
    if (role.includes('driver') && userId !== undefined) params['driverId'] = Number(userId);
    if (role.includes('supervisor') && userId !== undefined) params['supervisorId'] = Number(userId);

    const [paged, vehicles, drivers, supervisors] = await Promise.all([
      firstValueFrom(this.http.get<{
        items: ApiTrip[];
        page: number;
        size: number;
        totalElements: number;
        totalPages: number;
      }>(`${this.baseUrl}/trips/paged`, { params })),
      firstValueFrom(this.http.get<ApiEntity[]>(`${this.baseUrl}/vehicles`)),
      firstValueFrom(this.http.get<Employee[]>(`${this.baseUrl}/drivers`)),
      firstValueFrom(this.http.get<Employee[]>(`${this.baseUrl}/supervisors`))
    ]);
    const vehicleById = new Map(vehicles.map((vehicle) => [String(vehicle.id), vehicle]));
    const driverById = new Map(drivers.map((driver) => [String(driver.id), driver]));
    const supervisorById = new Map(supervisors.map((supervisor) => [String(supervisor.id), supervisor]));
    return {
      items: (paged.items ?? [])
        .filter((trip) => !trip['isDeleted'])
        .map((trip) => this.tripRecord(trip, vehicleById, driverById, supervisorById)),
      page: paged.page,
      size: paged.size,
      totalElements: paged.totalElements,
      totalPages: paged.totalPages
    };
  }

  async getTrips(): Promise<TripRecord[]> {
    const [trips, vehicles, drivers] = await Promise.all([
      firstValueFrom(this.http.get<ApiTrip[]>(`${this.baseUrl}/trips`)),
      firstValueFrom(this.http.get<ApiEntity[]>(`${this.baseUrl}/vehicles`)),
      firstValueFrom(this.http.get<Employee[]>(`${this.baseUrl}/drivers`))
    ]);
    const vehicleById = new Map(vehicles.map((vehicle) => [String(vehicle.id), vehicle]));
    const driverById = new Map(drivers.map((driver) => [String(driver.id), driver]));
    const user = this.auth.currentUser;
    const role = user?.role.toLowerCase() ?? '';
    const assignedField = role.includes('driver') ? 'driverId'
      : role.includes('supervisor') ? 'supervisorId' : null;
    const userId = user?.id ?? user?._demoId;
    return trips.filter((trip) => !trip['isDeleted'])
      .map((trip) => this.tripRecord(trip, vehicleById, driverById))
      .filter((trip) => !assignedField || (userId !== undefined && String(trip[assignedField]) === String(userId)))
      .sort((left, right) => String(right['tripDate'] ?? '').localeCompare(String(left['tripDate'] ?? '')));
  }

  async getTripDetails(id: string): Promise<TripDetailsResponse> {
    const tripId = this.parseId(id);
    const [response, orderTypes] = await Promise.all([
      firstValueFrom(this.http.get<ApiTrip>(`${this.baseUrl}/trips/${tripId}/retrieve`)),
      this.getOrderTypes()
    ]);
    return this.mapTripDetails(response, this.getOrderTypeNames(orderTypes));
  }

  async getDeliveryData(
    id: string,
    pendingSupplierPickupIds: string[] = [],
    pendingVendorDeliveryIds: string[] = []
  ): Promise<TripDeliveryData> {
    const tripId = this.parseId(id);
    const [response, orderTypes] = await Promise.all([
      firstValueFrom(this.http.get<ApiTripDeliveryDetailsResponse>(
        `${this.baseUrl}/trips/${tripId}/delivery-details`
      )),
      this.getOrderTypes().catch((error) => {
        console.warn('Unable to load order types for trip delivery data.', error);
        return [];
      })
    ]);

    const orderNames = this.getOrderTypeNames(orderTypes);
    const details = this.mapTripDetails(response.trip, orderNames);
    const linkedPickups = response.supplierPickups ?? [];
    const linkedPickupIds = new Set(linkedPickups
      .map((pickup) => Number(pickup.id))
      .filter((pickupId) => Number.isSafeInteger(pickupId) && pickupId > 0));
    const pendingPickupIds = [...new Set(pendingSupplierPickupIds
      .map((pickupId) => this.parseId(pickupId))
      .filter((pickupId) => !linkedPickupIds.has(pickupId)))];
    const pendingPickups = await Promise.all(pendingPickupIds.map((pickupId) =>
      firstValueFrom(this.http.get<ApiSupplierPickup>(
        `${this.baseUrl}/supplier-pickups/${pickupId}/retrieve?tripId=${tripId}`
      )).catch((error) => {
        console.warn(`Unable to load pending supplier pickup ${pickupId} for trip ${tripId}.`, error);
        return null;
      })
    ));
    const plannedSupplierIds = new Set(details.vendorPickups.map((pickup) => pickup.vendorId));
    const supplierReceipts = [...linkedPickups, ...pendingPickups]
      .filter((pickup): pickup is ApiSupplierPickup => pickup !== null)
      .filter((pickup) => pickup.isDeleted !== true && pickup.isActive !== false)
      .filter((pickup) => plannedSupplierIds.has(String(
        pickup.buyingParty?.id ?? pickup.buyingPartyId ?? ''
      )))
      .map((pickup) => this.actualPickupRecord(pickup, orderNames));

    const linkedVendorDeliveries = (response.deliveries ?? [])
      .filter((delivery) => delivery.isDeleted !== true && delivery.isActive !== false)
      .flatMap((delivery) => delivery.vendorDeliveries ?? []);
    const pendingVendorDeliveries = (await Promise.all(pendingVendorDeliveryIds.map(async (deliveryId): Promise<ApiVendorDelivery | null> => {
      const vendorDeliveryId = this.parseId(deliveryId);
      try {
        const [delivery, actualOrders] = await Promise.all([
          firstValueFrom(this.http.get<ApiVendorDelivery>(
            `${this.baseUrl}/vendor-deliveries/${vendorDeliveryId}`
          )),
          firstValueFrom(this.http.get<ApiActualOrder[]>(
            `${this.baseUrl}/vendor-deliveries/${vendorDeliveryId}/orders`
          )).catch((error) => {
            console.warn(`Unable to load orders for pending vendor delivery ${vendorDeliveryId}.`, error);
            return [];
          })
        ]);
        return { ...delivery, actualOrders } as ApiVendorDelivery;
      } catch (error) {
        console.warn(`Unable to load pending vendor delivery ${vendorDeliveryId} for trip ${tripId}.`, error);
        return null;
      }
    }))).filter((delivery): delivery is ApiVendorDelivery => delivery !== null);

    const destinationsById = new Map(details.vendorDestinations.map((destination) =>
      [String(destination['vendorDestinationId']), destination] as const
    ));
    const deliveriesById = new Map<string, TripRecord>();
    for (const delivery of [...linkedVendorDeliveries, ...pendingVendorDeliveries]) {
      if (delivery.isDeleted === true || delivery.isActive === false) continue;
      const sellingPartyId = String(delivery.sellingParty?.id ?? delivery.sellingPartyId ?? '');
      const destination = destinationsById.get(sellingPartyId);
      // Ignore stale/orphaned vendor delivery links; they do not belong in this trip.
      if (!destination) continue;
      const record = this.actualDeliveryRecord({
        ...delivery,
        sellingParty: delivery.sellingParty ?? {
          id: Number(sellingPartyId),
          name: String(destination['vendorName'] ?? '')
        }
      }, orderNames);
      deliveriesById.set(String(delivery.id ?? ''), record);
    }

    const mortalities = (response.mortalities ?? [])
      .filter((record) => record.isDeleted !== true && record.isActive !== false)
      .map((record) => ({
        _demoId: String(record.id ?? ''),
        quantity: Number(record.combinedMortality ?? 0),
        weight: Number(record.weight ?? 0),
        remarks: String(record.reason ?? ''),
        imagePath: String(record.imagePath ?? ''),
        recordedAt: String(record.createDate ?? '')
      }));
    const expenses = (response.expenses ?? [])
      .map((expense) => Object.fromEntries(Object.entries(expense).map(([key, value]) => [
        key.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase()), value
      ])) as ExpenseRecord)
      .sort((a, b) => String(b['expenseDate'] ?? '').localeCompare(String(a['expenseDate'] ?? '')) ||
        Number(b['id'] ?? 0) - Number(a['id'] ?? 0));

    const deliveries = [...deliveriesById.values()];
    const loadedBroiler = supplierReceipts.reduce((sum, receipt) => sum + Number(receipt['broilerQuantity'] ?? 0), 0);
    const loadedCulls = supplierReceipts.reduce((sum, receipt) => sum + Number(receipt['cullsQuantity'] ?? 0), 0);
    const loadedBirds = supplierReceipts.reduce((sum, receipt) => {
      if (typeof receipt['orderLines'] === 'string') {
        try {
          const parsed = JSON.parse(receipt['orderLines']) as Array<{ orderTypeId?: number; quantity?: number }>;
          if (Array.isArray(parsed) && parsed.length) {
            return sum + parsed.reduce((lSum, l) =>
              orderNames.get(Number(l.orderTypeId)) === 'feed' ? lSum : lSum + Number(l.quantity ?? 0), 0);
          }
        } catch { /* fallback */ }
      }
      return sum + Number(receipt['broilerQuantity'] ?? 0) + Number(receipt['cullsQuantity'] ?? 0);
    }, 0);
    return {
      trip: details.trip,
      supplierPickups: details.vendorPickups,
      supplierReceipts,
      destinations: details.vendorDestinations,
      deliveries,
      mortalities,
      expenses,
      loadedBroiler,
      loadedCulls,
      loadedBirds,
      orderTypes: orderTypes
        .filter((ot) => ot.isDeleted !== true)
        .map((ot) => ({ id: Number(ot.id), name: String(ot.name ?? '').trim() }))
        .filter((ot) => Number.isSafeInteger(ot.id) && ot.id > 0 && ot.name.length > 0)
    };
  }

  private mapTripDetails(response: ApiTrip, orderNames: Map<number, OrderKind>): TripDetailsResponse {
    const vendorPickups = (response.buyingParties ?? []).filter((party) => !party.isDeleted)
      .map((party) => this.mapPickup(party, orderNames));
    const vendorDestinations = (response.sellingParties ?? []).filter((party) => !party.isDeleted)
      .map((party, index) => ({ ...this.mapDestination(party, orderNames), routeSequence: index + 1 }));
    const trip = this.tripRecord(response, new Map(), new Map());
    trip['supervisorId'] = this.optionalEntityId(response.supervisor);
    trip['supervisorName'] = String(response.supervisor?.['name'] ?? '');
    trip['feedUnit'] = 'qty';
    trip['vendorCount'] = vendorPickups.length;
    trip['vendorNames'] = vendorPickups.map((pickup) => pickup.vendorName).join(', ');
    trip['vendorPickups'] = JSON.stringify(vendorPickups);
    trip['vendorDeliveries'] = JSON.stringify(vendorDestinations);
    trip['totalBroiler'] = vendorPickups.reduce((sum, pickup) => sum + pickup.broiler.quantity, 0);
    trip['totalCulls'] = vendorPickups.reduce((sum, pickup) => sum + pickup.culls.quantity, 0);
    trip['totalFeed'] = vendorPickups.reduce((sum, pickup) => sum + pickup.feed.quantity, 0);
    trip['totalBirds'] = vendorPickups.reduce((sum, pickup) => {
      if (pickup.orderLines?.length) {
        return sum + pickup.orderLines.reduce((lSum, l) =>
          orderNames.get(Number(l.orderTypeId)) === 'feed' ? lSum : lSum + Number(l.quantity ?? 0), 0);
      }
      return sum + pickup.broiler.quantity + pickup.culls.quantity;
    }, 0);
    trip['grandTotal'] = vendorPickups.reduce((sum, pickup) => sum + pickup.total, 0);
    return { trip, vendorPickups, supplierReceipts: [], vendorDestinations, deliveryEntries: [] };
  }

  async saveSupplierPickup(
    tripId: string,
    vendorId: string,
    input: { broiler: number; broilerWeight: number; broilerRate: number; culls: number; cullsWeight: number; cullsRate: number; feed: number; feedWeight: number; feedRate: number; note: string; billNumber?: string; orderLines?: Array<{ orderTypeId: number; quantity: number; weight: number; rate: number }> },
    existingId?: string
  ): Promise<string> {
    const supplierId = this.parseId(vendorId);
    const parsedTripId = this.parseId(tripId);
    const orders = input.orderLines?.length
      ? input.orderLines
          .filter((line) => line.quantity > 0 || line.weight > 0)
          .map((line) => ({
            tripId: parsedTripId,
            orderTypeId: line.orderTypeId,
            qty: line.quantity,
            weight: line.weight,
            rate: line.rate,
            total: Math.round(line.weight * line.rate * 100) / 100,
            isActive: true,
            isDeleted: false
          }))
      : await this.actualOrders(parsedTripId, [
          { kind: 'broiler', quantity: input.broiler, weight: input.broilerWeight, rate: input.broilerRate },
          { kind: 'culls', quantity: input.culls, weight: input.cullsWeight, rate: input.cullsRate },
          { kind: 'feed', quantity: input.feed, weight: input.feedWeight, rate: input.feedRate }
        ]);
    const note = input.note.trim();
    let pickupId: number;
    if (existingId) {
      pickupId = this.parseId(existingId);
      await firstValueFrom(this.http.put(`${this.baseUrl}/supplier-pickups/${pickupId}`, {
        id: pickupId, buyingPartyId: supplierId, note, isActive: true, isDeleted: false
      }));
    } else {
      const pickup = await firstValueFrom(this.http.post<{ id: number }>(`${this.baseUrl}/supplier-pickups`, {
        buyingPartyId: supplierId, note, isActive: true, isDeleted: false
      }));
      pickupId = this.parseId(String(pickup.id));
    }
    await firstValueFrom(this.http.put(`${this.baseUrl}/supplier-pickups/${pickupId}/orders`, orders));
    return String(pickupId);
  }

  async linkSupplierPickups(tripId: string, supplierPickupIds: string[]): Promise<void> {
    const trip = this.parseId(tripId);
    const existingLinks = await firstValueFrom(this.http.get<ApiDelivery[]>(`${this.baseUrl}/deliveries`));
    const linkedIds = new Set(existingLinks
      .filter((delivery) => Number(delivery.tripId) === trip && delivery.isDeleted !== true)
      .map((delivery) => Number(delivery.supplierPickupId))
      .filter((pickupId) => Number.isSafeInteger(pickupId) && pickupId > 0));
    for (const pickupId of new Set(supplierPickupIds.map((id) => this.parseId(id)))) {
      if (linkedIds.has(pickupId)) continue;
      await firstValueFrom(this.http.post(`${this.baseUrl}/deliveries`, {
        tripId: trip, supplierPickupId: pickupId, isActive: true, isDeleted: false
      }));
    }
  }

  async linkVendorDeliveries(tripId: string, vendorDeliveryIds: string[]): Promise<void> {
    const trip = this.parseId(tripId);
    const existingLinks = await firstValueFrom(this.http.get<ApiDelivery[]>(`${this.baseUrl}/deliveries`));
    const linkedIds = new Set(existingLinks
      .filter((delivery) => Number(delivery.tripId) === trip && delivery.isDeleted !== true)
      .map((delivery) => Number(delivery.vendorDelieveryId))
      .filter((deliveryId) => Number.isSafeInteger(deliveryId) && deliveryId > 0));
    for (const deliveryId of new Set(vendorDeliveryIds.map((id) => this.parseId(id)))) {
      if (linkedIds.has(deliveryId)) continue;
      await firstValueFrom(this.http.post(`${this.baseUrl}/deliveries`, {
        tripId: trip, vendorDelieveryId: deliveryId, isActive: true, isDeleted: false
      }));
    }
  }

  async saveVendorDelivery(
    tripId: string,
    vendorId: string,
    input: { broiler: number; broilerWeight: number; broilerRate: number; culls: number; cullsWeight: number; cullsRate: number; feed: number; feedWeight: number; feedRate: number; note: string; billNumber?: string; orderLines?: Array<{ orderTypeId: number; quantity: number; weight: number; rate: number }> },
    existingId?: string
  ): Promise<string> {
    const sellingPartyId = this.parseId(vendorId);
    const parsedTripId = this.parseId(tripId);
    const orders = input.orderLines?.length
      ? input.orderLines
          .filter((line) => line.quantity > 0 || line.weight > 0)
          .map((line) => ({
            tripId: parsedTripId,
            orderTypeId: line.orderTypeId,
            qty: line.quantity,
            weight: line.weight,
            rate: line.rate,
            total: Math.round(line.weight * line.rate * 100) / 100,
            isActive: true,
            isDeleted: false
          }))
      : await this.actualOrders(parsedTripId, [
          { kind: 'broiler', quantity: input.broiler, weight: input.broilerWeight, rate: input.broilerRate },
          { kind: 'culls', quantity: input.culls, weight: input.cullsWeight, rate: input.cullsRate },
          { kind: 'feed', quantity: input.feed, weight: input.feedWeight, rate: input.feedRate }
        ]);
    const billNumber = (input.billNumber ?? '').trim();
    const vendorDeliveryId = existingId
      ? this.parseId(existingId)
      : this.parseId(String((await firstValueFrom(this.http.post<{ id: number }>(`${this.baseUrl}/vendor-deliveries`, {
        sellingPartyId, note: input.note.trim(), billNumber, isActive: true, isDeleted: false
      }))).id));
    if (existingId) {
      await firstValueFrom(this.http.put(`${this.baseUrl}/vendor-deliveries/${vendorDeliveryId}`, {
        id: vendorDeliveryId, sellingPartyId, note: input.note.trim(), billNumber, isActive: true, isDeleted: false
      }));
    }
    await firstValueFrom(this.http.put(`${this.baseUrl}/vendor-deliveries/${vendorDeliveryId}/orders`, orders));
    return String(vendorDeliveryId);
  }

  async deleteSupplierPickup(pickupId: string): Promise<void> {
    await firstValueFrom(this.http.delete<void>(`${this.baseUrl}/supplier-pickups/${this.parseId(pickupId)}`));
  }

  async deleteVendorDelivery(deliveryId: string): Promise<void> {
    await firstValueFrom(this.http.delete<void>(`${this.baseUrl}/vendor-deliveries/${this.parseId(deliveryId)}`));
  }

  async removeVendorStop(id: string, sellingPartyId: string): Promise<void> {
    const tripId = this.parseId(id);
    const existing = await firstValueFrom(this.http.get<ApiTrip>(`${this.baseUrl}/trips/${tripId}/retrieve`));
    const currentSelling = (existing.sellingParties ?? []).filter((party) => !party['isDeleted']);
    const remaining = currentSelling.filter((party) => String(party['id'] ?? '') !== sellingPartyId);
    if (remaining.length === currentSelling.length) {
      throw new Error('This vendor destination could not be found on the trip.');
    }
    await firstValueFrom(this.http.put(`${this.baseUrl}/trips/${tripId}/update`, { sellingParties: remaining }));
  }

  async saveMortality(tripId: string, quantity: number, reason: string, existingId?: string, imageFile?: File | null, weight = 0): Promise<void> {
    const mortality = {
      tripId: this.parseId(tripId),
      combinedMortality: quantity,
      weight,
      reason: reason.trim(),
      isActive: true,
      isDeleted: false
    };
    let savedId: number;
    if (existingId) {
      savedId = this.parseId(existingId);
      await firstValueFrom(this.http.put(`${this.baseUrl}/mortalities/${savedId}`, { ...mortality, id: savedId }));
    } else {
      const created = await firstValueFrom(this.http.post<ApiMortality>(`${this.baseUrl}/mortalities`, mortality));
      savedId = this.parseId(String(created?.id ?? ''));
    }
    if (imageFile) {
      const formData = new FormData();
      formData.append('file', imageFile);
      await firstValueFrom(this.http.post(`${this.baseUrl}/mortalities/${savedId}/image`, formData));
    }
  }

  getMortalityImageBlob(mortalityId: string): Promise<Blob> {
    return firstValueFrom(
      this.http.get(`${this.baseUrl}/mortalities/${this.parseId(mortalityId)}/image`, { responseType: 'blob' })
    );
  }

  getTenantFeatures(): Promise<Record<string, boolean>> {
    return firstValueFrom(
      this.http.get<Record<string, boolean>>(`${this.baseUrl}/tenants/current/config`)
    );
  }

  getTripInvoices(tripId: string): Promise<DeliveryInvoiceRecord[]> {
    return firstValueFrom(
      this.http.get<DeliveryInvoiceRecord[]>(`${this.baseUrl}/trips/${this.parseId(tripId)}/invoices`)
    );
  }

  generateDeliveryInvoice(tripId: string, vendorDeliveryId: string): Promise<DeliveryInvoiceRecord> {
    return firstValueFrom(
      this.http.post<DeliveryInvoiceRecord>(
        `${this.baseUrl}/trips/${this.parseId(tripId)}/vendor-deliveries/${this.parseId(vendorDeliveryId)}/invoice`,
        {}
      )
    );
  }

  getInvoicePdfBlob(invoiceId: number): Promise<Blob> {
    return firstValueFrom(
      this.http.get(`${this.baseUrl}/invoices/${invoiceId}/pdf`, { responseType: 'blob' })
    );
  }

  getTripPdfBlob(tripId: string): Promise<Blob> {
    return firstValueFrom(
      this.http.get(`${this.baseUrl}/trips/${encodeURIComponent(tripId)}/pdf`, { responseType: 'blob' })
    );
  }

  regenerateTripPdfBlob(tripId: string): Promise<Blob> {
    return firstValueFrom(
      this.http.post(`${this.baseUrl}/trips/${encodeURIComponent(tripId)}/pdf/regenerate`, {}, { responseType: 'blob' })
    );
  }

  async deleteMortality(tripId: string, record: TripRecord): Promise<void> {
    const id = this.parseId(String(record['_demoId'] ?? ''));
    await firstValueFrom(this.http.put(`${this.baseUrl}/mortalities/${id}`, {
      id,
      tripId: this.parseId(tripId),
      combinedMortality: Number(record['quantity'] ?? 0),
      weight: Number(record['weight'] ?? 0),
      reason: String(record['remarks'] ?? '').trim(),
      isActive: false,
      isDeleted: true
    }));
  }

  async updateTripStatus(id: string, status: string): Promise<void> {
    const tripId = this.parseId(id);
    const trip = await firstValueFrom(this.http.get<ApiTrip>(`${this.baseUrl}/trips/${tripId}`));
    await firstValueFrom(this.http.put(`${this.baseUrl}/trips/${tripId}`, { ...trip, tripId, status }));
  }

  async deleteTrip(id: string): Promise<void> {
    const tripId = this.parseId(id);
    await firstValueFrom(this.http.delete<void>(`${this.baseUrl}/trips/${tripId}`));
  }

  async insertTrip(input: CreateTripInput, options: TripFormOptions): Promise<TripRecord> {
    const response = await firstValueFrom(this.http.post<ApiTrip>(`${this.baseUrl}/trips/insert`, this.toRequest(input, options)));
    return this.tripRecord(response, new Map(), new Map());
  }

  async updateTrip(id: string, input: CreateTripInput, options: TripFormOptions): Promise<TripRecord> {
    const tripId = this.parseId(id);
    const existing = await firstValueFrom(this.http.get<ApiTrip>(`${this.baseUrl}/trips/${tripId}`));
    if (!['Assigned', 'In transit', 'Completed'].includes(String(existing.status ?? ''))) {
      throw new Error('Trip assignments can only be edited while the trip is Assigned, In transit, or Completed.');
    }
    const response = await firstValueFrom(this.http.put<ApiTrip>(
      `${this.baseUrl}/trips/${tripId}/update`,
      { ...this.toRequest(input, options, String(tripId)), tripId, status: input.tripType === 'OPEN' ? 'Completed' : existing.status }
    ));
    return this.tripRecord(response, new Map(), new Map());
  }

  async addVendorStop(
    id: string,
    vendor: TripRecord,
    stop: {
      broilerQuantity: number;
      broilerWeight: number;
      broilerRate: number;
      cullsQuantity: number;
      cullsWeight: number;
      cullsRate: number;
      feedQuantity: number;
      feedWeight: number;
      feedRate: number;
    }
  ): Promise<string> {
    const tripId = this.parseId(id);
    const [current, orderTypes] = await Promise.all([
      firstValueFrom(this.http.get<ApiTrip>(`${this.baseUrl}/trips/${tripId}/retrieve`)),
      this.getOrderTypes()
    ]);
    const ids = this.getOrderTypeIds(orderTypes);
    const vendorId = this.parseId(String(vendor['_demoId'] ?? ''));
    const existing = (current.sellingParties ?? []).filter((party) => !party['isDeleted']);
    if (existing.some((party) => Number(party['id']) === vendorId)) {
      throw new Error('This vendor destination is already on the trip.');
    }
    const newParty = this.partyPayload(vendor, [
      this.createOrder(stop.broilerQuantity, stop.broilerWeight, stop.broilerRate, ids.broiler),
      this.createOrder(stop.cullsQuantity, stop.cullsWeight, stop.cullsRate, ids.culls),
      this.createOrder(stop.feedQuantity, stop.feedWeight, stop.feedRate, ids.feed)
    ]);
    if (!(newParty['order'] as unknown[]).length) {
      throw new Error('Enter at least one planned quantity or weight.');
    }
    await firstValueFrom(this.http.put<ApiTrip>(
      `${this.baseUrl}/trips/${tripId}/update`,
      { sellingParties: [...existing, newParty] }
    ));
    const vendorDeliveryId = await this.saveVendorDelivery(String(tripId), String(vendorId), {
      broiler: stop.broilerQuantity,
      broilerWeight: stop.broilerWeight,
      broilerRate: stop.broilerRate,
      culls: stop.cullsQuantity,
      cullsWeight: stop.cullsWeight,
      cullsRate: stop.cullsRate,
      feed: stop.feedQuantity,
      feedWeight: stop.feedWeight,
      feedRate: stop.feedRate,
      note: ''
    });
    await this.linkVendorDeliveries(id, [vendorDeliveryId]);
    return vendorDeliveryId;
  }

  private toRequest(input: CreateTripInput, options: TripFormOptions, currentTripId?: string): Record<string, unknown> {
    const isOpenTrip = input.tripType === 'OPEN';
    const rawRouteId = String(input.routeId ?? '').trim();
    const parsedRouteId = rawRouteId ? Number(rawRouteId) : NaN;
    const availableRoutes = [...(options.routes ?? []), ...(options.allRoutes ?? [])];
    const matchedRoute = Number.isSafeInteger(parsedRouteId) && parsedRouteId > 0
      ? availableRoutes.find((routeItem) => routeItem.id === parsedRouteId)
      : undefined;
    if (rawRouteId && availableRoutes.length > 0 && !matchedRoute) {
      throw new Error('Select an available route.');
    }
    const trimmedRoute = (matchedRoute?.name ?? String(input.route ?? '')).trim();
    if ((!isOpenTrip && !trimmedRoute) || trimmedRoute.length > 120 || !this.isValidDate(input.tripDate)) {
      throw new Error(isOpenTrip ? 'Enter a valid trip date.' : 'Enter a valid trip date and select a route.');
    }
    const vehicle = input.vehicleId || !isOpenTrip ? this.selected(options.vehicles, input.vehicleId, 'vehicle') : undefined;
    const driver = input.driverId || !isOpenTrip ? this.selected(options.drivers, input.driverId, 'driver') : undefined;
    const labour = input.labourId || !isOpenTrip ? this.selected(options.labourers, String(input.labourId ?? ''), 'labour employee') : undefined;
    const supervisor = input.supervisorId || !isOpenTrip ? this.selected(options.supervisors, String(input.supervisorId ?? ''), 'supervisor') : undefined;
    const activeTrips = (options.trips ?? []).filter((t) => {
      const isCurrent = !!currentTripId && (
        String(t['_demoId'] ?? '') === String(currentTripId) ||
        String(t['tripId'] ?? '') === String(currentTripId) ||
        String(t['tripNumber'] ?? '') === String(currentTripId)
      );
      if (isCurrent) return false;
      const status = String(t['status'] ?? '').toLowerCase();
      return status !== 'completed' && status !== 'deleted';
    });
    if (!isOpenTrip && input.driverId && activeTrips.some((t) => String(t['driverId'] ?? '') === input.driverId)) {
      throw new Error('The selected driver is already assigned to an active trip.');
    }
    if (!isOpenTrip && input.supervisorId && activeTrips.some((t) => String(t['supervisorId'] ?? '') === String(input.supervisorId))) {
      throw new Error('The selected supervisor is already assigned to an active trip.');
    }
    if (!Array.isArray(input.vendorPickups) || !input.vendorPickups.length) {
      throw new Error('Add at least one supplier pickup.');
    }
    const vendorIds = input.vendorPickups.map((pickup) => pickup.vendorId);
    if (new Set(vendorIds).size !== vendorIds.length) throw new Error('Select each supplier only once per trip.');
    const buyingParties = input.vendorPickups.map((pickup) => {
      const party = this.selected(options.suppliers, pickup.vendorId, 'supplier');
      const orders = pickup.orderLines?.length
        ? pickup.orderLines.map((line) =>
            this.createOrder(line.quantity, line.weight, line.rate, line.orderTypeId)
          )
        : [
            this.createOrder(pickup.broiler.quantity, pickup.broiler.weight, pickup.broiler.rate, options.orderTypeIds.broiler),
            this.createOrder(pickup.culls.quantity, pickup.culls.weight, pickup.culls.rate, options.orderTypeIds.culls),
            this.createOrder(pickup.feed.quantity, pickup.feed.weight, pickup.feed.rate, options.orderTypeIds.feed)
          ];
      return this.partyPayload(party, orders);
    });
    const deliveryInputs = input.vendorDeliveries ?? [];
    const deliveryIds = deliveryInputs.map((stop) => stop.vendorDestinationId);
    if (!deliveryInputs.length || new Set(deliveryIds).size !== deliveryIds.length) {
      throw new Error('Add a different selling party for each delivery destination.');
    }
    const sellingParties = deliveryInputs.map((stop) => {
      const party = this.selected(options.deliveryVendors, stop.vendorDestinationId, 'selling party');
      const orders = stop.orderLines?.length
        ? stop.orderLines.map((line) =>
            this.createOrder(line.quantity, line.weight, line.rate, line.orderTypeId)
          )
        : [
            this.createOrder(stop.broilerQuantity, stop.broilerWeight, stop.broilerRate, options.orderTypeIds.broiler),
            this.createOrder(stop.cullsQuantity, stop.cullsWeight, stop.cullsRate, options.orderTypeIds.culls),
            this.createOrder(stop.feedQuantity, stop.feedWeight, stop.feedRate, options.orderTypeIds.feed)
          ];
      return this.partyPayload(party, orders);
    });
    return {
      tripType: isOpenTrip ? 'OPEN' : 'STANDARD',
      vehicle: vehicle ? this.vehiclePayload(vehicle) : null,
      driver: driver ? this.employeePayload(driver) : null,
      labour: labour ? this.employeePayload(labour) : null,
      supervisor: supervisor ? this.supervisorPayload(supervisor) : null,
      buyingParties,
      sellingParties,
      ...(input.payments?.length ? {
        payments: input.payments.map(({ partyId, reference, ...payment }) => ({
          ...payment,
          status: 'COMPLETED',
          ...(payment.paymentType === 'BUYER_RECEIPT' ? { buyingPartyId: this.parseId(partyId) } : { sellingPartyId: this.parseId(partyId) }),
          externalReference: reference
        }))
      } : {}),
      ...(input.expenses?.length ? { expenses: input.expenses } : {}),
      ...(Number.isSafeInteger(parsedRouteId) && parsedRouteId > 0 ? { routeId: parsedRouteId } : {}),
      route: trimmedRoute || null,
      date: input.tripDate,
      status: isOpenTrip ? 'Completed' : 'Assigned'
    };
  }

  private createOrder(quantity: number | null | undefined, weight: number | null | undefined, rate: number | null | undefined, orderTypeId: number): ApiOrder | null {
    const qty = quantity ?? 0;
    const orderWeight = weight ?? 0;
    const orderRate = rate ?? 0;
    if (qty === 0 && orderWeight === 0) return null;
    if (!Number.isSafeInteger(qty) || qty < 0) {
      throw new Error('The backend order API requires whole-number quantities.');
    }
    if ((qty > 0 && orderWeight <= 0) || (qty === 0 && orderWeight > 0)) {
      throw new Error('Enter a positive quantity and weight together for each order.');
    }
    if (![orderWeight, orderRate].every((value) => Number.isFinite(value) && value >= 0 &&
      Math.abs(value * 100 - Math.round(value * 100)) <= 1e-8)) {
      throw new Error('Order weights and rates must be non-negative amounts with no more than two decimal places.');
    }
    const total = Math.round(orderWeight * orderRate * 100) / 100;
    if (!Number.isFinite(total)) throw new Error('The order total exceeds the supported range.');
    return { orderTypeId, qty, weight: orderWeight, rate: orderRate, total, isActive: true, isDeleted: false };
  }

  private partyPayload(party: TripRecord, orders: (ApiOrder | null)[]): Record<string, unknown> {
    return {
      id: this.parseId(String(party['_demoId'] ?? '')),
      name: String(party['name'] ?? ''),
      contact: String(party['contact'] ?? ''),
      location: String(party['location'] ?? ''),
      order: orders.filter((order): order is ApiOrder => order !== null),
      isActive: true,
      isDeleted: false
    };
  }

  private vehiclePayload(vehicle: TripRecord): Record<string, unknown> {
    return {
      id: this.parseId(String(vehicle['_demoId'] ?? '')),
      name: String(vehicle['type'] ?? ''),
      vehNumber: String(vehicle['vehicle'] ?? ''),
      registrationNo: String(vehicle['registrationNo'] ?? ''),
      regValidity: vehicle['registrationDueDate'] || null,
      insuranceNo: String(vehicle['insuranceNo'] ?? ''),
      insuranceValidity: vehicle['insuranceDueDate'] || null,
      isActive: true,
      isDeleted: false
    };
  }

  private employeePayload(employee: TripRecord): Record<string, unknown> {
    return {
      id: this.parseId(String(employee['_demoId'] ?? '')),
      name: String(employee['name'] ?? ''),
      address: String(employee['address'] ?? ''),
      number: String(employee['number'] ?? ''),
      status: String(employee['status'] ?? ''),
      isActive: true,
      isDeleted: false
    };
  }

  private supervisorPayload(supervisor: TripRecord): Record<string, unknown> {
    return {
      id: this.parseId(String(supervisor['_demoId'] ?? '')),
      name: String(supervisor['name'] ?? ''),
      address: String(supervisor['address'] ?? ''),
      number: String(supervisor['number'] ?? ''),
      status: String(supervisor['status'] ?? ''),
      isActive: true,
      isDeleted: false
    };
  }

  private mapOrderLines(orders: ApiOrder[]): Array<{ orderTypeId: number; quantity: number; weight: number; rate: number; total: number }> {
    return (orders ?? [])
      .filter((order) => order['isDeleted'] !== true)
      .map((order) => ({
        orderTypeId: Number(order.orderTypeId),
        quantity: Number(order.qty ?? 0),
        weight: Number(order.weight ?? 0),
        rate: Number(order.rate ?? 0),
        total: Number(order.total ?? 0)
      }))
      .filter((line) => Number.isSafeInteger(line.orderTypeId) && line.orderTypeId > 0 && (line.quantity > 0 || line.weight > 0));
  }

  private mapPickup(party: ApiParty, orderNames: Map<number, OrderKind>): TripVendorPickup {
    const lines = this.mapOrders(party.order ?? [], orderNames);
    const orderLines = this.mapOrderLines(party.order ?? []);
    const total = orderLines.length
      ? orderLines.reduce((sum, l) => sum + l.total, 0)
      : lines.broiler.total + lines.culls.total + lines.feed.total;
    return {
      vendorId: String(party.id),
      vendorName: String(party.name ?? ''),
      broiler: lines.broiler,
      culls: lines.culls,
      feed: lines.feed,
      total,
      ...(orderLines.length ? { orderLines } : {})
    };
  }

  private mapDestination(party: ApiParty, orderNames: Map<number, OrderKind>): TripRecord {
    const lines = this.mapOrders(party.order ?? [], orderNames);
    const orderLines = this.mapOrderLines(party.order ?? []);
    return {
      _demoId: String(party.id),
      vendorDestinationId: String(party.id),
      vendorName: String(party.name ?? ''),
      address: String(party.location ?? ''),
      contact: String(party.contact ?? ''),
      phone: '',
      orderedBroiler: lines.broiler.quantity,
      orderedBroilerWeight: lines.broiler.weight ?? 0,
      broilerRate: lines.broiler.rate,
      broilerTotal: lines.broiler.total,
      orderedCulls: lines.culls.quantity,
      orderedCullsWeight: lines.culls.weight ?? 0,
      cullsRate: lines.culls.rate,
      cullsTotal: lines.culls.total,
      orderedFeed: lines.feed.quantity,
      orderedFeedWeight: lines.feed.weight ?? 0,
      feedRate: lines.feed.rate,
      feedTotal: lines.feed.total,
      deliveryTotal: lines.broiler.total + lines.culls.total + lines.feed.total,
      ...(orderLines.length ? { orderLines: JSON.stringify(orderLines) } : {})
    };
  }

  private mapOrders(orders: ApiOrder[], orderNames: Map<number, OrderKind>): Record<OrderKind, { quantity: number; weight: number; rate: number; total: number }> {
    const result: Record<OrderKind, { quantity: number; weight: number; rate: number; total: number }> = {
      broiler: { quantity: 0, weight: 0, rate: 0, total: 0 },
      culls: { quantity: 0, weight: 0, rate: 0, total: 0 },
      feed: { quantity: 0, weight: 0, rate: 0, total: 0 }
    };
    for (const order of orders) {
      const kind = orderNames.get(order.orderTypeId);
      if (!kind || order['isDeleted'] === true) continue;
      result[kind] = {
        quantity: Number(order.qty ?? 0),
        weight: Number(order.weight ?? 0),
        rate: Number(order.rate ?? 0),
        total: Number(order.total ?? 0)
      };
    }
    return result;
  }

  private actualPickupRecord(pickup: ApiSupplierPickup, orderNames: Map<number, OrderKind>): TripRecord {
    const orders = this.mapOrders(pickup.actualOrders ?? [], orderNames);
    const orderLines = this.mapOrderLines(pickup.actualOrders ?? []);
    const base = this.actualOrderRecord(String(pickup.id ?? ''), String(pickup.buyingParty?.id ?? pickup.buyingPartyId ?? ''), String(pickup.buyingParty?.name ?? ''), orders, String(pickup.note ?? ''));
    if (orderLines.length) {
      const linesTotal = orderLines.reduce((sum, l) => sum + l.total, 0);
      base['total'] = linesTotal;
      base['deliveryTotal'] = linesTotal;
      base['orderLines'] = JSON.stringify(orderLines);
    }
    return base;
  }

  private actualDeliveryRecord(delivery: ApiVendorDelivery, orderNames: Map<number, OrderKind>): TripRecord {
    const orders = this.mapOrders(delivery.actualOrders ?? [], orderNames);
    const orderLines = this.mapOrderLines(delivery.actualOrders ?? []);
    const base: TripRecord = {
      ...this.actualOrderRecord(String(delivery.id ?? ''), String(delivery.sellingParty?.id ?? ''), String(delivery.sellingParty?.name ?? ''), orders, String(delivery.note ?? '')),
      billNumber: String(delivery.billNumber ?? ''),
      deliveredAt: String(delivery.createDate ?? '')
    };
    if (orderLines.length) {
      const linesTotal = orderLines.reduce((sum, l) => sum + l.total, 0);
      base['total'] = linesTotal;
      base['deliveryTotal'] = linesTotal;
      base['orderLines'] = JSON.stringify(orderLines);
    }
    return base;
  }

  private actualOrderRecord(id: string, partyId: string, partyName: string, orders: Record<OrderKind, { quantity: number; weight: number; rate: number; total: number }>, note: string): TripRecord {
    return {
      _demoId: id,
      vendorId: partyId,
      vendorDestinationId: partyId,
      vendorName: partyName,
      broiler: orders.broiler.quantity,
      broilerQuantity: orders.broiler.quantity,
      broilerWeight: orders.broiler.weight,
      broilerRate: orders.broiler.rate,
      broilerTotal: orders.broiler.total,
      culls: orders.culls.quantity,
      cullsQuantity: orders.culls.quantity,
      cullsWeight: orders.culls.weight,
      cullsRate: orders.culls.rate,
      cullsTotal: orders.culls.total,
      feed: orders.feed.quantity,
      feedQuantity: orders.feed.quantity,
      feedWeight: orders.feed.weight,
      feedRate: orders.feed.rate,
      feedTotal: orders.feed.total,
      total: orders.broiler.total + orders.culls.total + orders.feed.total,
      deliveryTotal: orders.broiler.total + orders.culls.total + orders.feed.total,
      remarks: note,
      reason: note
    };
  }

  private async actualOrders(tripId: number, lines: Array<{ kind: OrderKind; quantity: number; weight: number; rate: number }>): Promise<ApiActualOrder[]> {
    const orderTypes = await this.getOrderTypes();
    const ids = this.getOrderTypeIds(orderTypes);
    for (const line of lines) {
      if (!Number.isSafeInteger(line.quantity) || line.quantity < 0 || !Number.isFinite(line.weight) || line.weight < 0 ||
        !Number.isFinite(line.rate) || line.rate < 0) {
        throw new Error('Delivery quantities, weights, and rates must be non-negative valid numbers.');
      }
    }
    return lines.filter((line) => line.quantity > 0 || line.weight > 0).map((line) => {
      return {
        tripId,
        orderTypeId: ids[line.kind],
        qty: line.quantity,
        weight: line.weight,
        rate: line.rate,
        total: this.roundMoney(line.weight * line.rate),
        isActive: true,
        isDeleted: false
      };
    });
  }

  private roundMoney(value: number): number {
    return Math.round((value + Number.EPSILON) * 100) / 100;
  }

  private getOrderTypeIds(orderTypes: ApiEntity[]): Record<OrderKind, number> {
    const ids = {} as Record<OrderKind, number>;
    for (const [id, kind] of this.getOrderTypeNames(orderTypes.filter(this.isActive))) {
      ids[kind] = id;
    }
    return ids;
  }

  private getOrderTypeNames(orderTypes: ApiEntity[]): Map<number, OrderKind> {
    const names = new Map<number, OrderKind>();
    for (const orderType of orderTypes) {
      if (orderType.isDeleted || !Number.isSafeInteger(orderType.id) || orderType.id < 1) continue;
      const name = String(orderType.name ?? '').trim().toLowerCase();
      const kind = isBroilerOrderTypeName(name) ? 'broiler' : name.includes('cull') ? 'culls' : name.includes('feed') ? 'feed' : undefined;
      if (kind) names.set(orderType.id, kind);
    }
    return names;
  }

  private vehicleRecord(vehicle: ApiEntity): TripRecord {
    return {
      _demoId: String(vehicle.id),
      vehicle: String(vehicle['vehNumber'] ?? ''),
      type: String(vehicle.name ?? ''),
      registrationNo: String(vehicle['registrationNo'] ?? ''),
      registrationDueDate: String(vehicle['regValidity'] ?? ''),
      insuranceNo: String(vehicle['insuranceNo'] ?? ''),
      insuranceDueDate: String(vehicle['insuranceValidity'] ?? ''),
      status: vehicle.isActive ? 'Active' : 'Inactive'
    };
  }

  private employeeRecord(employee: Employee): TripRecord {
    return {
      _demoId: String(employee.id),
      name: String(employee.name ?? ''),
      address: String(employee.address ?? ''),
      number: String(employee.number ?? ''),
      status: String(employee.status ?? (employee.isActive ? 'Active' : 'Inactive'))
    };
  }

  private partyRecord(party: ApiParty): TripRecord {
    return {
      _demoId: String(party.id),
      id: party.id,
      name: String(party.name ?? ''),
      contact: String(party.contact ?? ''),
      location: String(party.location ?? ''),
      address: String(party.location ?? ''),
      phone: '',
      status: party.isDeleted ? 'Deleted' : party.isActive ? 'Active' : 'Inactive'
    };
  }

  private partyDirectoryRecord(party: ApiParty): PartyDirectoryRecord {
    return {
      _demoId: String(party.id),
      id: party.id,
      name: String(party.name ?? ''),
      contact: String(party.contact ?? ''),
      location: String(party.location ?? ''),
      outstanding: party.outstanding ?? null,
      isActive: party.isActive === true,
      isDeleted: party.isDeleted === true,
      status: party.isDeleted ? 'Deleted' : party.isActive ? 'Active' : 'Inactive'
    };
  }

  private supervisorRecord(supervisor: Employee): TripRecord {
    return {
      _demoId: String(supervisor.id),
      name: String(supervisor.name ?? ''),
      address: String(supervisor.address ?? ''),
      number: String(supervisor.number ?? ''),
      status: String(supervisor.status ?? (supervisor.isActive ? 'Active' : 'Inactive'))
    };
  }

  private tripRecord(
    trip: ApiTrip,
    vehicles: Map<string, ApiEntity>,
    drivers: Map<string, ApiEntity>,
    supervisors: Map<string, Employee> = new Map()
  ): TripRecord {
    const id = trip.tripId ?? trip.id;
    if (!Number.isSafeInteger(id) || !id || typeof trip.date !== 'string') {
      throw new Error('The trips API returned an invalid trip record.');
    }
    const vehicleId = trip.vehicle?.['id'] ?? trip['vehicleId'];
    const driverId = trip.driver?.['id'] ?? trip['driverId'];
    const labourId = trip.labour?.id ?? trip['labourId'];
    const vehicle = trip.vehicle ?? vehicles.get(String(vehicleId));
    const driver = trip.driver ?? drivers.get(String(driverId));
    const supervisorId = trip.supervisor?.id ?? trip['supervisorId'];
    const supervisor = trip.supervisor ?? supervisors.get(String(supervisorId));
    return {
      _demoId: String(id),
      tripNumber: String(trip.tripNumber ?? '').trim() || `TR-${String(id).padStart(4, '0')}`,
      tripType: String(trip.tripType ?? trip['tripType'] ?? '').toUpperCase() === 'OPEN' ? 'OPEN' : 'STANDARD',
      tripDate: trip.date,
      vehicleId: String(vehicleId ?? ''),
      vehicleName: String(vehicle?.['vehNumber'] ?? ''),
      vehicleType: String(vehicle?.['name'] ?? ''),
      driverId: String(driverId ?? ''),
      driverName: String(driver?.['name'] ?? ''),
      labourId: String(labourId ?? ''),
      labourName: String(trip.labour?.name ?? trip['labourName'] ?? ''),
      supervisorId: String(supervisorId ?? ''),
      supervisorName: String(supervisor?.name ?? ''),
      routeId: trip['routeId'] != null ? String(trip['routeId']) : '',
      route: String(trip.route ?? ''),
      status: String(trip.status ?? 'Assigned'),
      createdBy: String(trip['createdBy'] ?? ''),
      createdAt: String(trip['createDate'] ?? ''),
      updatedAt: String(trip['updatedDate'] ?? '')
    };
  }

  private selected(records: TripRecord[], id: string, label: string): TripRecord {
    const record = records.find((item) => String(item['_demoId'] ?? '') === id);
    if (!record) throw new Error(`Select an available ${label}.`);
    return record;
  }

  private optionalEntityId(entity: Pick<Employee, 'id'> | undefined): string {
    return entity?.id ? String(entity.id) : '';
  }

  private isActive(record: ApiEntity): boolean {
    return record.isActive === true && record.isDeleted !== true;
  }

  private parseId(id: string): number {
    const parsed = Number(id);
    if (!Number.isSafeInteger(parsed) || parsed < 1) throw new Error('The trip or related record ID is invalid.');
    return parsed;
  }

  async getTripRates(tripId: string): Promise<TripRatesData> {
    const id = this.parseId(tripId);
    return await firstValueFrom(this.http.get<TripRatesData>(`${this.baseUrl}/trips/${id}/rates`));
  }

  async updateTripRates(tripId: string, items: TripRateUpdateItem[]): Promise<TripRatesData> {
    const id = this.parseId(tripId);
    return await firstValueFrom(
      this.http.put<TripRatesData>(`${this.baseUrl}/trips/${id}/rates`, { items })
    );
  }

  private isValidDate(value: string): boolean {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!match) return false;
    const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
    return date.getUTCFullYear() === Number(match[1]) &&
      date.getUTCMonth() === Number(match[2]) - 1 &&
      date.getUTCDate() === Number(match[3]);
  }
}
