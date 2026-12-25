import { LoadingSkeletonComponent } from '../../../common/components/loading-skeleton/loading-skeleton.component';
import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, Optional } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TripRecord, TripVendorPickup } from '../../../common/models/trip.model';
import { TripApiService } from '../../../common/services/trip-api.service';
import { StatusPillPipe } from '../../../common/pipes/status-pill.pipe';
import { SessionAuthService } from '../../../common/services/session-auth.service';
import { RolePermissionService } from '../../../common/services/role-permission.service';
import { TenantConfigService } from '../../../common/services/tenant-config.service';
import { ToastService } from '../../../common/services/toast.service';

@Component({
  selector: 'app-trip-details',
  standalone: true,
  imports: [CommonModule, LoadingSkeletonComponent, RouterLink, StatusPillPipe],
  templateUrl: './trip-details.component.html',
  styleUrl: './trip-details.component.css'
})
export class TripDetailsComponent implements OnInit, OnDestroy {
  trip?: TripRecord;
  vendorPickups: TripVendorPickup[] = [];
  supplierReceipts: TripRecord[] = [];
  vendorDestinations: TripRecord[] = [];
  deliveryEntries: TripRecord[] = [];
  orderTypeNames = new Map<number, string>();
  loading = true;
  errorMessage = '';
  tripId = '';
  tripPdfModalOpen = false;
  tripPdfLoading = false;
  tripPdfError = '';
  tripPdfSafeUrl?: SafeResourceUrl;
  private tripPdfObjectUrl?: string;

  constructor(
    private readonly route: ActivatedRoute,
    private readonly tripService: TripApiService,
    private readonly auth: SessionAuthService,
    private readonly rolePermissions: RolePermissionService,
    @Optional() private readonly tenantConfig?: TenantConfigService,
    @Optional() private readonly sanitizer?: DomSanitizer,
    @Optional() private readonly toast?: ToastService
  ) {}

  ngOnDestroy(): void {
    if (this.tripPdfObjectUrl) {
      URL.revokeObjectURL(this.tripPdfObjectUrl);
      this.tripPdfObjectUrl = undefined;
    }
  }

  get canViewTripPdf(): boolean {
    return this.auth.currentUser?.role === 'Organization Admin'
      && !!this.tenantConfig?.isFeatureEnabled('trip_pdf_enabled');
  }

  get canOpenDeliveries(): boolean {
    return this.rolePermissions.canAccessRoute('deliveries');
  }

  private get isBookerOrSalesManager(): boolean {
    return ['Booker', 'Sales Manager'].includes(this.auth.currentUser?.role ?? '');
  }

  get isOpenTrip(): boolean {
    return String(this.trip?.['tripType'] ?? '').toUpperCase() === 'OPEN';
  }

  get canViewPickupFinancials(): boolean {
    if (this.isOpenTrip && this.isBookerOrSalesManager) return true;
    return !['Booker', 'Supervisor'].includes(this.auth.currentUser?.role ?? '');
  }

  get canViewDestinationRates(): boolean {
    return this.auth.currentUser?.role === 'Organization Admin' || (this.isOpenTrip && this.isBookerOrSalesManager);
  }

  async ngOnInit(): Promise<void> {
    const id = this.route.snapshot.paramMap.get('tripId') ?? '';
    this.tripId = id;
    if (!id) {
      this.errorMessage = 'A trip ID was not provided.';
      this.loading = false;
      return;
    }
    try {
      const details = await this.tripService.getDeliveryData(id, [], this.pendingVendorDeliveryIds(id));
      this.trip = details.trip;
      this.vendorPickups = details.supplierPickups;
      this.supplierReceipts = details.supplierReceipts;
      this.vendorDestinations = details.destinations;
      this.deliveryEntries = details.deliveries;
      this.orderTypeNames = new Map((details.orderTypes ?? []).map((ot) => [Number(ot.id), ot.name]));
    } catch (error) {
      this.errorMessage = error instanceof Error
        ? error.message
        : 'Trip details could not be loaded. Return to the Trips list and try again.';
    } finally {
      this.loading = false;
    }
  }

