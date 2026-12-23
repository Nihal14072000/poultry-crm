import { Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  CreateTripInput,
  isBroilerOrderTypeName,
  TripLineInput,
  TripRecord,
  TripSummary,
  TripVendorPickup,
  TRIP_WEIGHT_RECONCILIATION_TOLERANCE_KG,
  VendorDeliveryInput,
  VendorPickupInput
} from '../models/trip.model';
import { DirectoryService } from './directory.service';
import { RolePermissionService } from './role-permission.service';
import { TripApiService } from './trip-api.service';
import type { TripDeliveryData } from './trip-api.service';
import { SessionAuthService } from './session-auth.service';

function isValidDateOnly(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function newestTripFirst(left: TripRecord, right: TripRecord): number {
  return String(right['tripDate'] ?? '').localeCompare(String(left['tripDate'] ?? '')) ||
    String(right['createdAt'] ?? '').localeCompare(String(left['createdAt'] ?? ''));
}

@Injectable({ providedIn: 'root' })
export class TripService {
  constructor(
    private readonly directories: DirectoryService,
    private readonly rolePermissions: RolePermissionService,
    private readonly tripApi: TripApiService,
    private readonly auth: SessionAuthService
  ) {}

  async getTrips(): Promise<TripRecord[]> {
    const response = await firstValueFrom(this.directories.getDirectory('trips'));
    return response.records.filter((record) => this.rolePermissions.canAccessRecord('trips', record)).sort(newestTripFirst);
  }

  async getTripDetails(id: string): Promise<{ trip: TripRecord; vendorPickups: TripVendorPickup[]; supplierReceipts: TripRecord[]; vendorDestinations: TripRecord[]; deliveryEntries: TripRecord[] }> {
    const trips = await this.getTrips();
    const trip = trips.find((record) => String(record['_demoId'] ?? '') === id && record['status'] !== 'Deleted');
    if (!trip) throw new Error('This trip could not be found or you do not have access to it.');
    const vendorPickups = this.readVendorPickups(trip);
    const vendorDestinations = this.readVendorDestinations(trip);
    const destinationIds = new Set(vendorDestinations.map((destination) => String(destination['vendorDestinationId'])));
    const [deliveryResponse, pickupResponse] = await Promise.all([
      firstValueFrom(this.directories.getDirectory('trip-deliveries')),
      firstValueFrom(this.directories.getDirectory('trip-pickups'))
    ]);
    const deliveryEntries = deliveryResponse.records.filter((record) => String(record['tripId'] ?? '') === id && destinationIds.has(String(record['vendorDestinationId'] ?? '')));
    const supplierIds = new Set(vendorPickups.map((pickup) => pickup.vendorId));
    const supplierReceipts = pickupResponse.records.filter((record) => String(record['tripId'] ?? '') === id && supplierIds.has(String(record['vendorId'] ?? '')));
    return { trip, vendorPickups, supplierReceipts, vendorDestinations, deliveryEntries };
  }

  async softDeleteTrip(id: string): Promise<void> {
    if (!this.rolePermissions.can('trips', 'delete')) throw new Error('You do not have permission to delete trips.');
    await this.tripApi.deleteTrip(id);
  }

  async createTrip(input: CreateTripInput, createdBy: string): Promise<TripRecord> {
    return this.saveTrip(input, createdBy);
  }

  async updateTrip(id: string, input: CreateTripInput, updatedBy: string): Promise<TripRecord> {
    return this.saveTrip(input, updatedBy, id);
  }

  private async saveTrip(input: CreateTripInput, updatedBy: string, tripId?: string): Promise<TripRecord> {
    const action = tripId ? 'update' : 'create';
    if (!this.rolePermissions.can('trips', action)) {
      throw new Error(`You do not have permission to ${action} trips.`);
    }
    const [vehicles, employees, suppliers, products, trips, vendorDestinations, users] = await Promise.all([
      this.directories.getDirectory('vehicles'),
      this.directories.getDirectory('employees'),
      this.directories.getDirectory('suppliers'),
      this.directories.getDirectory('products'),
      this.directories.getDirectory('trips'),
      this.directories.getDirectory('vendor-destinations'),
      this.directories.getDirectory('users-roles')
    ].map((request) => firstValueFrom(request)));
    const existingTrip = tripId
      ? trips.records.find((record) => String(record['_demoId'] ?? '') === tripId)
      : undefined;
    if (tripId && (!existingTrip || !this.rolePermissions.canAccessRecord('trips', existingTrip))) {
      throw new Error('This trip could not be found or you do not have access to it.');
    }
    if (existingTrip && !['Assigned', 'In transit', 'Completed'].includes(String(existingTrip['status'] ?? ''))) {
      throw new Error('Trip assignments can only be edited while the trip is Assigned, In transit, or Completed.');
    }
    const isOpenTrip = input.tripType === 'OPEN';
    const vehicle = input.vehicleId
      ? vehicles.records.find((record) => String(record['_demoId'] ?? '') === input.vehicleId)
      : undefined;
    if ((input.vehicleId || !isOpenTrip) && (!vehicle || !this.rolePermissions.canAccessRecord('vehicles', vehicle) ||
      String(vehicle['status'] ?? '').toLowerCase() !== 'active')) {
      throw new Error('Choose an active vehicle you are allowed to use.');
    }

    const driver = input.driverId
      ? employees.records.find((record) => String(record['_demoId'] ?? '') === input.driverId)
      : undefined;
    if ((input.driverId || !isOpenTrip) && (!driver || !this.rolePermissions.canAccessRecord('employees', driver) ||
      String(driver['status'] ?? '').toLowerCase() !== 'active' || !this.isDriver(driver))) {
      throw new Error('Choose an active driver employee you are allowed to use.');
    }

    const activeTrips = trips.records.filter((t) => {
      const isCurrent = tripId && String(t['_demoId'] ?? '') === tripId;
      if (isCurrent) return false;
      const status = String(t['status'] ?? '').toLowerCase();
      return status !== 'completed' && status !== 'deleted';
    });
    if (!isOpenTrip && input.driverId && activeTrips.some((t) => String(t['driverId'] ?? '') === input.driverId)) {
      throw new Error('The selected driver is already assigned to an active trip.');
    }
    if (!isOpenTrip && input.supervisorId && activeTrips.some((t) => String(t['supervisorId'] ?? '') === input.supervisorId)) {
      throw new Error('The selected supervisor is already assigned to an active trip.');
    }

    const feedUnits = [...new Set(products.records.filter((record) =>
      String(record['category'] ?? '').toLowerCase() === 'feed' &&
      String(record['status'] ?? '').toLowerCase() === 'active' &&
      String(record['unit'] ?? '').trim()
    ).map((record) => String(record['unit']).trim()))];
    if (feedUnits.length !== 1) {
      throw new Error('Configure active feed products with one consistent unit before creating a trip.');
    }
    const feedUnit = feedUnits[0];
    this.validateTripInput(input, isOpenTrip);

    if (!Array.isArray(input.vendorPickups) || !input.vendorPickups.length) {
      throw new Error('Add at least one supplier pickup.');
    }
    if (!input.vendorPickups.every((pickup) =>
      pickup !== null && typeof pickup === 'object' && typeof pickup.vendorId === 'string'
    )) {
      throw new Error('Each supplier pickup must have a valid supplier and item details.');
    }
    const vendorIds = input.vendorPickups.map((pickup) => String(pickup.vendorId ?? '').trim());
    if (vendorIds.some((id) => !id)) throw new Error('Select a supplier for each pickup.');
    if (new Set(vendorIds).size !== vendorIds.length) {
      throw new Error('Select each vendor only once per trip.');
    }
    const vendorPickups = input.vendorPickups.map((pickup, index) => {
      const vendor = suppliers.records.find((record) => String(record['_demoId'] ?? '') === vendorIds[index]);
      if (!vendor || !this.rolePermissions.canAccessRecord('suppliers', vendor) ||
        String(vendor['status'] ?? '').toLowerCase() !== 'active') {
      throw new Error('Choose active suppliers you are allowed to use.');
      }
      return this.validatePickup({ ...pickup, vendorId: vendorIds[index] }, feedUnit, String(vendor['name'] ?? ''));
    });

    const totalBroiler = this.sum(vendorPickups.map((pickup) => pickup.broiler.quantity));
    const totalCulls = this.sum(vendorPickups.map((pickup) => pickup.culls.quantity));
    const totalFeed = this.sum(vendorPickups.map((pickup) => pickup.feed.quantity));
    const totalBirds = totalBroiler + totalCulls;
    const grandTotal = this.sum(vendorPickups.map((pickup) => pickup.total));
    if (!Number.isSafeInteger(totalBirds) || !Number.isFinite(grandTotal)) {
      throw new Error('Pickup quantities and totals exceed the supported range.');
    }
    if (![totalBroiler, totalCulls, totalFeed].every(Number.isFinite)) {
      throw new Error('Pickup quantities and totals exceed the supported range.');
    }
    if (vehicle) {
      this.validateCapacity(vehicle, totalBirds);
    }

    const vendorDeliveries = this.validateVendorDeliveries(input.vendorDeliveries ?? [], vendorDestinations.records, feedUnit);
    const supervisorEmail = String(input.supervisorEmail ?? existingTrip?.['supervisorEmail'] ?? '').trim().toLowerCase();
    if (supervisorEmail) {
      const supervisor = users.records.find((record) => String(record['email'] ?? '').trim().toLowerCase() === supervisorEmail);
      if (!supervisor || String(supervisor['status'] ?? '').toLowerCase() !== 'active' ||
        !['farm supervisor', 'supervisor'].includes(String(supervisor['role'] ?? '').toLowerCase())) {
        throw new Error('Choose an active Supervisor user.');
      }
      if (activeTrips.some((t) => String(t['supervisorEmail'] ?? '').trim().toLowerCase() === supervisorEmail)) {
        throw new Error('The selected supervisor is already assigned to an active trip.');
      }
    }

    const now = new Date().toISOString();
    const firstPickup = vendorPickups[0];
    const tripRecord: Record<string, string | number> = {
      tripNumber: String(existingTrip?.['tripNumber'] ?? this.nextTripNumber(trips.records)),
      tripType: isOpenTrip ? 'OPEN' : 'STANDARD',
      tripDate: input.tripDate,
      vehicleId: input.vehicleId || '',
      vehicleName: String(vehicle?.['vehicle'] ?? ''),
      vehicleType: String(vehicle?.['type'] ?? ''),
      vehicleCapacityKg: Number(vehicle?.['capacityKg'] ?? 0),
      driverId: input.driverId || '',
      driverName: String(driver?.['name'] ?? ''),
      route: String(input.route ?? '').trim(),
      supervisorEmail,
      supervisorName: String(users.records.find((record) => String(record['email'] ?? '').trim().toLowerCase() === supervisorEmail)?.['name'] ?? ''),
      vendorDeliveries: JSON.stringify(vendorDeliveries),
      deliveryVendorNames: vendorDeliveries.map((stop) => String(stop['vendorName'] ?? '')).join(', '),
      deliveryGrandTotal: vendorDeliveries.reduce((sum, stop) => sum + Number(stop['deliveryTotal'] ?? 0), 0),
      vendorId: firstPickup.vendorId,
      vendorName: firstPickup.vendorName,
      vendorIds: JSON.stringify(vendorPickups.map((pickup) => pickup.vendorId)),
      vendorNames: vendorPickups.map((pickup) => pickup.vendorName).join(', '),
      vendorCount: vendorPickups.length,
      vendorPickups: JSON.stringify(vendorPickups),
      location: String(vehicle?.['location'] ?? ''),
      broilerQuantity: totalBroiler,
      broilerRate: firstPickup.broiler.rate,
      broilerTotal: this.sum(vendorPickups.map((pickup) => pickup.broiler.total)),
      cullsQuantity: totalCulls,
      cullsRate: firstPickup.culls.rate,
      cullsTotal: this.sum(vendorPickups.map((pickup) => pickup.culls.total)),
      feedQuantity: totalFeed,
      feedUnit,
      feedRate: firstPickup.feed.rate,
      feedTotal: this.sum(vendorPickups.map((pickup) => pickup.feed.total)),
      totalBroiler,
      totalCulls,
      totalFeed,
      totalBirds,
      grandTotal,
      status: isOpenTrip ? 'Completed' : String(existingTrip?.['status'] ?? 'Assigned'),
      createdBy: String(existingTrip?.['createdBy'] ?? updatedBy),
      createdAt: String(existingTrip?.['createdAt'] ?? now),
      updatedBy,
      updatedAt: now
    };
    return tripId
      ? firstValueFrom(this.directories.updateRecord('trips', tripId, { ...existingTrip, ...tripRecord }))
      : firstValueFrom(this.directories.createRecord('trips', tripRecord));
  }

  async getDeliveryTripsPage(page = 0, size = 5): Promise<{
    items: TripRecord[];
    page: number;
    size: number;
    totalElements: number;
    totalPages: number;
  }> {
    this.assertDeliveryRole();
    const res = await this.tripApi.getTripsPage(page, size);
    return {
      ...res,
      items: res.items.filter((trip) => trip['status'] !== 'Deleted')
    };
  }

  async getDeliveryTrips(): Promise<TripRecord[]> {
    this.assertDeliveryRole();
    return (await this.tripApi.getTrips()).filter((trip) => trip['status'] !== 'Deleted');
  }

  private assertDeliveryRole(): void {
    if (!this.rolePermissions.canAccessRoute('deliveries')) {
      throw new Error('You do not have permission to view trip deliveries.');
    }
  }

  private assertDeliveryWriteRole(): void {
    if (!this.rolePermissions.can('deliveries', 'update') && !this.rolePermissions.can('deliveries', 'transition')) {
      throw new Error('You do not have permission to enter trip deliveries.');
    }
  }

  async getDeliveryData(tripId: string, pendingSupplierPickupIds: string[] = [], pendingVendorDeliveryIds: string[] = []): Promise<TripDeliveryData> {
    this.assertDeliveryRole();
    const data = await this.tripApi.getDeliveryData(tripId, pendingSupplierPickupIds, pendingVendorDeliveryIds);
    if (data.trip['status'] === 'Deleted') {
      throw new Error('This trip could not be found or you do not have access to it.');
    }
    return data;
  }

  private parseOrderLines(raw: unknown): Array<{ orderTypeId: number; quantity: number; weight: number; rate: number }> {
    let parsed: unknown = raw;
    if (typeof raw === 'string') {
      try { parsed = JSON.parse(raw); } catch { return []; }
    }
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => {
        const record = item as Record<string, unknown>;
        return {
          orderTypeId: Number(record['orderTypeId']),
          quantity: Number(record['quantity'] ?? 0),
          weight: Number(record['weight'] ?? 0),
          rate: Number(record['rate'] ?? 0)
        };
      })
      .filter((line) => Number.isSafeInteger(line.orderTypeId) && line.orderTypeId > 0);
  }

  private broilerOrderTypeIds(data: TripDeliveryData): Set<number> {
    return new Set(
      (data.orderTypes ?? [])
        .filter((ot) => isBroilerOrderTypeName(ot.name))
        .map((ot) => Number(ot.id))
    );
  }

  private sumBroilerRecordWeight(records: TripRecord[], broilerTypeIds: Set<number>): number {
    return records.reduce((sum, record) => {
      const orderLines = this.parseOrderLines(record['orderLines']);
      if (orderLines.length && broilerTypeIds.size > 0) {
        return sum + orderLines.reduce(
          (lSum, l) => broilerTypeIds.has(l.orderTypeId) && Number.isFinite(l.weight) && l.weight > 0 ? lSum + l.weight : lSum,
          0
        );
      }
      const value = Number(record['broilerWeight'] ?? 0);
      return sum + (Number.isFinite(value) && value > 0 ? value : 0);
    }, 0);
  }

  private actualSupplierPickupWeight(data: TripDeliveryData): number {
    return this.sumBroilerRecordWeight(data.supplierReceipts, this.broilerOrderTypeIds(data));
  }

  private actualVendorDeliveryWeight(data: TripDeliveryData): number {
    return this.sumBroilerRecordWeight(data.deliveries, this.broilerOrderTypeIds(data));
  }

  private isCullsMortality(record: TripRecord): boolean {
    const note = String(record['remarks'] ?? record['reason'] ?? '').trim().toLowerCase();
    return /\bculls?\b|\d+culls?/i.test(note);
  }

  private actualMortalityWeight(data: TripDeliveryData): number {
    return data.mortalities.reduce((sum, record) => {
      if (this.isCullsMortality(record)) return sum;
      const value = Number(record['weight'] ?? 0);
      return sum + (Number.isFinite(value) && value > 0 ? value : 0);
    }, 0);
  }

  private weightReconciliationDifference(data: TripDeliveryData): number {
    if (!data.supplierReceipts.length) return 0;
    return Math.round(Math.abs(
      this.actualSupplierPickupWeight(data) - this.actualVendorDeliveryWeight(data) - this.actualMortalityWeight(data)
    ) * 100) / 100;
  }

  private hasWeightReconciliationMismatch(data: TripDeliveryData): boolean {
    return this.weightReconciliationDifference(data) > TRIP_WEIGHT_RECONCILIATION_TOLERANCE_KG;
  }

  private hasPlannedDeliveryExcess(data: TripDeliveryData): boolean {
    return data.destinations.some((destination) => {
      const destinationId = String(destination['vendorDestinationId'] ?? '');
      const deliveries = data.deliveries.filter((delivery) =>
        String(delivery['vendorDestinationId'] ?? '') === destinationId
      );
      const plannedLines = this.parseOrderLines(destination['orderLines']);
      if (plannedLines.length) {
        const deliveredByType = new Map<number, { quantity: number; weight: number }>();
        for (const delivery of deliveries) {
          for (const l of this.parseOrderLines(delivery['orderLines'])) {
            const curr = deliveredByType.get(l.orderTypeId) ?? { quantity: 0, weight: 0 };
            curr.quantity += l.quantity;
            curr.weight += l.weight;
            deliveredByType.set(l.orderTypeId, curr);
          }
        }
        if (plannedLines.some((p) => {
          const d = deliveredByType.get(p.orderTypeId);
          return !!d && (d.quantity > p.quantity || d.weight > p.weight);
        })) {
          return true;
        }
      }
      const hasPlannedBirdQuantity = destination['orderedBroiler'] != null || destination['orderedCulls'] != null;
      const plannedBirdQuantity = Number(destination['orderedBroiler'] ?? 0) + Number(destination['orderedCulls'] ?? 0);
      const deliveredBirdQuantity = deliveries.reduce((sum, delivery) =>
        sum + Number(delivery['broiler'] ?? 0) + Number(delivery['culls'] ?? 0), 0
      );
      const hasPlannedFeedQuantity = destination['orderedFeed'] != null;
      const plannedFeedQuantity = Number(destination['orderedFeed'] ?? 0);
      const deliveredFeedQuantity = deliveries.reduce((sum, delivery) =>
        sum + Number(delivery['feed'] ?? 0), 0
      );
      const hasPlannedWeight = destination['orderedBroilerWeight'] != null ||
        destination['orderedCullsWeight'] != null || destination['orderedFeedWeight'] != null;
      const plannedWeight = Number(destination['orderedBroilerWeight'] ?? 0) +
        Number(destination['orderedCullsWeight'] ?? 0) + Number(destination['orderedFeedWeight'] ?? 0);
      const deliveredWeight = deliveries.reduce((sum, delivery) =>
        sum + Number(delivery['broilerWeight'] ?? 0) +
          Number(delivery['cullsWeight'] ?? 0) + Number(delivery['feedWeight'] ?? 0), 0
      );
      return (hasPlannedBirdQuantity && deliveredBirdQuantity > plannedBirdQuantity) ||
        (hasPlannedFeedQuantity && deliveredFeedQuantity > plannedFeedQuantity) ||
        (hasPlannedWeight && deliveredWeight > plannedWeight);
    });
  }

  async reopenCompletedTripForWeightMismatch(tripId: string): Promise<void> {
    const latest = await this.getDeliveryData(tripId);
    if (String(latest.trip['status'] ?? '') !== 'Completed') return;
    const allSupplierReceiptsSaved = latest.supplierPickups.length > 0 &&
      latest.supplierPickups.every((pickup) => latest.supplierReceipts.some((receipt) => String(receipt['vendorId'] ?? '') === pickup.vendorId));
    const allDestinationsDelivered = latest.destinations.length > 0 &&
      latest.destinations.every((destination) => latest.deliveries.some((delivery) =>
        String(delivery['vendorDestinationId'] ?? '') === String(destination['vendorDestinationId'] ?? '')
      ));
    if (allSupplierReceiptsSaved && allDestinationsDelivered && !this.hasWeightReconciliationMismatch(latest)) return;
    await this.tripApi.updateTripStatus(tripId, 'Pending reconciliation');
  }

  async saveSupplierPickup(tripId: string, vendorId: string, input: { broiler: number; broilerWeight: number; broilerRate?: number; culls: number; cullsWeight: number; cullsRate?: number; feed: number; feedWeight: number; feedRate?: number; reason: string; orderLines?: Array<{ orderTypeId: number; orderTypeName?: string; quantity: number; weight: number; rate: number }> }, pendingSupplierPickupIds: string[] = []): Promise<string> {
    this.assertDeliveryWriteRole();
    const data = await this.getDeliveryData(tripId, pendingSupplierPickupIds);
    const planned = data.supplierPickups.find((pickup) => pickup.vendorId === vendorId);
    if (!planned) throw new Error('This supplier is not assigned to the trip.');
    const existing = data.supplierReceipts.find((receipt) => String(receipt['vendorId'] ?? '') === vendorId);
    const role = this.auth.currentUser?.role;
    const canEditCompletedPickup = !!existing && (
      (role === 'Organization Admin' && this.rolePermissions.can('trips', 'update')) ||
      (role === 'Supervisor' && this.rolePermissions.can('deliveries', 'update'))
    );
    if (String(data.trip['status']) === 'Completed' && !canEditCompletedPickup) {
      throw new Error('Only Organization Admins or Supervisors can edit existing supplier pickups on a completed trip.');
    }
    const feedUnit = String(data.trip['feedUnit'] ?? '');
    const isAdmin = this.auth.currentUser?.role === 'Organization Admin';
    const rateOrProposed = (actualRate: number | undefined, proposedRate: unknown): number =>
      actualRate != null && Number.isFinite(actualRate) && actualRate > 0
        ? actualRate
        : Number(proposedRate ?? 0);
    let normalizedOrderLines: Array<{ orderTypeId: number; quantity: number; weight: number; rate: number }> | undefined;
    if (input.orderLines?.length) {
      const plannedRates = new Map((planned.orderLines ?? []).map((l) => [Number(l.orderTypeId), Number(l.rate ?? 0)]));
      let hasPositiveQty = false;
      normalizedOrderLines = input.orderLines.map((line) => {
        const label = line.orderTypeName || `Order #${line.orderTypeId}`;
        const qty = Number(line.quantity ?? 0);
        const weight = this.weight(Number(line.weight ?? 0), `${label} weight`);
        if (!Number.isSafeInteger(qty) || qty < 0) {
          throw new Error(`${label} quantity must be a non-negative whole number.`);
        }
        if ((qty > 0 && weight <= 0) || (qty === 0 && weight > 0)) {
          throw new Error(`Enter a positive quantity and weight together for ${label}.`);
        }
        if (qty > 0) hasPositiveQty = true;
        const rate = rateOrProposed(
          isAdmin ? line.rate : undefined,
          plannedRates.get(Number(line.orderTypeId))
        );
        if (!Number.isFinite(rate) || rate < 0 || Math.abs(rate * 100 - Math.round(rate * 100)) > 1e-8) {
          throw new Error(`${label} rate must be a non-negative amount with no more than two decimal places.`);
        }
        return { orderTypeId: Number(line.orderTypeId), quantity: qty, weight, rate };
      });
      if (!hasPositiveQty) {
        throw new Error(`Enter at least one positive quantity for ${planned.vendorName}.`);
      }
    }
    const actual = normalizedOrderLines
      ? {
          broiler: { quantity: input.broiler, weight: input.broilerWeight, rate: input.broilerRate ?? planned.broiler.rate },
          culls: { quantity: input.culls, weight: input.cullsWeight, rate: input.cullsRate ?? planned.culls.rate },
          feed: { quantity: input.feed, weight: input.feedWeight, rate: input.feedRate ?? planned.feed.rate }
        }
      : this.validatePickup({
          vendorId,
          broiler: { quantity: input.broiler, weight: input.broilerWeight, rate: isAdmin && input.broilerRate != null ? input.broilerRate : planned.broiler.rate },
          culls: { quantity: input.culls, weight: input.cullsWeight, rate: isAdmin && input.cullsRate != null ? input.cullsRate : planned.culls.rate },
          feed: { quantity: input.feed, weight: input.feedWeight, rate: isAdmin && input.feedRate != null ? input.feedRate : planned.feed.rate }
        }, feedUnit, planned.vendorName);
    const pickupId = await this.tripApi.saveSupplierPickup(tripId, vendorId, {
      broiler: actual.broiler.quantity, broilerWeight: actual.broiler.weight, broilerRate: actual.broiler.rate,
      culls: actual.culls.quantity, cullsWeight: actual.culls.weight, cullsRate: actual.culls.rate,
      feed: actual.feed.quantity, feedWeight: actual.feed.weight, feedRate: actual.feed.rate,
      note: input.reason,
      ...(normalizedOrderLines ? { orderLines: normalizedOrderLines } : {})
    }, existing ? String(existing['_demoId'] ?? '') : undefined);
    await this.tripApi.linkSupplierPickups(tripId, [pickupId]);
    if (String(data.trip['status'] ?? '') === 'Completed') {
      await this.reopenCompletedTripForWeightMismatch(tripId);
    }
    return pickupId;
  }

  async saveDelivery(tripId: string, vendorDestinationId: string, input: { broiler: number; broilerWeight: number; broilerRate?: number; culls: number; cullsWeight: number; cullsRate?: number; feed: number; feedWeight: number; feedRate?: number; remarks: string; reason: string; billNumber?: string; orderLines?: Array<{ orderTypeId: number; orderTypeName?: string; quantity: number; weight: number; rate: number }> }, pendingSupplierPickupIds: string[] = [], pendingVendorDeliveryIds: string[] = [], existingDeliveryId?: string): Promise<string> {
    this.assertDeliveryWriteRole();
    const data = await this.getDeliveryData(tripId, pendingSupplierPickupIds, pendingVendorDeliveryIds);
    if (data.supplierPickups.some((pickup) => !data.supplierReceipts.some((receipt) => String(receipt['vendorId'] ?? '') === pickup.vendorId))) throw new Error('Record actual receipts for every supplier before entering vendor deliveries.');
    const role = this.auth.currentUser?.role ?? '';
    const canEditExistingDelivery = !!existingDeliveryId && (
      (role === 'Organization Admin' && this.rolePermissions.can('trips', 'update')) ||
      (['Supervisor', 'Labour'].includes(role) && this.rolePermissions.can('deliveries', 'update'))
    );
    if (existingDeliveryId && !canEditExistingDelivery) {
      throw new Error('You do not have permission to edit actual vendor deliveries.');
    }
    if (!canEditExistingDelivery && !['In transit', 'Delivery in progress'].includes(String(data.trip['status']))) throw new Error('This trip is not open for delivery entry.');
    const destination = data.destinations.find((item) => String(item['vendorDestinationId']) === vendorDestinationId);
    if (!destination) throw new Error('This delivery vendor is not assigned to the trip.');
    const prior = data.deliveries.filter((item) => String(item['vendorDestinationId']) === vendorDestinationId);
    const existing = existingDeliveryId
      ? data.deliveries.find((item) => String(item['_demoId'] ?? '') === existingDeliveryId &&
        String(item['vendorDestinationId'] ?? '') === vendorDestinationId)
      : undefined;
    if (existingDeliveryId && !existing) throw new Error('This actual delivery could not be found for the selected Vendor Destination.');
    const isAdmin = this.auth.currentUser?.role === 'Organization Admin';
    const rateOrProposed = (actualRate: number | undefined, proposedRate: unknown): number =>
      actualRate != null && Number.isFinite(actualRate) && actualRate > 0
        ? actualRate
        : Number(proposedRate ?? 0);
    let normalizedOrderLines: Array<{ orderTypeId: number; quantity: number; weight: number; rate: number }> | undefined;
    let broilerWeight = 0;
    let cullsWeight = 0;
    let feed = 0;
    let feedWeight = 0;
    if (input.orderLines?.length) {
      let plannedLines: Array<{ orderTypeId: number; rate: number; quantity: number }> = [];
      try {
        const parsed = JSON.parse(String(destination['orderLines'] ?? '[]'));
        if (Array.isArray(parsed)) plannedLines = parsed;
      } catch { plannedLines = []; }
      const plannedRates = new Map(plannedLines.map((l) => [Number(l.orderTypeId), Number(l.rate ?? 0)]));
      let hasPositiveQty = false;
      let currentQtyTotal = 0;
      normalizedOrderLines = input.orderLines.map((line) => {
        const label = line.orderTypeName || `Order #${line.orderTypeId}`;
        const qty = Number(line.quantity ?? 0);
        const weight = this.weight(Number(line.weight ?? 0), `${label} delivered weight`);
        if (!Number.isSafeInteger(qty) || qty < 0) throw new Error(`${label} quantity must be a non-negative whole number.`);
        if ((qty > 0 && weight <= 0) || (qty === 0 && weight > 0)) {
          throw new Error(`Enter a positive quantity and weight together for ${label}.`);
        }
        if (qty > 0) hasPositiveQty = true;
        currentQtyTotal += qty;
        const rate = rateOrProposed(
          isAdmin ? line.rate : undefined,
          plannedRates.get(Number(line.orderTypeId))
        );
        if (!Number.isFinite(rate) || rate < 0 || Math.abs(rate * 100 - Math.round(rate * 100)) > 1e-8) {
          throw new Error(`${label} rate must be a non-negative amount with no more than two decimal places.`);
        }
        return { orderTypeId: Number(line.orderTypeId), quantity: qty, weight, rate };
      });
      if (!hasPositiveQty) throw new Error('Enter at least one positive whole quantity.');
      if (!canEditExistingDelivery) {
        const plannedQtyTotal = plannedLines.reduce((sum, l) => sum + Number(l.quantity ?? 0), 0);
        const priorQtyTotal = prior.reduce((sum, item) => sum + Number(item['broiler'] ?? 0) + Number(item['culls'] ?? 0), 0);
        if (priorQtyTotal + currentQtyTotal < plannedQtyTotal && !input.reason.trim()) {
          throw new Error('Add a reason for the remaining delivery balance.');
        }
      }
      broilerWeight = input.broilerWeight;
      cullsWeight = input.cullsWeight;
      feed = input.feed;
      feedWeight = input.feedWeight;
    } else {
      const validQuantity = (n: number) => Number.isSafeInteger(n) && n >= 0;
      if (!validQuantity(input.broiler) || !validQuantity(input.culls) || input.broiler + input.culls <= 0) throw new Error('Enter at least one positive whole bird quantity.');
      broilerWeight = this.weight(input.broilerWeight, 'Broiler delivered weight');
      cullsWeight = this.weight(input.cullsWeight, 'Culls delivered weight');
      const feedUnit = String(data.trip['feedUnit'] ?? '');
      feed = this.quantity(input.feed, 'Feed delivered quantity', feedUnit.toLowerCase() !== 'kg');
      feedWeight = this.weight(input.feedWeight, 'Feed delivered weight');
      if (feedUnit.toLowerCase() === 'kg' && Math.abs(feed * 100 - Math.round(feed * 100)) > 1e-8) throw new Error('Feed quantity in kilograms must use no more than two decimal places.');
      if ((feed > 0 && feedWeight <= 0) || (feed === 0 && feedWeight > 0)) throw new Error('Enter feed weight for a positive feed quantity.');
      if ((input.broiler > 0 && broilerWeight <= 0) || (input.culls > 0 && cullsWeight <= 0) ||
        (input.broiler === 0 && broilerWeight > 0) || (input.culls === 0 && cullsWeight > 0)) {
        throw new Error('Enter a positive weight for each delivered bird type and leave weight blank when quantity is zero.');
      }
      if (!canEditExistingDelivery) {
        const cumulativeBroiler = prior.reduce((sum, item) => sum + Number(item['broiler'] ?? 0), 0) + input.broiler;
        const cumulativeCulls = prior.reduce((sum, item) => sum + Number(item['culls'] ?? 0), 0) + input.culls;
        const plannedTotal = Number(destination['orderedBroiler'] ?? 0) + Number(destination['orderedCulls'] ?? 0);
        const deliveredTotal = cumulativeBroiler + cumulativeCulls;
        if (deliveredTotal < plannedTotal && !input.reason.trim()) throw new Error('Add a reason for the remaining delivery balance.');
      }
    }
    const broilerRate = rateOrProposed(isAdmin ? input.broilerRate : undefined, destination['broilerRate']);
    const cullsRate = rateOrProposed(isAdmin ? input.cullsRate : undefined, destination['cullsRate']);
    const feedRate = rateOrProposed(isAdmin ? input.feedRate : undefined, destination['feedRate']);
    const deliveryId = await this.tripApi.saveVendorDelivery(tripId, vendorDestinationId, {
      broiler: input.broiler, broilerWeight, broilerRate,
      culls: input.culls, cullsWeight, cullsRate,
      feed, feedWeight, feedRate,
      note: [input.reason.trim(), input.remarks.trim()].filter(Boolean).join(' · '),
      billNumber: (input.billNumber ?? '').trim(),
      ...(normalizedOrderLines ? { orderLines: normalizedOrderLines } : {})
    }, existingDeliveryId);
    await this.tripApi.linkVendorDeliveries(tripId, [deliveryId]);
    if (String(data.trip['status'] ?? '') === 'Completed') {
      await this.reopenCompletedTripForWeightMismatch(tripId);
    }
    return deliveryId;
  }

  async completeTripIfQuantitiesMatch(tripId: string, pendingSupplierPickupIds: string[] = [], pendingVendorDeliveryIds: string[] = []): Promise<boolean> {
    const data = await this.getDeliveryData(tripId, pendingSupplierPickupIds, pendingVendorDeliveryIds);
    const status = String(data.trip['status'] ?? '');
    if (status === 'Completed') return true;
    if (status === 'Pending reconciliation') return false;
    const allReceiptsSaved = data.supplierPickups.length > 0 &&
      data.supplierPickups.every((pickup) => data.supplierReceipts.some((receipt) => String(receipt['vendorId'] ?? '') === pickup.vendorId));
    if (!allReceiptsSaved || !data.destinations.length) return false;
    const feedTypeIds = new Set(
      (data.orderTypes ?? [])
        .filter((ot) => ot.name.trim().toLowerCase().includes('feed'))
        .map((ot) => Number(ot.id))
    );
    const delivered = data.deliveries.reduce((sum, item) => {
      const lines = this.parseOrderLines(item['orderLines']);
      if (lines.length) {
        return sum + lines.reduce((lSum, l) => feedTypeIds.has(l.orderTypeId) ? lSum : lSum + l.quantity, 0);
      }
      return sum + Number(item['broiler'] ?? 0) + Number(item['culls'] ?? 0);
    }, 0);
    const allDestinationsDelivered = data.destinations.every((destination) => data.deliveries.some((item) =>
      String(item['vendorDestinationId'] ?? '') === String(destination['vendorDestinationId'] ?? '')
    ));
    if (!allDestinationsDelivered || data.loadedBirds <= 0 || data.loadedBirds !== delivered ||
      this.hasWeightReconciliationMismatch(data) || this.hasPlannedDeliveryExcess(data)) return false;
    if (pendingSupplierPickupIds.length) await this.tripApi.linkSupplierPickups(tripId, pendingSupplierPickupIds);
    if (pendingVendorDeliveryIds.length) await this.tripApi.linkVendorDeliveries(tripId, pendingVendorDeliveryIds);
    await this.tripApi.updateTripStatus(tripId, 'Completed');
    return true;
  }

  async completeTripWhenDeliveriesSubmitted(tripId: string, pendingSupplierPickupIds: string[] = [], pendingVendorDeliveryIds: string[] = []): Promise<boolean> {
    const data = await this.getDeliveryData(tripId, pendingSupplierPickupIds, pendingVendorDeliveryIds);
    if (String(data.trip['status']) === 'Completed') return true;
    if (String(data.trip['status']) === 'Pending reconciliation' ||
      this.hasWeightReconciliationMismatch(data) || this.hasPlannedDeliveryExcess(data)) return false;
    if (!data.destinations.length || data.destinations.some((destination) =>
      !data.deliveries.some((delivery) => String(delivery['vendorDestinationId']) === String(destination['vendorDestinationId']))
    )) return false;
    if (pendingSupplierPickupIds.length) await this.tripApi.linkSupplierPickups(tripId, pendingSupplierPickupIds);
    if (pendingVendorDeliveryIds.length) await this.tripApi.linkVendorDeliveries(tripId, pendingVendorDeliveryIds);
    await this.tripApi.updateTripStatus(tripId, 'Completed');
    return true;
  }

  async startAssignedTrip(tripId: string): Promise<void> {
    this.assertDeliveryWriteRole();
    const data = await this.getDeliveryData(tripId);
    if (String(data.trip['status']) !== 'Assigned') throw new Error('Only an assigned trip can be started.');
    await this.tripApi.updateTripStatus(tripId, 'In transit');
  }

  async reopenTrip(tripId: string): Promise<void> {
    const role = this.auth.currentUser?.role ?? '';
    if (!['Organization Admin', 'Booker', 'Sales Manager'].includes(role) || !this.rolePermissions.can('trips', 'update')) {
      throw new Error('Only Organization Admins or Bookers can reopen a trip.');
    }
    const data = await this.getDeliveryData(tripId);
    if (!['Completed', 'Pending reconciliation'].includes(String(data.trip['status'] ?? ''))) {
      throw new Error('Only a Completed or Pending reconciliation trip can be reopened.');
    }
    await this.tripApi.updateTripStatus(tripId, 'In transit');
  }

  async saveTripMortality(tripId: string, quantity: number, remarks: string, pendingSupplierPickupIds: string[] = [], pendingVendorDeliveryIds: string[] = [], mortalityId?: string, imageFile?: File | null, weight = 0): Promise<void> {
    this.assertDeliveryWriteRole();
    const data = await this.getDeliveryData(tripId, pendingSupplierPickupIds, pendingVendorDeliveryIds);
    if (String(data.trip['status']) === 'Completed') throw new Error('Completed trip records are read-only.');
    if (data.supplierPickups.some((pickup) => !data.supplierReceipts.some((receipt) => String(receipt['vendorId'] ?? '') === pickup.vendorId))) throw new Error('Record actual receipts for every supplier before entering mortality.');
    if (!Number.isSafeInteger(quantity) || quantity < 0) throw new Error('Mortality must be a non-negative whole number.');
    if (!Number.isFinite(weight) || weight < 0) throw new Error('Mortality weight cannot be negative.');
    const birdsLoaded = data.loadedBirds;
    const birdsDelivered = data.deliveries.reduce((sum, item) => sum + Number(item['broiler'] ?? 0) + Number(item['culls'] ?? 0), 0);
    const existingRecord = mortalityId
      ? data.mortalities.find((record) => String(record['_demoId'] ?? '') === mortalityId)
      : undefined;
    if (mortalityId && !existingRecord) throw new Error('This trip mortality record could not be found.');
    const existingMortality = data.mortalities
      .filter((record) => record !== existingRecord)
      .reduce((sum, record) => sum + Number(record['quantity'] ?? 0), 0);
    if (quantity > birdsLoaded - birdsDelivered - existingMortality) throw new Error('Mortality cannot exceed the remaining loaded bird quantity.');
    await this.tripApi.saveMortality(tripId, quantity, remarks, mortalityId, imageFile, Math.round(weight * 100) / 100);
  }

  getMortalityImageBlob(mortalityId: string): Promise<Blob> {
    return this.tripApi.getMortalityImageBlob(mortalityId);
  }

  async deleteTripMortality(tripId: string, mortalityId: string): Promise<void> {
    this.assertDeliveryWriteRole();
    const data = await this.getDeliveryData(tripId);
    if (String(data.trip['status']) === 'Completed') throw new Error('Completed trip records are read-only.');
    const record = data.mortalities.find((item) => String(item['_demoId'] ?? '') === mortalityId);
    if (!record) throw new Error('This trip mortality record could not be found.');
    await this.tripApi.deleteMortality(tripId, record);
  }

  async submitForReconciliation(tripId: string, pendingSupplierPickupIds: string[] = [], pendingVendorDeliveryIds: string[] = []): Promise<'submitted' | 'completed'> {
    this.assertDeliveryWriteRole();
    const data = await this.getDeliveryData(tripId, pendingSupplierPickupIds, pendingVendorDeliveryIds);
    if (String(data.trip['status']) === 'Completed') throw new Error('This trip has already been completed.');
    if (!data.destinations.length) throw new Error('Assign at least one Vendor Destination before completion.');
    if (data.supplierPickups.some((pickup) => !data.supplierReceipts.some((receipt) => String(receipt['vendorId'] ?? '') === pickup.vendorId))) throw new Error('Record actual receipts for every supplier before submitting reconciliation.');
    const feedTypeIds = new Set(
      (data.orderTypes ?? [])
        .filter((ot) => ot.name.trim().toLowerCase().includes('feed'))
        .map((ot) => Number(ot.id))
    );
    const delivered = data.deliveries.reduce((sum, item) => {
      const lines = this.parseOrderLines(item['orderLines']);
      if (lines.length) {
        return sum + lines.reduce((lSum, l) => feedTypeIds.has(l.orderTypeId) ? lSum : lSum + l.quantity, 0);
      }
      return sum + Number(item['broiler'] ?? 0) + Number(item['culls'] ?? 0);
    }, 0);
    if (data.destinations.some((destination) => !data.deliveries.some((item) => String(item['vendorDestinationId']) === String(destination['vendorDestinationId'])))) {
      throw new Error('Record a delivery for every Vendor Destination before submitting.');
    }
    const mortality = data.mortalities.reduce((sum, record) => sum + Number(record['quantity'] ?? 0), 0);
    const discrepancy = data.loadedBirds - delivered - mortality;
    const weightDifference = this.weightReconciliationDifference(data);
    const requiresApproval = discrepancy !== 0 || weightDifference > TRIP_WEIGHT_RECONCILIATION_TOLERANCE_KG ||
      this.hasPlannedDeliveryExcess(data) ||
      String(data.trip['status'] ?? '') === 'Pending reconciliation';
    const canApproveReconciliation = this.auth.currentUser?.role === 'Organization Admin' &&
      this.rolePermissions.can('trips', 'approve');
    if (requiresApproval && !canApproveReconciliation) {
      if (String(data.trip['status']) === 'Pending reconciliation') throw new Error('This trip is awaiting Organization Admin reconciliation approval.');
      if (pendingSupplierPickupIds.length) await this.tripApi.linkSupplierPickups(tripId, pendingSupplierPickupIds);
      if (pendingVendorDeliveryIds.length) await this.tripApi.linkVendorDeliveries(tripId, pendingVendorDeliveryIds);
      await this.tripApi.updateTripStatus(tripId, 'Pending reconciliation');
      return 'submitted';
    }
    if (pendingSupplierPickupIds.length) await this.tripApi.linkSupplierPickups(tripId, pendingSupplierPickupIds);
    if (pendingVendorDeliveryIds.length) await this.tripApi.linkVendorDeliveries(tripId, pendingVendorDeliveryIds);
    await this.tripApi.updateTripStatus(tripId, 'Completed');
    return 'completed';
  }

  private validateVendorDeliveries(input: VendorDeliveryInput[], destinations: TripRecord[], feedUnit: string): TripRecord[] {
    if (!Array.isArray(input) || input.length === 0) throw new Error('Add at least one delivery vendor stop.');
    const ids = input.map((stop) => String(stop?.vendorDestinationId ?? '').trim());
    if (ids.some((id) => !id) || new Set(ids).size !== ids.length) throw new Error('Select a different delivery vendor for each stop.');
    return input.map((stop, index) => {
      const vendor = destinations.find((item) => String(item['_demoId'] ?? '') === ids[index]);
      if (!vendor || String(vendor['status'] ?? '').toLowerCase() !== 'active') throw new Error('Choose active delivery vendors.');
      const broiler = stop.broilerQuantity ?? 0;
      const culls = stop.cullsQuantity ?? 0;
      const broilerWeight = this.weight(stop.broilerWeight === undefined ? broiler : stop.broilerWeight, 'Broiler weight');
      const cullsWeight = this.weight(stop.cullsWeight === undefined ? culls : stop.cullsWeight, 'Culls weight');
      const broilerRate = stop.broilerRate ?? 0;
      const cullsRate = stop.cullsRate ?? 0;
      const feed = this.quantity(stop.feedQuantity ?? 0, 'Feed quantity', feedUnit.toLowerCase() !== 'kg');
      const feedWeight = this.weight(stop.feedWeight ?? 0, 'Feed weight');
      const feedRate = this.rate(stop.feedRate ?? 0, 'Feed rate');
      if (feedUnit.toLowerCase() === 'kg' && Math.abs(feed * 100 - Math.round(feed * 100)) > 1e-8) throw new Error('Feed quantity in kilograms must use no more than two decimal places.');
      if (!Number.isSafeInteger(broiler) || broiler < 0 || !Number.isSafeInteger(culls) || culls < 0 || broiler + culls <= 0) {
        throw new Error(`Enter positive whole-bird quantities for ${vendor['name']}.`);
      }
      if (![broilerRate, cullsRate].every((rate) => Number.isFinite(rate) && rate >= 0 && Math.abs(rate * 100 - Math.round(rate * 100)) <= 1e-8)) {
        throw new Error(`Enter valid non-negative rates with up to two decimal places for ${vendor['name']}.`);
      }
      if ((broiler > 0 && broilerWeight <= 0) || (culls > 0 && cullsWeight <= 0) ||
        (broiler === 0 && broilerWeight > 0) || (culls === 0 && cullsWeight > 0) ||
        (feed > 0 && feedWeight <= 0) || (feed === 0 && feedWeight > 0)) {
        throw new Error(`Enter positive weights in kilograms for ${vendor['name']}.`);
      }
      const broilerTotal = this.lineTotal(broilerWeight, broilerRate, 'Broiler');
      const cullsTotal = this.lineTotal(cullsWeight, cullsRate, 'Culls');
      const feedTotal = this.lineTotal(feedWeight, feedRate, 'Feed');
      return {
        vendorDestinationId: ids[index], vendorName: String(vendor['name'] ?? ''),
        address: String(vendor['address'] ?? ''), contact: String(vendor['contact'] ?? ''), phone: String(vendor['phone'] ?? ''),
        orderedBroiler: broiler, orderedBroilerWeight: broilerWeight, broilerRate, broilerTotal,
        orderedCulls: culls, orderedCullsWeight: cullsWeight, cullsRate, cullsTotal,
        orderedFeed: feed, orderedFeedWeight: feedWeight, feedRate, feedTotal,
        deliveryTotal: broilerTotal + cullsTotal + feedTotal, routeSequence: index + 1
      };
    });
  }

  private validateTripInput(input: CreateTripInput, isOpenTrip = false): void {
    if (!isValidDateOnly(input.tripDate)) {
      throw new Error('Enter a valid trip date.');
    }
    const route = typeof input.route === 'string' ? input.route.trim() : '';
    if ((!isOpenTrip && !route) || route.length > 120) {
      throw new Error('Enter a route name of 120 characters or fewer.');
    }
  }

  private validatePickup(pickup: VendorPickupInput, feedUnit: string, vendorName: string): ValidatedVendorPickup {
    if (!pickup.broiler || !pickup.culls || !pickup.feed) {
      throw new Error(`Complete all pickup item details for ${vendorName}.`);
    }
    const broiler = this.validateLine(pickup.broiler, 'Broiler', true);
    const culls = this.validateLine(pickup.culls, 'Culls', true);
    const feed = this.validateLine(pickup.feed, 'Feed', false);
    if (feedUnit.toLowerCase() === 'kg') {
      const cents = feed.quantity * 100;
      if (!Number.isFinite(cents) || Math.abs(cents - Math.round(cents)) > 1e-8) {
        throw new Error('Feed quantity in kilograms must use no more than two decimal places.');
      }
    }
    if (broiler.quantity + culls.quantity + feed.quantity <= 0) {
      throw new Error(`Enter a pickup quantity for ${vendorName}.`);
    }
    return {
      vendorId: pickup.vendorId,
      vendorName,
      broiler,
      culls,
      feed,
      total: broiler.total + culls.total + feed.total
    };
  }

  private validateLine(line: TripLineInput, label: string, whole: boolean): ValidatedPickupLine {
    if (!line || typeof line !== 'object') {
      throw new Error(`Enter valid ${label.toLowerCase()} quantities and rates.`);
    }
    const quantity = this.quantity(line.quantity, `${label} quantity`, whole);
    const weight = this.weight(line.weight === undefined ? quantity : line.weight, `${label} weight`);
    if (quantity > 0 && weight <= 0) throw new Error(`${label} weight must be greater than zero.`);
    if (quantity === 0 && weight > 0) throw new Error(`${label} quantity is required for the entered weight.`);
    const rate = this.rate(line.rate, `${label} rate`);
    return { quantity, weight, rate, total: this.lineTotal(weight, rate, label) };
  }

  private validateCapacity(vehicle: TripRecord, birds: number): void {
    const birdCapacity = vehicle['birdCapacity'];
    const capacityValue = birdCapacity === undefined || birdCapacity === ''
      ? vehicle['capacityBirds']
      : birdCapacity;
    if (capacityValue === undefined || capacityValue === '') return;
    const capacity = Number(capacityValue);
    if (Number.isFinite(capacity) && capacity >= 0 && birds > capacity) {
      throw new Error(`Total birds (${birds}) exceed this vehicle's capacity of ${capacity}.`);
    }
  }

  private quantity(value: number | null, label: string, whole: boolean): number {
    const quantity = value ?? 0;
    if (!Number.isFinite(quantity) || quantity < 0 ||
      (whole && (!Number.isSafeInteger(quantity) || !Number.isInteger(quantity)))) {
      throw new Error(`${label} must be a non-negative ${whole ? 'whole number' : 'number'}.`);
    }
    return quantity;
  }

  private weight(value: number | null, label: string): number {
    const weight = this.quantity(value, label, false);
    const hundredths = weight * 100;
    if (!Number.isFinite(hundredths) || Math.abs(hundredths - Math.round(hundredths)) > 1e-8) {
      throw new Error(`${label} must use no more than two decimal places.`);
    }
    return weight;
  }

  private rate(value: number | null, label: string): number {
    const rate = value ?? 0;
    const cents = rate * 100;
    if (!Number.isFinite(rate) || rate < 0 || !Number.isFinite(cents) ||
      Math.abs(cents - Math.round(cents)) > 1e-8) {
      throw new Error(`${label} must be a non-negative amount with no more than two decimal places.`);
    }
    return rate;
  }

  private lineTotal(quantity: number | null, rate: number | null, label: string): number {
    const rawTotal = this.weight(quantity, `${label} weight`) * this.rate(rate, `${label} rate`);
    if (!Number.isFinite(rawTotal)) throw new Error(`${label} total is outside the supported range.`);
    const total = Math.round(rawTotal * 100) / 100;
    if (!Number.isFinite(total)) throw new Error(`${label} total is outside the supported range.`);
    return total;
  }

  private sum(values: number[]): number {
    const total = values.reduce((sum, value) => sum + value, 0);
    if (!Number.isFinite(total)) throw new Error('Pickup quantities and totals exceed the supported range.');
    return Math.round(total * 100) / 100;
  }

  private nextTripNumber(trips: TripRecord[]): string {
    const highest = trips.reduce((max, trip) => {
      const match = String(trip['tripNumber'] ?? '').match(/^TR-(\d+)$/i);
      const number = match ? Number(match[1]) : 0;
      return Number.isSafeInteger(number) ? Math.max(max, number) : max;
    }, 0);
    return `TR-${String(highest + 1).padStart(4, '0')}`;
  }

  private readVendorDestinations(trip: TripRecord): TripRecord[] {
    let stops: unknown;
    try { stops = JSON.parse(String(trip['vendorDeliveries'] ?? '[]')); }
    catch { throw new Error('Saved vendor delivery stops are invalid. Contact an administrator.'); }
    if (!Array.isArray(stops)) throw new Error('Saved vendor delivery stops are invalid. Contact an administrator.');
    return stops.flatMap((item) => {
      if (!item || typeof item !== 'object') return [];
      const stop = item as Record<string, unknown>;
      const id = String(stop['vendorDestinationId'] ?? '');
      if (!id) return [];
      return [{
        _demoId: id, vendorDestinationId: id, vendorName: String(stop['vendorName'] ?? ''),
        address: String(stop['address'] ?? ''), contact: String(stop['contact'] ?? ''), phone: String(stop['phone'] ?? ''),
        routeSequence: Number(stop['routeSequence'] ?? 0), orderedBroiler: Number(stop['orderedBroiler'] ?? 0),
        orderedBroilerWeight: stop['orderedBroilerWeight'] === undefined ? '—' : Number(stop['orderedBroilerWeight']),
        broilerRate: Number(stop['broilerRate'] ?? 0), broilerTotal: Number(stop['broilerTotal'] ?? 0),
        orderedCulls: Number(stop['orderedCulls'] ?? 0), cullsRate: Number(stop['cullsRate'] ?? 0),
        orderedCullsWeight: stop['orderedCullsWeight'] === undefined ? '—' : Number(stop['orderedCullsWeight']),
        cullsTotal: Number(stop['cullsTotal'] ?? 0), orderedFeed: Number(stop['orderedFeed'] ?? 0),
        orderedFeedWeight: stop['orderedFeedWeight'] === undefined ? '—' : Number(stop['orderedFeedWeight']),
        feedRate: Number(stop['feedRate'] ?? 0), feedTotal: Number(stop['feedTotal'] ?? 0),
        deliveryTotal: Number(stop['deliveryTotal'] ?? 0)
      }];
    });
  }

  private readVendorPickups(trip: TripRecord): TripVendorPickup[] {
    const stored = trip['vendorPickups'];
    if (typeof stored === 'string' && stored) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(stored);
      } catch {
        throw new Error('The saved supplier pickup details are invalid. Contact an administrator.');
      }
      if (!Array.isArray(parsed) || !parsed.every((pickup) => this.isTripVendorPickup(pickup))) {
        throw new Error('The saved supplier pickup details are incomplete. Contact an administrator.');
      }
      return parsed;
    }

    if (typeof trip['vendorId'] === 'string' && trip['vendorId']) {
      const quantity = (key: string): number => Number(trip[key] ?? 0);
      const rate = (key: string): number => Number(trip[key] ?? 0);
      const total = (key: string, quantityKey: string, rateKey: string): number =>
        Number(trip[key] ?? quantity(quantityKey) * rate(rateKey));
      const broiler = {
        quantity: quantity('broilerQuantity'),
        rate: rate('broilerRate'),
        total: total('broilerTotal', 'broilerQuantity', 'broilerRate')
      };
      const culls = {
        quantity: quantity('cullsQuantity'),
        rate: rate('cullsRate'),
        total: total('cullsTotal', 'cullsQuantity', 'cullsRate')
      };
      const feed = {
        quantity: quantity('feedQuantity'),
        rate: rate('feedRate'),
        total: total('feedTotal', 'feedQuantity', 'feedRate')
      };
      return [{
        vendorId: String(trip['vendorId']),
        vendorName: String(trip['vendorName'] ?? 'Vendor'),
        broiler,
        culls,
        feed,
        total: broiler.total + culls.total + feed.total
      }];
    }
    return [];
  }

  private isTripVendorPickup(value: unknown): value is TripVendorPickup {
    if (!value || typeof value !== 'object') return false;
    const pickup = value as Record<string, unknown>;
    const validLine = (line: unknown): boolean => {
      if (!line || typeof line !== 'object') return false;
      const item = line as Record<string, unknown>;
      const hasValidWeight = item['weight'] === undefined ||
        (typeof item['weight'] === 'number' && Number.isFinite(item['weight']) && Number(item['weight']) >= 0);
      return hasValidWeight && ['quantity', 'rate', 'total'].every((key) =>
        typeof item[key] === 'number' && Number.isFinite(item[key]) && Number(item[key]) >= 0
      );
    };
    return typeof pickup['vendorId'] === 'string' &&
      typeof pickup['vendorName'] === 'string' &&
      validLine(pickup['broiler']) &&
      validLine(pickup['culls']) &&
      validLine(pickup['feed']) &&
      typeof pickup['total'] === 'number' &&
      Number.isFinite(pickup['total']) &&
      pickup['total'] >= 0;
  }

  private isDriver(employee: TripRecord): boolean {
    return String(employee['department'] ?? '').trim().toLowerCase() === 'driver' ||
      String(employee['designation'] ?? '').trim().toLowerCase() === 'driver';
  }
}

