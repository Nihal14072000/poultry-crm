import { LoadingSkeletonComponent } from '../../../common/components/loading-skeleton/loading-skeleton.component';
import { InfoPopoverComponent } from '../../../common/components/info-popover/info-popover.component';
import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { NgSelectModule } from '@ng-select/ng-select';
import { isBroilerOrderTypeName, TripRecord, VendorDeliveryInput, VendorPickupInput } from '../../../common/models/trip.model';
import { DirectoryService } from '../../../common/services/directory.service';
import { RolePermissionService } from '../../../common/services/role-permission.service';
import { SessionAuthService } from '../../../common/services/session-auth.service';
import { TenantConfigService } from '../../../common/services/tenant-config.service';
import { summarizeTrip } from '../../../common/services/trip.service';
import { TripApiService, TripFormOptions } from '../../../common/services/trip-api.service';
import { firstValueFrom } from 'rxjs';

type PickupKind = 'broiler' | 'culls' | 'feed';

interface PickupOrderLineForm {
  key: number;
  orderTypeId: number | null;
  quantity: number | null;
  weight: number | null;
  rate: number | null;
}

interface VendorPickupForm extends VendorPickupInput {
  key: number;
  lines: PickupOrderLineForm[];
  nextLineKey: number;
}

interface VendorDeliveryForm extends VendorDeliveryInput {
  key: number;
  broilerWeight: number | null;
  cullsWeight: number | null;
  feedQuantity: number | null;
  feedWeight: number | null;
  feedRate: number | null;
  lines: PickupOrderLineForm[];
  nextLineKey: number;
}