  private pendingVendorDeliveryIds(tripId: string): string[] {
    if (typeof window === 'undefined') return [];
    const stored = window.sessionStorage.getItem(`trip-delivery-vendor-deliveries:${tripId}`);
    if (!stored) return [];

    let parsed: unknown;
    try {
      parsed = JSON.parse(stored);
    } catch {
      throw new Error("Saved vendor delivery IDs could not be read. Clear this trip's pending delivery data and try again.");
    }
    if (!Array.isArray(parsed) || !parsed.every((id): id is string => typeof id === 'string' && /^\d+$/.test(id))) {
      throw new Error("Saved vendor delivery IDs are invalid. Clear this trip's pending delivery data and try again.");
    }
    return [...new Set(parsed)];
  }

  plannedSalesTotal(): number {
    return this.vendorDestinations.reduce((sum, destination) => sum + Number(destination['deliveryTotal'] ?? 0), 0);
  }

  actualSalesTotal(): number {
    return this.deliveryEntries.reduce((sum, entry) => sum + Number(entry['deliveryTotal'] ?? 0), 0);
  }

  actualQuantity(destination: TripRecord, kind: 'broiler' | 'culls' | 'feed'): number {
    const id = String(destination['vendorDestinationId'] ?? '');
    return this.deliveryEntries.filter((entry) => String(entry['vendorDestinationId'] ?? '') === id)
      .reduce((sum, entry) => sum + Number(entry[kind] ?? 0), 0);
  }

  actualWeight(destination: TripRecord, kind: 'broiler' | 'culls' | 'feed'): number {
    const id = String(destination['vendorDestinationId'] ?? '');
    return this.deliveryEntries.filter((entry) => String(entry['vendorDestinationId'] ?? '') === id)
      .reduce((sum, entry) => sum + Number(entry[`${kind}Weight`] ?? 0), 0);
  }

  actualLineSales(destination: TripRecord, kind: 'broiler' | 'culls' | 'feed'): number {
    const id = String(destination['vendorDestinationId'] ?? '');
    return this.deliveryEntries.filter((entry) => String(entry['vendorDestinationId'] ?? '') === id)
      .reduce((sum, entry) => sum + Number(entry[`${kind}Total`] ?? 0), 0);
  }

  actualLineRate(destination: TripRecord, kind: 'broiler' | 'culls' | 'feed'): number {
    const weight = this.actualWeight(destination, kind);
    return weight > 0 ? this.actualLineSales(destination, kind) / weight : 0;
  }

  actualPickup(vendorId: string): TripRecord | undefined {
    return this.supplierReceipts.find((receipt) => String(receipt['vendorId'] ?? '') === vendorId);
  }

  actualPickupValue(vendorId: string, kind: 'broiler' | 'culls' | 'feed', value: 'Quantity' | 'Weight' | 'Total'): number {
    return Number(this.actualPickup(vendorId)?.[`${kind}${value}`] ?? 0);
  }

  actualSupplierCostTotal(): number {
    return this.supplierReceipts.reduce((sum, receipt) => sum + Number(receipt['total'] ?? 0), 0);
  }

  grossProfit(): number {
    return this.actualSalesTotal() - this.actualSupplierCostTotal();
  }