interface ValidatedPickupLine {
  quantity: number;
  weight: number;
  rate: number;
  total: number;
}

interface ValidatedVendorPickup {
  vendorId: string;
  vendorName: string;
  broiler: ValidatedPickupLine;
  culls: ValidatedPickupLine;
  feed: ValidatedPickupLine;
  total: number;
}

export function summarizeTrip(input: CreateTripInput): TripSummary {
  const pickups = Array.isArray(input.vendorPickups) ? input.vendorPickups : [];
  const safeValue = (value: number | null): number =>
    value !== null && Number.isFinite(value) && value >= 0 ? value : 0;
  const sumPickupLines = (keyword: string, field: 'quantity' | 'weight', fallback: (p: VendorPickupInput) => number): number =>
    pickups.reduce((sum, pickup) => {
      if (pickup.orderLines?.length) {
        return sum + pickup.orderLines
          .filter((l) => (l.orderTypeName ?? '').toLowerCase().includes(keyword))
          .reduce((lSum, l) => lSum + safeValue(l[field] ?? null), 0);
      }
      return sum + fallback(pickup);
    }, 0);
  const broiler = sumPickupLines('broiler', 'quantity', (p) => safeValue(p.broiler.quantity));
  const culls = sumPickupLines('cull', 'quantity', (p) => safeValue(p.culls.quantity));
  const feed = sumPickupLines('feed', 'quantity', (p) => safeValue(p.feed.quantity));
  const broilerWeight = sumPickupLines('broiler', 'weight', (p) => safeValue(p.broiler.weight ?? null));
  const cullsWeight = sumPickupLines('cull', 'weight', (p) => safeValue(p.culls.weight ?? null));
  const feedWeight = sumPickupLines('feed', 'weight', (p) => safeValue(p.feed.weight ?? null));
  const totalWeight = pickups.reduce((sum, pickup) => {
    if (pickup.orderLines?.length) {
      return sum + pickup.orderLines.reduce((lSum, l) => lSum + safeValue(l.weight ?? null), 0);
    }
    return sum + safeValue(pickup.broiler.weight ?? null) + safeValue(pickup.culls.weight ?? null) + safeValue(pickup.feed.weight ?? null);
  }, 0);
  const drops = Array.isArray(input.vendorDeliveries) ? input.vendorDeliveries : [];
  const sumDropLines = (keyword: string, fallback: (s: VendorDeliveryInput) => number): number =>
    drops.reduce((sum, stop) => {
      if (stop.orderLines?.length) {
        return sum + stop.orderLines
          .filter((l) => (l.orderTypeName ?? '').toLowerCase().includes(keyword))
          .reduce((lSum, l) => lSum + safeValue(l.weight ?? null), 0);
      }
      return sum + fallback(stop);
    }, 0);
  const dropBroilerWeight = sumDropLines('broiler', (s) => safeValue(s.broilerWeight ?? s.broilerQuantity));
  const dropCullsWeight = sumDropLines('cull', (s) => safeValue(s.cullsWeight ?? s.cullsQuantity));
  const dropFeedWeight = sumDropLines('feed', (s) => safeValue(s.feedWeight ?? s.feedQuantity ?? null));
  const dropTotalWeight = drops.reduce((sum, stop) => {
    if (stop.orderLines?.length) {
      return sum + stop.orderLines.reduce((lSum, l) => lSum + safeValue(l.weight ?? null), 0);
    }
    return sum + safeValue(stop.broilerWeight ?? stop.broilerQuantity) +
      safeValue(stop.cullsWeight ?? stop.cullsQuantity) +
      safeValue(stop.feedWeight ?? stop.feedQuantity ?? null);
  }, 0);
  const birds = pickups.reduce((sum, pickup) => {
    if (pickup.orderLines?.length) {
      return sum + pickup.orderLines.reduce((lSum, l) =>
        (l.orderTypeName ?? '').toLowerCase().includes('feed') ? lSum : lSum + safeValue(l.quantity), 0);
    }
    return sum + safeValue(pickup.broiler.quantity) + safeValue(pickup.culls.quantity);
  }, 0);
  const lineTotal = (weight: number, rate: number): number => {
    const amount = weight * rate;
    const rounded = Math.round(amount * 100) / 100;
    return Number.isFinite(rounded) ? rounded : 0;
  };
  const lineWeight = (line: TripLineInput): number => safeValue(line.weight === undefined ? line.quantity : line.weight);
  const grandTotal = pickups.reduce((sum, pickup) => {
    if (pickup.orderLines?.length) {
      return sum + pickup.orderLines.reduce((lSum, l) =>
        lSum + lineTotal(safeValue(l.weight ?? 0), safeValue(l.rate)), 0);
    }
    return sum + lineTotal(lineWeight(pickup.broiler), safeValue(pickup.broiler.rate)) +
      lineTotal(lineWeight(pickup.culls), safeValue(pickup.culls.rate)) +
      lineTotal(lineWeight(pickup.feed), safeValue(pickup.feed.rate));
  }, 0);
  return {
    vendors: new Set(pickups.map((pickup) => pickup.vendorId).filter(Boolean)).size,
    broiler,
    broilerWeight,
    culls,
    cullsWeight,
    feed,
    feedWeight,
    birds: Number.isFinite(birds) ? birds : 0,
    totalWeight: Number.isFinite(totalWeight) ? totalWeight : 0,
    dropBroilerWeight: Number.isFinite(dropBroilerWeight) ? dropBroilerWeight : 0,
    dropCullsWeight: Number.isFinite(dropCullsWeight) ? dropCullsWeight : 0,
    dropFeedWeight: Number.isFinite(dropFeedWeight) ? dropFeedWeight : 0,
    dropTotalWeight: Number.isFinite(dropTotalWeight) ? dropTotalWeight : 0,
    grandTotal: Number.isFinite(grandTotal) ? grandTotal : 0
  };
}