interface TripFormDraft {
  version: 1;
  tripType?: 'STANDARD' | 'OPEN';
  selectedSupervisorId: string;
  selectedVehicleId: string;
  selectedDriverId: string;
  selectedLabourId?: string;
  selectedRouteId?: string;
  route: string;
  tripDate: string;
  vendorPickups: VendorPickupForm[];
  deliveryStops: VendorDeliveryForm[];
  // Legacy draft fields are intentionally ignored after removing initial finance from trip creation.
  payments?: unknown[];
  expenses?: unknown[];
  nextPickupKey: number;
  nextDeliveryKey: number;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNullableNumber(value: unknown): value is number | null {
  return value === null || (typeof value === 'number' && Number.isFinite(value));
}

function isTripFormDraft(value: unknown): value is TripFormDraft {
  if (!isObject(value) || value['version'] !== 1 ||
    (value['tripType'] !== undefined && value['tripType'] !== 'STANDARD' && value['tripType'] !== 'OPEN') ||
    !['selectedSupervisorId', 'selectedVehicleId', 'selectedDriverId', 'route', 'tripDate'].every((key) => typeof value[key] === 'string') ||
    (value['selectedLabourId'] !== undefined && typeof value['selectedLabourId'] !== 'string') ||
    (value['selectedRouteId'] !== undefined && typeof value['selectedRouteId'] !== 'string') ||
    !Number.isSafeInteger(value['nextPickupKey']) || !Number.isSafeInteger(value['nextDeliveryKey']) ||
    !Array.isArray(value['vendorPickups']) || !Array.isArray(value['deliveryStops'])) return false;

  const isLine = (line: unknown): boolean => isObject(line) &&
    ['quantity', 'weight', 'rate'].every((field) => isNullableNumber(line[field]));
  const isPickup = (item: unknown): item is VendorPickupForm => isObject(item) &&
    typeof item['key'] === 'number' && Number.isSafeInteger(item['key']) && typeof item['vendorId'] === 'string' &&
    ['broiler', 'culls', 'feed'].every((kind) => isLine(item[kind]));
  const isDelivery = (item: unknown): item is VendorDeliveryForm => isObject(item) &&
    typeof item['key'] === 'number' && Number.isSafeInteger(item['key']) && typeof item['vendorDestinationId'] === 'string' &&
    ['broilerQuantity', 'broilerWeight', 'broilerRate', 'cullsQuantity', 'cullsWeight', 'cullsRate',
      'feedQuantity', 'feedWeight', 'feedRate'].every((field) => isNullableNumber(item[field]));
  return value['vendorPickups'].every(isPickup) && value['deliveryStops'].every(isDelivery);
}

function emptyPickupLine(key: number, orderTypeId: number | null = null): PickupOrderLineForm {
  return { key, orderTypeId, quantity: null, weight: null, rate: null };
}

function emptyPickup(key: number, defaultOrderTypeId: number | null = null): VendorPickupForm {
  return {
    key,
    vendorId: '',
    broiler: { quantity: null, weight: null, rate: null },
    culls: { quantity: null, weight: null, rate: null },
    feed: { quantity: null, weight: null, rate: null },
    lines: [emptyPickupLine(1, defaultOrderTypeId)],
    nextLineKey: 2
  };
}

function emptyDeliveryStop(key: number, defaultOrderTypeId: number | null = null): VendorDeliveryForm {
  return { key, vendorDestinationId: '', broilerQuantity: null, broilerWeight: null, broilerRate: null,
    cullsQuantity: null, cullsWeight: null, cullsRate: null, feedQuantity: null, feedWeight: null, feedRate: null,
    lines: [emptyPickupLine(1, defaultOrderTypeId)], nextLineKey: 2 };
}

function today(): string {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

@Component({
  selector: 'app-create-trip',
  standalone: true,
  imports: [CommonModule, LoadingSkeletonComponent, InfoPopoverComponent, FormsModule, NgSelectModule, RouterLink],
  templateUrl: './create-trip.component.html',
  styleUrl: './create-trip.component.css'
})
export class CreateTripComponent implements OnInit {
  vehicles: TripRecord[] = [];
  drivers: TripRecord[] = [];
  labourers: TripRecord[] = [];
  vendors: TripRecord[] = [];
  supervisors: TripRecord[] = [];
  deliveryVendors: TripRecord[] = [];
  deliveryStops: VendorDeliveryForm[] = [emptyDeliveryStop(1)];
  selectedSupervisorId = '';
  private formOptions?: TripFormOptions;
  activeRoutes: Array<{ id: number; name: string }> = [];
  allRoutes: Array<{ id: number; name: string; isActive: boolean }> = [];
  selectedVehicleId = '';
  selectedDriverId = '';
  selectedLabourId = '';
  selectedRouteId = '';
  legacyRouteName = '';
  tripType: 'STANDARD' | 'OPEN' = 'STANDARD';
  route = '';
  tripDate = today();
  feedUnit = '';
  activeOrderTypes: Array<{ id: number; name: string }> = [];
  private orderTypesById = new Map<number, { id: number; name: string }>();
  editTripId = '';
  vendorPickups: VendorPickupForm[] = [emptyPickup(1)];
  loading = true;
  saving = false;
  submitted = false;
  errorMessage = '';
  private nextPickupKey = 2;
  private nextDeliveryKey = 2;
  private draftPersistenceEnabled = true;
  private lastPersistedDraft = '';

  constructor(
    private readonly directories: DirectoryService,
    private readonly tripApi: TripApiService,
    private readonly activatedRoute: ActivatedRoute,
    private readonly router: Router,
    readonly rolePermissions: RolePermissionService,
    private readonly auth: SessionAuthService,
    private readonly tenantConfig?: TenantConfigService
  ) {}

  async ngOnInit(): Promise<void> {
    this.editTripId = this.activatedRoute.snapshot.paramMap.get('tripId') ?? '';
    try {
      const [options, products] = await Promise.all([
        this.tripApi.getFormOptions(),
        firstValueFrom(this.directories.getDirectory('products')),
        this.tenantConfig?.ensureLoaded().catch(() => ({}))
      ]);
      this.formOptions = options;
      this.vehicles = options.vehicles.filter((record) =>
        this.rolePermissions.canAccessRecord('vehicles', record)
      );
      // Show every active Driver and Labour returned by the trip form options.
      // Do not apply employee business-unit/scope filtering to these dropdowns.
      this.drivers = options.drivers;
      this.labourers = options.labourers;
      this.vendors = options.suppliers;
      this.supervisors = options.supervisors;
      this.deliveryVendors = options.deliveryVendors;
      this.activeOrderTypes = (options.orderTypes ?? []).length
        ? [...(options.orderTypes ?? [])]
        : [
            { id: options.orderTypeIds.broiler, name: 'Broiler' },
            { id: options.orderTypeIds.culls, name: 'Culls' },
            { id: options.orderTypeIds.feed, name: 'Feed' }
          ].filter((ot) => Number.isFinite(ot.id) && ot.id > 0).sort((a, b) => a.name.localeCompare(b.name));
      this.orderTypesById = new Map(
        ((options.allOrderTypes ?? []).length ? (options.allOrderTypes ?? []) : this.activeOrderTypes)
          .map((ot) => [Number(ot.id), { id: Number(ot.id), name: ot.name }])
      );
      this.activeRoutes = [...(options.routes ?? [])];
      this.allRoutes = [...(options.allRoutes ?? options.routes?.map((r) => ({ ...r, isActive: true })) ?? [])];
      const feedUnits = [...new Set(products.records.filter((record) =>
        String(record['category'] ?? '').toLowerCase() === 'feed' &&
        String(record['status'] ?? '').toLowerCase() === 'active' &&
        String(record['unit'] ?? '').trim()
      ).map((record) => String(record['unit']).trim()))];
      if (feedUnits.length === 1) {
        this.feedUnit = feedUnits[0];
      } else {
        this.errorMessage = 'Configure active feed products with one consistent unit before creating a trip.';
      }
      if (this.editTripId) {
        const details = await this.tripApi.getTripDetails(this.editTripId);
        const trip = details.trip;
        this.tripType = String(trip['tripType'] ?? '').toUpperCase() === 'OPEN' ? 'OPEN' : 'STANDARD';
        this.selectedVehicleId = String(trip['vehicleId'] ?? '');
        this.selectedDriverId = String(trip['driverId'] ?? '');
        this.selectedLabourId = String(trip['labourId'] ?? '');
        const existingRouteName = String(trip['route'] ?? '').trim();
        const existingRouteId = String(trip['routeId'] ?? '').trim();
        const matchedRoute = existingRouteId
          ? this.allRoutes.find((item) => String(item.id) === existingRouteId)
          : (existingRouteName ? this.allRoutes.find((item) => item.name.toLowerCase() === existingRouteName.toLowerCase()) : undefined);
        if (matchedRoute) {
          this.selectedRouteId = String(matchedRoute.id);
          this.legacyRouteName = '';
          this.route = matchedRoute.name;
        } else if (existingRouteName) {
          this.selectedRouteId = '__legacy__';
          this.legacyRouteName = existingRouteName;
          this.route = existingRouteName;
        } else {
          this.selectedRouteId = '';
          this.legacyRouteName = '';
          this.route = '';
        }
        this.selectedSupervisorId = String(trip['supervisorId'] ?? '');
        try {
          const savedStops: unknown = JSON.parse(String(trip['vendorDeliveries'] ?? '[]'));
          this.deliveryStops = Array.isArray(savedStops) && savedStops.length
            ? savedStops.map((item, index) => {
              const stop = item as Record<string, unknown>;
              const form: VendorDeliveryForm = { key: index + 1, vendorDestinationId: String(stop['vendorDestinationId'] ?? ''),
                broilerQuantity: Number(stop['orderedBroiler'] ?? 0), broilerWeight: Number(stop['orderedBroilerWeight'] ?? 0),
                broilerRate: Number(stop['broilerRate'] ?? 0), cullsQuantity: Number(stop['orderedCulls'] ?? 0),
                cullsWeight: Number(stop['orderedCullsWeight'] ?? 0), cullsRate: Number(stop['cullsRate'] ?? 0),
                feedQuantity: Number(stop['orderedFeed'] ?? 0), feedWeight: Number(stop['orderedFeedWeight'] ?? 0),
                feedRate: Number(stop['feedRate'] ?? 0), lines: [], nextLineKey: 1 };
              let rawOrderLines: unknown = stop['orderLines'];
              if (typeof rawOrderLines === 'string') {
                try { rawOrderLines = JSON.parse(rawOrderLines); } catch { rawOrderLines = null; }
              }
              if (Array.isArray(rawOrderLines) && rawOrderLines.length) {
                form.lines = rawOrderLines.map((line: Record<string, unknown>, lineIdx: number) => ({
                  key: lineIdx + 1,
                  orderTypeId: Number(line['orderTypeId']) || null,
                  quantity: Number(line['quantity'] ?? 0),
                  weight: Number(line['weight'] ?? 0),
                  rate: Number(line['rate'] ?? 0)
                }));
                form.nextLineKey = form.lines.length + 1;
                this.syncDeliveryKinds(form);
              } else {
                this.populateDeliveryLinesFromKinds(form);
              }
              return form;
            }) : [emptyDeliveryStop(1, this.activeOrderTypes[0]?.id ?? null)];
          this.nextDeliveryKey = this.deliveryStops.length + 1;
        } catch { this.deliveryStops = [emptyDeliveryStop(1)]; }
        this.tripDate = String(trip['tripDate'] ?? today());
        this.vendorPickups = details.vendorPickups.length
          ? details.vendorPickups.map((pickup, index) => {
            const form: VendorPickupForm = {
              key: index + 1,
              vendorId: pickup.vendorId,
              broiler: { quantity: pickup.broiler.quantity, weight: pickup.broiler.weight ?? null, rate: pickup.broiler.rate },
              culls: { quantity: pickup.culls.quantity, weight: pickup.culls.weight ?? null, rate: pickup.culls.rate },
              feed: { quantity: pickup.feed.quantity, weight: pickup.feed.weight ?? null, rate: pickup.feed.rate },
              lines: [],
              nextLineKey: 1
            };
            if (Array.isArray(pickup.orderLines) && pickup.orderLines.length) {
              form.lines = pickup.orderLines.map((line, lineIdx) => ({
                key: lineIdx + 1,
                orderTypeId: Number(line.orderTypeId) || null,
                quantity: line.quantity ?? 0,
                weight: line.weight ?? 0,
                rate: line.rate ?? 0
              }));
              form.nextLineKey = form.lines.length + 1;
              this.syncPickupKinds(form);
            } else {
              this.populateLinesFromKinds(form);
            }
            return form;
          })
          : [emptyPickup(1, this.activeOrderTypes[0]?.id ?? null)];
        this.nextPickupKey = this.vendorPickups.length + 1;
      } else {
        if (this.vendorPickups.length === 1 && !this.vendorPickups[0].vendorId &&
          this.vendorPickups[0].lines.length === 1 && this.vendorPickups[0].lines[0].orderTypeId === null) {
          this.vendorPickups[0].lines[0].orderTypeId = this.activeOrderTypes[0]?.id ?? null;
        }
        if (this.deliveryStops.length === 1 && !this.deliveryStops[0].vendorDestinationId &&
          this.deliveryStops[0].lines.length === 1 && this.deliveryStops[0].lines[0].orderTypeId === null) {
          this.deliveryStops[0].lines[0].orderTypeId = this.activeOrderTypes[0]?.id ?? null;
        }
      }
    } catch (error) {
      this.errorMessage = error instanceof Error
        ? error.message
        : 'Vehicle, driver, vendor, or feed details could not be loaded. Refresh to try again.';
    } finally {
      this.restoreDraft();
      this.loading = false;
    }
  }

  ngDoCheck(): void {
    if (this.loading || !this.draftPersistenceEnabled || typeof window === 'undefined') return;
    const serialized = JSON.stringify(this.currentDraft());
    if (serialized === this.lastPersistedDraft) return;
    try {
      window.sessionStorage.setItem(this.draftStorageKey, serialized);
      this.lastPersistedDraft = serialized;
    } catch {
      this.draftPersistenceEnabled = false;
      this.errorMessage = 'The trip form could not be saved in this browser tab. Keep this page open until the trip is submitted.';
    }
  }

  private get draftStorageKey(): string {
    const user = this.auth.currentUser;
    const userId = user?.id ?? user?._demoId ?? user?.email ?? 'anonymous';
    return `trip-form-draft:${encodeURIComponent(String(userId))}:${this.editTripId || 'new'}`;
  }

  private currentDraft(): TripFormDraft {
    return {
      version: 1,
      tripType: this.tripType,
      selectedSupervisorId: this.selectedSupervisorId,
      selectedVehicleId: this.selectedVehicleId,
      selectedDriverId: this.selectedDriverId,
      selectedLabourId: this.selectedLabourId,
      selectedRouteId: this.selectedRouteId,
      route: this.route,
      tripDate: this.tripDate,
      vendorPickups: this.vendorPickups,
      deliveryStops: this.deliveryStops,
      nextPickupKey: this.nextPickupKey,
      nextDeliveryKey: this.nextDeliveryKey
    };
  }

  private restoreDraft(): void {
    if (typeof window === 'undefined') return;
    let stored: string | null;
    try {
      stored = window.sessionStorage.getItem(this.draftStorageKey);
    } catch {
      this.draftPersistenceEnabled = false;
      this.errorMessage = 'The saved trip form could not be accessed in this browser tab.';
      return;
    }
    if (!stored) return;

    let draft: unknown;
    try {
      draft = JSON.parse(stored);
    } catch {
      this.draftPersistenceEnabled = false;
      this.errorMessage = 'The saved trip form is invalid and was not restored. It remains in session storage.';
      return;
    }
    if (!isTripFormDraft(draft)) {
      this.draftPersistenceEnabled = false;
      this.errorMessage = 'The saved trip form has an invalid format and was not restored. It remains in session storage.';
      return;
    }

    if (!this.editTripId && draft.tripType && (draft.tripType === 'STANDARD' || this.openTripsEnabled)) {
      this.tripType = draft.tripType;
    }
    this.selectedSupervisorId = draft.selectedSupervisorId;
    this.selectedVehicleId = draft.selectedVehicleId;
    this.selectedDriverId = draft.selectedDriverId;
    this.selectedLabourId = draft.selectedLabourId ?? '';
    this.selectedRouteId = draft.selectedRouteId ?? '';
    this.route = draft.route;
    this.tripDate = draft.tripDate;
    this.vendorPickups = draft.vendorPickups.map((pickup) => {
      const form: VendorPickupForm = {
        ...pickup,
        lines: Array.isArray(pickup.lines) && pickup.lines.length ? pickup.lines : [],
        nextLineKey: typeof pickup.nextLineKey === 'number' ? pickup.nextLineKey : 1
      };
      if (!form.lines.length) {
        this.populateLinesFromKinds(form);
      } else {
        this.syncPickupKinds(form);
      }
      return form;
    });
    this.deliveryStops = draft.deliveryStops.map((stop) => {
      const form: VendorDeliveryForm = {
        ...stop,
        lines: Array.isArray(stop.lines) && stop.lines.length ? stop.lines : [],
        nextLineKey: typeof stop.nextLineKey === 'number' ? stop.nextLineKey : 1
      };
      if (!form.lines.length) {
        this.populateDeliveryLinesFromKinds(form);
      } else {
        this.syncDeliveryKinds(form);
      }
      return form;
    });
    this.nextPickupKey = Math.max(draft.nextPickupKey, ...draft.vendorPickups.map((pickup) => pickup.key + 1));
    this.nextDeliveryKey = Math.max(draft.nextDeliveryKey, ...draft.deliveryStops.map((stop) => stop.key + 1));
    this.lastPersistedDraft = stored;
  }

  recordId(record: TripRecord): string { return String(record['_demoId'] ?? ''); }

  get availableDrivers(): TripRecord[] {
    return this.drivers;
  }

  get availableSupervisors(): TripRecord[] {
    if (this.isOpenTrip) return this.supervisors;
    const activeTrips = (this.formOptions?.trips ?? []).filter((trip) => {
      const isCurrentTrip = !!this.editTripId && (
        String(trip['_demoId'] ?? '') === this.editTripId ||
        String(trip['tripId'] ?? '') === this.editTripId ||
        String(trip['tripNumber'] ?? '') === this.editTripId
      );
      if (isCurrentTrip) return false;
      const status = String(trip['status'] ?? '').toLowerCase();
      return status !== 'completed' && status !== 'deleted';
    });
    const assignedSupervisorIds = new Set(
      activeTrips.map((trip) => String(trip['supervisorId'] ?? '')).filter(Boolean)
    );
    return this.supervisors.filter((supervisor) => {
      const id = String(supervisor['_demoId'] ?? supervisor['id'] ?? '');
      return id === this.selectedSupervisorId || !assignedSupervisorIds.has(id);
    });
  }

  availableDeliveryVendors(stop: VendorDeliveryForm): TripRecord[] {
    const used = new Set(this.deliveryStops.filter((item) => item.key !== stop.key).map((item) => item.vendorDestinationId));
    return this.deliveryVendors
      .filter((item) => this.recordId(item) === stop.vendorDestinationId || !used.has(this.recordId(item)))
      .sort((a, b) => String(a['name'] ?? '').localeCompare(String(b['name'] ?? '')));
  }

  selectedDeliveryVendor(stop: VendorDeliveryForm): TripRecord | undefined {
    return this.deliveryVendors.find((item) => this.recordId(item) === stop.vendorDestinationId);
  }

  addDeliveryStop(): void {
    if (this.deliveryStops.length < this.deliveryVendors.length) {
      this.deliveryStops = [...this.deliveryStops, emptyDeliveryStop(this.nextDeliveryKey++, this.activeOrderTypes[0]?.id ?? null)];
    }
  }

  private orderTypeOptionsForRow(
    lines: PickupOrderLineForm[],
    currentLine: PickupOrderLineForm
  ): Array<{ id: number; name: string }> {
    const selectedElsewhere = new Set(
      lines
        .filter((other) => other.key !== currentLine.key && other.orderTypeId !== null)
        .map((other) => Number(other.orderTypeId))
    );
    const options = this.activeOrderTypes.filter(
      (ot) => ot.id === Number(currentLine.orderTypeId) || !selectedElsewhere.has(ot.id)
    );
    if (currentLine.orderTypeId !== null) {
      const selectedId = Number(currentLine.orderTypeId);
      if (!options.some((ot) => ot.id === selectedId)) {
        const mapped = this.orderTypesById.get(selectedId);
        if (mapped) {
          return [mapped, ...options];
        }
      }
    }
    return options;
  }

  availableDeliveryOrderTypes(stop: VendorDeliveryForm, line: PickupOrderLineForm): Array<{ id: number; name: string }> {
    return this.orderTypeOptionsForRow(stop.lines, line);
  }

  addDeliveryLine(stop: VendorDeliveryForm): void {
    if (stop.lines.length >= this.activeOrderTypes.length) return;
    const used = new Set(stop.lines.map((line) => line.orderTypeId).filter((id): id is number => id !== null));
    const nextType = this.activeOrderTypes.find((ot) => !used.has(ot.id))?.id ?? null;
    stop.lines = [...stop.lines, emptyPickupLine(stop.nextLineKey++, nextType)];
    this.syncDeliveryKinds(stop);
  }

  removeDeliveryLine(stop: VendorDeliveryForm, lineKey: number): void {
    if (stop.lines.length <= 1) return;
    stop.lines = stop.lines.filter((line) => line.key !== lineKey);
    this.syncDeliveryKinds(stop);
  }

  syncDeliveryKinds(stop: VendorDeliveryForm): void {
    stop.broilerQuantity = 0; stop.broilerWeight = 0; stop.broilerRate = 0;
    stop.cullsQuantity = 0; stop.cullsWeight = 0; stop.cullsRate = 0;
    stop.feedQuantity = 0; stop.feedWeight = 0; stop.feedRate = 0;
    const orderLines: NonNullable<VendorDeliveryInput['orderLines']> = [];
    for (const line of stop.lines) {
      if (line.orderTypeId === null) continue;
      const orderTypeName = this.resolveOrderTypeName(line.orderTypeId);
      const name = orderTypeName.trim().toLowerCase();
      const isBroiler = isBroilerOrderTypeName(name);
      if (name && !isBroiler) {
        line.weight = line.quantity;
      }
      if (isBroiler) {
        stop.broilerQuantity = line.quantity; stop.broilerWeight = line.weight; stop.broilerRate = line.rate;
      } else if (name.includes('cull')) {
        stop.cullsQuantity = line.quantity; stop.cullsWeight = line.weight; stop.cullsRate = line.rate;
      } else if (name.includes('feed')) {
        stop.feedQuantity = line.quantity; stop.feedWeight = line.weight; stop.feedRate = line.rate;
      }
      if ((line.quantity ?? 0) > 0 || (line.weight ?? 0) > 0) {
        orderLines.push({
          orderTypeId: line.orderTypeId,
          orderTypeName,
          quantity: line.quantity,
          weight: line.weight,
          rate: line.rate
        });
      }
    }
    stop.orderLines = orderLines;
  }

  private populateDeliveryLinesFromKinds(stop: VendorDeliveryForm): void {
    const lines: PickupOrderLineForm[] = [];
    let key = 1;
    const specs: Array<{ kind: 'broiler' | 'culls' | 'feed'; q: number | null; w: number | null; r: number | null }> = [
      { kind: 'broiler', q: stop.broilerQuantity, w: stop.broilerWeight, r: stop.broilerRate },
      { kind: 'culls', q: stop.cullsQuantity, w: stop.cullsWeight, r: stop.cullsRate },
      { kind: 'feed', q: stop.feedQuantity, w: stop.feedWeight, r: stop.feedRate }
    ];
    for (const s of specs) {
      if ((s.q ?? 0) > 0 || (s.w ?? 0) > 0 || (s.r ?? 0) > 0) {
        const matched = this.activeOrderTypes.find((ot) =>
          s.kind === 'broiler' ? isBroilerOrderTypeName(ot.name) : ot.name.trim().toLowerCase().includes(s.kind === 'culls' ? 'cull' : s.kind)
        );
        lines.push({ key: key++, orderTypeId: matched?.id ?? null, quantity: s.q, weight: s.w ?? null, rate: s.r });
      }
    }
    if (!lines.length) {
      lines.push(emptyPickupLine(key++, this.activeOrderTypes[0]?.id ?? null));
    }
    stop.lines = lines;
    stop.nextLineKey = key;
    this.syncDeliveryKinds(stop);
  }

  removeDeliveryStop(key: number): void {
    if (this.deliveryStops.length > 1) this.deliveryStops = this.deliveryStops.filter((item) => item.key !== key);
  }

  get deliveryStopError(): string {
    if (!this.deliveryStops.length) return 'Add at least one Vendor Destination.';
    const ids = this.deliveryStops.map((item) => item.vendorDestinationId);
    if (ids.some((id) => !id) || new Set(ids).size !== ids.length) return 'Select a different Vendor Destination for each stop.';
    for (const stop of this.deliveryStops) {
      const hasQty = stop.lines.some((l) => (l.quantity ?? 0) > 0);
      if (!hasQty) return 'Each vendor stop needs positive whole-number quantities, valid weights and rates.';
      const seenTypes = new Set<number>();
      for (const line of stop.lines) {
        const hasAnyValue = (line.quantity ?? 0) > 0 || (line.weight ?? 0) > 0 || (line.rate ?? 0) > 0;
        if (hasAnyValue && line.orderTypeId === null) return 'Select an order type for each vendor stop row.';
        if (line.orderTypeId !== null) {
          if (seenTypes.has(line.orderTypeId)) return 'Each order type may appear only once per vendor stop.';
          seenTypes.add(line.orderTypeId);
        }
        if (this.pickupLineQuantityError(line) || this.pickupLineWeightError(line) || this.pickupLineRateError(line) ||
          ((line.quantity ?? 0) > 0 && (line.weight ?? 0) <= 0) ||
          ((line.quantity ?? 0) === 0 && (line.weight ?? 0) > 0)) {
          return 'Each vendor stop needs positive whole-number quantities, valid weights and rates.';
        }
      }
    }
    return '';
  }

  private get isBookerOrSalesManager(): boolean {
    return ['Booker', 'Sales Manager'].includes(this.auth.currentUser?.role ?? '');
  }

  get openTripsEnabled(): boolean {
    return this.tenantConfig?.isFeatureEnabled('open_trips_enabled') ?? false;
  }

  get isOpenTrip(): boolean {
    return this.tripType === 'OPEN' && (this.openTripsEnabled || !!this.editTripId);
  }

  setTripType(type: 'STANDARD' | 'OPEN'): void {
    if (this.editTripId || this.saving || (type === 'OPEN' && !this.openTripsEnabled)) return;
    this.tripType = type;
  }

  get canViewPickupFinancials(): boolean {
    if (this.isOpenTrip && this.isBookerOrSalesManager) return true;
    return !['Booker', 'Supervisor'].includes(this.auth.currentUser?.role ?? '');
  }

  get canViewDestinationRates(): boolean {
    return this.auth.currentUser?.role === 'Organization Admin' || (this.isOpenTrip && this.isBookerOrSalesManager);
  }

  get canSave(): boolean {
    if (!this.editTripId && this.isBookerOrSalesManager) return true;
    return this.rolePermissions.can('trips', this.editTripId ? 'update' : 'create');
  }

  get selectedVehicle(): TripRecord | undefined {
    return this.vehicles.find((record) => String(record['_demoId'] ?? '') === this.selectedVehicleId);
  }

  get selectedBirdCapacity(): string | number | null {
    const vehicle = this.selectedVehicle;
    const birdCapacity = vehicle?.['birdCapacity'];
    const capacity = birdCapacity === undefined || birdCapacity === ''
      ? vehicle?.['capacityBirds']
      : birdCapacity;
    return capacity === undefined || capacity === '' ? null : capacity;
  }

  get summary(): ReturnType<typeof summarizeTrip> {
    return summarizeTrip({
      tripDate: this.tripDate,
      vehicleId: this.selectedVehicleId,
      driverId: this.selectedDriverId,
      labourId: this.selectedLabourId,
      route: this.route,
      vendorPickups: this.vendorPickups,
      vendorDeliveries: this.deliveryStops
    });
  }

  get capacityError(): string {
    const vehicle = this.selectedVehicle;
    if (this.selectedBirdCapacity === null) return '';
    const capacity = Number(this.selectedBirdCapacity);
    return Number.isFinite(capacity) && capacity >= 0 && this.summary.birds > capacity
      ? `Total birds exceed this vehicle's capacity of ${capacity}.`
      : '';
  }

  availableVendors(pickup: VendorPickupForm): TripRecord[] {
    const selectedElsewhere = new Set(this.vendorPickups
      .filter((other) => other.key !== pickup.key && other.vendorId)
      .map((other) => other.vendorId));
    return this.vendors
      .filter((vendor) => {
        const id = String(vendor['_demoId'] ?? '');
        return id === pickup.vendorId || !selectedElsewhere.has(id);
      })
      .sort((a, b) => String(a['name'] ?? '').localeCompare(String(b['name'] ?? '')));
  }

  addVendor(): void {
    if (this.vendorPickups.length < this.vendors.length) {
      this.vendorPickups = [...this.vendorPickups, emptyPickup(this.nextPickupKey++, this.activeOrderTypes[0]?.id ?? null)];
    }
  }

  availableOrderTypes(pickup: VendorPickupForm, line: PickupOrderLineForm): Array<{ id: number; name: string }> {
    return this.orderTypeOptionsForRow(pickup.lines, line);
  }

  addPickupLine(pickup: VendorPickupForm): void {
    if (pickup.lines.length >= this.activeOrderTypes.length) return;
    const used = new Set(pickup.lines.map((line) => line.orderTypeId).filter((id): id is number => id !== null));
    const nextType = this.activeOrderTypes.find((ot) => !used.has(ot.id))?.id ?? null;
    pickup.lines = [...pickup.lines, emptyPickupLine(pickup.nextLineKey++, nextType)];
    this.syncPickupKinds(pickup);
  }

  removePickupLine(pickup: VendorPickupForm, lineKey: number): void {
    if (pickup.lines.length <= 1) return;
    pickup.lines = pickup.lines.filter((line) => line.key !== lineKey);
    this.syncPickupKinds(pickup);
  }

  private resolveOrderTypeName(orderTypeId: number | null): string {
    if (orderTypeId === null) return '';
    const numericId = Number(orderTypeId);
    return this.activeOrderTypes.find((item) => Number(item.id) === numericId)?.name
      ?? this.orderTypesById.get(numericId)?.name
      ?? '';
  }

  isBroilerOrderTypeId(orderTypeId: number | null): boolean {
    return isBroilerOrderTypeName(this.resolveOrderTypeName(orderTypeId));
  }

  hasBroilerPickupLine(pickup: VendorPickupForm): boolean { return pickup.lines.some((line) => line.orderTypeId !== null && !this.usesQuantityAsWeightOrderTypeId(line.orderTypeId)); }
  hasBroilerDeliveryLine(stop: VendorDeliveryForm): boolean { return stop.lines.some((line) => line.orderTypeId !== null && !this.usesQuantityAsWeightOrderTypeId(line.orderTypeId)); }
  usesQuantityAsWeightOrderTypeId(orderTypeId: number | null): boolean {
    const name = this.resolveOrderTypeName(orderTypeId).trim().toLowerCase();
    return !!name && !isBroilerOrderTypeName(name);
  }

  syncPickupKinds(pickup: VendorPickupForm): void {
    pickup.broiler = { quantity: 0, weight: 0, rate: 0 };
    pickup.culls = { quantity: 0, weight: 0, rate: 0 };
    pickup.feed = { quantity: 0, weight: 0, rate: 0 };
    const orderLines: NonNullable<VendorPickupInput['orderLines']> = [];
    for (const line of pickup.lines) {
      if (line.orderTypeId === null) continue;
      const orderTypeName = this.resolveOrderTypeName(line.orderTypeId);
      const name = orderTypeName.trim().toLowerCase();
      const isBroiler = isBroilerOrderTypeName(name);
      if (name && !isBroiler) {
        line.weight = line.quantity;
      }
      const kind = isBroiler ? 'broiler' : name.includes('cull') ? 'culls' : name.includes('feed') ? 'feed' : null;
      if (kind) {
        pickup[kind] = {
          quantity: line.quantity,
          weight: line.weight,
          rate: line.rate
        };
      }
      if ((line.quantity ?? 0) > 0 || (line.weight ?? 0) > 0) {
        orderLines.push({
          orderTypeId: line.orderTypeId,
          orderTypeName,
          quantity: line.quantity,
          weight: line.weight,
          rate: line.rate
        });
      }
    }
    pickup.orderLines = orderLines;
  }

  private populateLinesFromKinds(pickup: VendorPickupForm): void {
    const lines: PickupOrderLineForm[] = [];
    let key = 1;
    for (const kind of ['broiler', 'culls', 'feed'] as const) {
      const line = pickup[kind];
      if ((line.quantity ?? 0) > 0 || (line.weight ?? 0) > 0 || (line.rate ?? 0) > 0) {
        const matched = this.activeOrderTypes.find((ot) =>
          kind === 'broiler' ? isBroilerOrderTypeName(ot.name) : ot.name.trim().toLowerCase().includes(kind === 'culls' ? 'cull' : kind)
        );
        lines.push({
          key: key++,
          orderTypeId: matched?.id ?? null,
          quantity: line.quantity,
          weight: line.weight ?? null,
          rate: line.rate
        });
      }
    }
    if (!lines.length) {
      lines.push(emptyPickupLine(key++, this.activeOrderTypes[0]?.id ?? null));
    }
    pickup.lines = lines;
    pickup.nextLineKey = key;
    this.syncPickupKinds(pickup);
  }

  pickupLineTotal(line: PickupOrderLineForm): number {
    const total = (line.weight ?? 0) * (line.rate ?? 0);
    if ((line.weight !== null && (line.weight ?? 0) < 0) || (line.rate !== null && line.rate < 0) || !Number.isFinite(total)) {
      return 0;
    }
    const rounded = Math.round(total * 100) / 100;
    return Number.isFinite(rounded) ? rounded : 0;
  }

  pickupLineQuantityError(line: PickupOrderLineForm): string {
    const quantity = line.quantity;
    if (quantity === null) return '';
    if (!Number.isFinite(quantity) || quantity < 0) return 'Enter a non-negative quantity.';
    if (!Number.isSafeInteger(quantity)) {
      return 'Order quantities must be safe whole numbers for the backend.';
    }
    return '';
  }

  pickupLineWeightError(line: PickupOrderLineForm): string {
    const weight = line.weight ?? null;
    if (weight === null) return '';
    if (!Number.isFinite(weight) || weight < 0) return 'Enter a non-negative weight.';
    const hundredths = weight * 100;
    return !Number.isFinite(hundredths) || Math.abs(hundredths - Math.round(hundredths)) > 1e-8
      ? 'Use no more than two decimal places.' : '';
  }

  pickupLineRateError(line: PickupOrderLineForm): string {
    const rate = line.rate;
    if (rate === null) return '';
    if (!Number.isFinite(rate) || rate < 0) return 'Enter a non-negative rate.';
    const cents = rate * 100;
    if (!Number.isFinite(cents) || Math.abs(cents - Math.round(cents)) > 1e-8) return 'Use no more than two decimal places.';
    return '';
  }

  removeVendor(key: number): void {
    if (this.vendorPickups.length > 1) {
      this.vendorPickups = this.vendorPickups.filter((pickup) => pickup.key !== key);
    }
  }


  lineTotal(pickup: VendorPickupForm, kind: PickupKind): number {
    const line = pickup[kind];
    const total = (line.weight ?? 0) * (line.rate ?? 0);
    if ((line.weight !== null && (line.weight ?? 0) < 0) || (line.rate !== null && line.rate < 0) || !Number.isFinite(total)) {
      return 0;
    }
    const rounded = Math.round(total * 100) / 100;
    return Number.isFinite(rounded) ? rounded : 0;
  }

  deliveryLineTotal(stop: VendorDeliveryForm, kind: 'broiler' | 'culls' | 'feed'): number {
    const weight = stop[`${kind}Weight`] ?? 0;
    const rate = stop[`${kind}Rate`] ?? 0;
    const total = weight * rate;
    return Number.isFinite(total) ? Math.round(total * 100) / 100 : 0;
  }

  deliveryStopTotal(stop: VendorDeliveryForm): number {
    const sum = stop.lines.reduce((acc, line) => acc + this.pickupLineTotal(line), 0);
    return Math.round(sum * 100) / 100;
  }

  get deliveryGrandTotal(): number {
    return Math.round(this.deliveryStops.reduce((sum, stop) => sum + this.deliveryStopTotal(stop), 0) * 100) / 100;
  }

  quantityError(pickup: VendorPickupForm, kind: PickupKind): string {
    const quantity = pickup[kind].quantity;
    if (quantity === null) return '';
    if (!Number.isFinite(quantity) || quantity < 0) return 'Enter a non-negative quantity.';
    if (!Number.isSafeInteger(quantity)) {
      return 'Order quantities must be safe whole numbers for the backend.';
    }
    return '';
  }

  rateError(pickup: VendorPickupForm, kind: PickupKind): string {
    const rate = pickup[kind].rate;
    if (rate === null) return '';
    if (!Number.isFinite(rate) || rate < 0) return 'Enter a non-negative rate.';
    const cents = rate * 100;
    if (!Number.isFinite(cents) || Math.abs(cents - Math.round(cents)) > 1e-8) return 'Use no more than two decimal places.';
    return '';
  }

  weightError(pickup: VendorPickupForm, kind: PickupKind): string {
    const weight = pickup[kind].weight ?? null;
    if (weight === null) return '';
    if (!Number.isFinite(weight) || weight < 0) return 'Enter a non-negative weight.';
    const hundredths = weight * 100;
    return !Number.isFinite(hundredths) || Math.abs(hundredths - Math.round(hundredths)) > 1e-8
      ? 'Use no more than two decimal places.' : '';
  }

  vendorError(pickup: VendorPickupForm): string {
    if (!pickup.vendorId) return this.submitted ? 'Select a vendor.' : '';
    if (this.vendorPickups.some((other) => other.key !== pickup.key && other.vendorId === pickup.vendorId)) {
      return 'Each vendor may appear only once per trip.';
    }
    const hasQuantity = pickup.lines
      .some((line) => line.quantity !== null && Number.isFinite(line.quantity) && line.quantity > 0);
    if (this.submitted && !hasQuantity) return 'Enter a positive pickup quantity for this vendor.';
    const seenTypes = new Set<number>();
    for (const line of pickup.lines) {
      const hasAnyValue = (line.quantity ?? 0) > 0 || (line.weight ?? 0) > 0 || (line.rate ?? 0) > 0;
      if ((this.submitted || hasAnyValue) && line.orderTypeId === null) {
        return 'Select an order type for each pickup row.';
      }
      if (line.orderTypeId !== null) {
        if (seenTypes.has(line.orderTypeId)) return 'Each order type may appear only once per supplier pickup.';
        seenTypes.add(line.orderTypeId);
      }
      const quantityError = this.pickupLineQuantityError(line);
      if (quantityError) return quantityError;
      const weightError = this.pickupLineWeightError(line);
      if (weightError) return weightError;
      if ((line.quantity ?? 0) > 0 && (line.weight ?? 0) <= 0) return 'Enter a positive weight in kilograms.';
      if ((line.quantity ?? 0) === 0 && (line.weight ?? 0) > 0) return 'Enter a quantity for the recorded weight.';
      const rateError = this.pickupLineRateError(line);
      if (rateError) return rateError;
    }
    return '';
  }

  get hasPickupError(): boolean {
    return this.vendorPickups.some((pickup) => this.vendorError(pickup) !== '');
  }

  get availableRouteOptions(): Array<{ id: number; name: string }> {
    const selectedId = Number(this.selectedRouteId);
    if (Number.isSafeInteger(selectedId) && selectedId > 0 && !this.activeRoutes.some((item) => item.id === selectedId)) {
      const inactiveSelected = this.allRoutes.find((item) => item.id === selectedId);
      if (inactiveSelected) {
        return [...this.activeRoutes, { id: inactiveSelected.id, name: `${inactiveSelected.name} (Inactive)` }]
          .sort((a, b) => a.name.localeCompare(b.name));
      }
    }
    return this.activeRoutes;
  }

  onRouteChange(routeId: string): void {
    this.selectedRouteId = routeId;
    if (routeId === '__legacy__') {
      this.route = this.legacyRouteName;
      return;
    }
    const matched = this.allRoutes.find((item) => String(item.id) === String(routeId));
    this.route = matched ? matched.name : '';
  }

  cancel(): void {
    void this.router.navigateByUrl('/people-logistics/trips');
  }

  async submitTrip(): Promise<void> {
    this.submitted = true;
    this.errorMessage = '';
    if (!this.canSave || this.saving) return;
    if (!this.formOptions) {
      this.errorMessage = 'Trip reference data is unavailable. Reload the page before saving.';
      return;
    }
    const hasSelectedRoute = this.selectedRouteId === '__legacy__'
      ? !!this.route.trim()
      : !!this.selectedRouteId.trim();
    const missingRequiredAssignments = !this.isOpenTrip && (
      !this.selectedVehicleId || !this.selectedDriverId || !this.selectedLabourId ||
      !hasSelectedRoute || !this.selectedSupervisorId
    );
    if (missingRequiredAssignments || this.route.trim().length > 120 ||
      !this.tripDate || !this.vendorPickups.length || this.hasPickupError || this.capacityError ||
      !this.feedUnit || this.deliveryStopError) {
      this.errorMessage = this.isOpenTrip
        ? 'Review the trip date, vendor destinations, and pickup details.'
        : 'Review the trip assignment, assigned supervisor, vendor destinations, and pickup details.';
      return;
    }
    if (!this.isOpenTrip && !this.availableSupervisors.some((s) => String(s['_demoId'] ?? s['id'] ?? '') === this.selectedSupervisorId)) {
      this.errorMessage = 'The selected supervisor is already assigned to an active trip.';
      return;
    }

    this.saving = true;
    try {
      const input = {
        tripType: (this.isOpenTrip ? 'OPEN' : 'STANDARD') as 'STANDARD' | 'OPEN',
        tripDate: this.tripDate,
        vehicleId: this.selectedVehicleId,
        driverId: this.selectedDriverId,
        labourId: this.selectedLabourId,
        routeId: this.selectedRouteId && this.selectedRouteId !== '__legacy__' ? this.selectedRouteId : undefined,
        route: this.route,
        vendorPickups: this.vendorPickups,
        supervisorId: this.selectedSupervisorId,
        vendorDeliveries: this.deliveryStops.map(({ key: _key, ...stop }) => stop),
      };
      const saved = this.editTripId
        ? await this.tripApi.updateTrip(this.editTripId, input, this.formOptions)
        : await this.tripApi.insertTrip(input, this.formOptions);
      if (typeof window !== 'undefined') window.sessionStorage.removeItem(this.draftStorageKey);
      const targetTripId = String(saved['_demoId'] ?? this.editTripId);
      const targetUrl = this.isOpenTrip && targetTripId
        ? `/people-logistics/trips/deliveries/${targetTripId}`
        : '/people-logistics/trips';
      await this.router.navigateByUrl(targetUrl, {
        state: {
          successMessage: this.editTripId
            ? 'Trip updated successfully.'
            : (this.isOpenTrip ? 'Open trip submitted and completed.' : 'Trip created successfully.')
        }
      });
    } catch (error) {
      this.errorMessage = error instanceof Error
        ? error.message
        : 'The trip could not be saved. Your entered details are still available; please try again.';
    } finally {
      this.saving = false;
    }
  }
}