  private parseOrderLines(raw: unknown): Array<{ orderTypeId: number; quantity: number; weight: number; rate: number; total: number }> {
    let parsed: unknown = raw;
    if (typeof raw === 'string') {
      try { parsed = JSON.parse(raw); } catch { return []; }
    }
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => {
        const record = item as Record<string, unknown>;
        const weight = Number(record['weight'] ?? 0);
        const rate = Number(record['rate'] ?? 0);
        return {
          orderTypeId: Number(record['orderTypeId']),
          quantity: Number(record['quantity'] ?? 0),
          weight,
          rate,
          total: Number(record['total'] ?? 0) || Math.round(weight * rate * 100) / 100
        };
      })
      .filter((line) => Number.isSafeInteger(line.orderTypeId) && line.orderTypeId > 0);
  }

  orderTypeName(orderTypeId: number): string {
    return this.orderTypeNames.get(Number(orderTypeId)) ?? `Order #${orderTypeId}`;
  }

  pickupRows(pickup: TripVendorPickup): Array<{ name: string; plannedQty: number; plannedWeight: number; actualQty: number; actualWeight: number; rate: number; plannedCost: number; actualCost: number }> {
    const receipt = this.actualPickup(pickup.vendorId);
    const actualByType = new Map(this.parseOrderLines(receipt?.['orderLines']).map((l) => [l.orderTypeId, l]));
    if (pickup.orderLines?.length) {
      return pickup.orderLines.map((line) => {
        const otId = Number(line.orderTypeId);
        const actual = actualByType.get(otId);
        const pWeight = Number(line.weight ?? 0);
        const pRate = Number(line.rate ?? 0);
        return {
          name: line.orderTypeName || this.orderTypeName(otId),
          plannedQty: Number(line.quantity ?? 0),
          plannedWeight: pWeight,
          actualQty: actual ? actual.quantity : 0,
          actualWeight: actual ? actual.weight : 0,
          rate: pRate,
          plannedCost: Math.round(pWeight * pRate * 100) / 100,
          actualCost: actual ? actual.total : 0
        };
      });
    }
    return (['broiler', 'culls', 'feed'] as const)
      .filter((kind) => pickup[kind].quantity > 0 || (pickup[kind].weight ?? 0) > 0)
      .map((kind) => ({
        name: kind === 'broiler' ? 'Broiler' : kind === 'culls' ? 'Culls' : `Feed (${this.trip?.['feedUnit'] ?? ''})`,
        plannedQty: Number(pickup[kind].quantity ?? 0),
        plannedWeight: Number(pickup[kind].weight ?? 0),
        actualQty: this.actualPickupValue(pickup.vendorId, kind, 'Quantity'),
        actualWeight: this.actualPickupValue(pickup.vendorId, kind, 'Weight'),
        rate: Number(pickup[kind].rate ?? 0),
        plannedCost: Number(pickup[kind].total ?? 0),
        actualCost: this.actualPickupValue(pickup.vendorId, kind, 'Total')
      }));
  }

  destinationRows(destination: TripRecord): Array<{ name: string; plannedQty: number; plannedWeight: number; actualQty: number; actualWeight: number; plannedRate: number; actualRate: number; plannedSales: number; actualSales: number }> {
    const destId = String(destination['vendorDestinationId'] ?? '');
    const entries = this.deliveryEntries.filter((entry) => String(entry['vendorDestinationId'] ?? '') === destId);
    const plannedLines = this.parseOrderLines(destination['orderLines']);
    if (plannedLines.length) {
      const actualByType = new Map<number, { quantity: number; weight: number; total: number }>();
      for (const entry of entries) {
        for (const l of this.parseOrderLines(entry['orderLines'])) {
          const curr = actualByType.get(l.orderTypeId) ?? { quantity: 0, weight: 0, total: 0 };
          curr.quantity += l.quantity;
          curr.weight += l.weight;
          curr.total += l.total;
          actualByType.set(l.orderTypeId, curr);
        }
      }
      return plannedLines.map((p) => {
        const actual = actualByType.get(p.orderTypeId) ?? { quantity: 0, weight: 0, total: 0 };
        return {
          name: this.orderTypeName(p.orderTypeId),
          plannedQty: p.quantity,
          plannedWeight: p.weight,
          actualQty: actual.quantity,
          actualWeight: actual.weight,
          plannedRate: p.rate,
          actualRate: actual.weight > 0 ? actual.total / actual.weight : 0,
          plannedSales: p.total,
          actualSales: actual.total
        };
      });
    }
    return ([
      { kind: 'broiler', name: 'Broiler', q: 'orderedBroiler', w: 'orderedBroilerWeight', r: 'broilerRate', t: 'broilerTotal' },
      { kind: 'culls', name: 'Culls', q: 'orderedCulls', w: 'orderedCullsWeight', r: 'cullsRate', t: 'cullsTotal' },
      { kind: 'feed', name: `Feed (${this.trip?.['feedUnit'] ?? ''})`, q: 'orderedFeed', w: 'orderedFeedWeight', r: 'feedRate', t: 'feedTotal' }
    ] as const)
      .filter((spec) => Number(destination[spec.q] ?? 0) > 0 || Number(destination[spec.w] ?? 0) > 0)
      .map((spec) => ({
        name: spec.name,
        plannedQty: Number(destination[spec.q] ?? 0),
        plannedWeight: Number(destination[spec.w] ?? 0),
        actualQty: this.actualQuantity(destination, spec.kind),
        actualWeight: this.actualWeight(destination, spec.kind),
        plannedRate: Number(destination[spec.r] ?? 0),
        actualRate: this.actualLineRate(destination, spec.kind),
        plannedSales: Number(destination[spec.t] ?? 0),
        actualSales: this.actualLineSales(destination, spec.kind)
      }));
  }

  actualPickupTotal(vendorId: string): number {
    return Number(this.actualPickup(vendorId)?.['total'] ?? 0);
  }

  async openTripPdf(): Promise<void> {
    if (!this.tripId || !this.canViewTripPdf || this.tripPdfLoading) return;
    if (this.actualSalesTotal() <= 0 || this.actualSupplierCostTotal() <= 0) {
      this.tripPdfError = 'Fill up the rates to fetch PDF.';
      this.toast?.error(this.tripPdfError);
      return;
    }
    this.tripPdfLoading = true;
    this.tripPdfError = '';
    try {
      const blob = await this.tripService.getTripPdfBlob(this.tripId);
      this.setTripPdfBlob(blob);
      this.tripPdfModalOpen = true;
    } catch (e) {
      const httpErr = e as { error?: { message?: string; detail?: string } };
      this.tripPdfError = httpErr?.error?.message || httpErr?.error?.detail || (e instanceof Error ? e.message : 'Unable to load trip PDF.');
      this.toast?.error(this.tripPdfError);
    } finally {
      this.tripPdfLoading = false;
    }
  }

  async regenerateTripPdf(): Promise<void> {
    if (!this.tripId || !this.canViewTripPdf || this.tripPdfLoading) return;
    if (this.actualSalesTotal() <= 0 || this.actualSupplierCostTotal() <= 0) {
      this.tripPdfError = 'Fill up the rates to fetch PDF.';
      this.toast?.error(this.tripPdfError);
      return;
    }
    this.tripPdfLoading = true;
    this.tripPdfError = '';
    try {
      const blob = await this.tripService.regenerateTripPdfBlob(this.tripId);
      this.setTripPdfBlob(blob);
      this.toast?.success('Trip PDF regenerated.');
    } catch (e) {
      const httpErr = e as { error?: { message?: string; detail?: string } };
      this.tripPdfError = httpErr?.error?.message || httpErr?.error?.detail || (e instanceof Error ? e.message : 'Unable to regenerate trip PDF.');
      this.toast?.error(this.tripPdfError);
    } finally {
      this.tripPdfLoading = false;
    }
  }

  openTripPdfInNewTab(): void {
    if (!this.tripPdfObjectUrl) return;
    window.open(this.tripPdfObjectUrl, '_blank', 'noopener');
  }

  closeTripPdfModal(): void {
    this.tripPdfModalOpen = false;
  }

  private setTripPdfBlob(blob: Blob): void {
    if (this.tripPdfObjectUrl) {
      URL.revokeObjectURL(this.tripPdfObjectUrl);
    }
    this.tripPdfObjectUrl = URL.createObjectURL(blob);
    this.tripPdfSafeUrl = this.sanitizer?.bypassSecurityTrustResourceUrl(`${this.tripPdfObjectUrl}#view=FitH`);
  }
}
