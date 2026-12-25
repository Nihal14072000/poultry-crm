import { LoadingSkeletonComponent } from '../../../common/components/loading-skeleton/loading-skeleton.component';
import { InfoPopoverComponent } from '../../../common/components/info-popover/info-popover.component';
import { CommonModule } from '@angular/common';
import { Component, HostListener, OnDestroy, OnInit, Optional } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { isBroilerOrderTypeName, TripRecord, TripVendorPickup, TRIP_WEIGHT_RECONCILIATION_TOLERANCE_KG } from '../../../common/models/trip.model';
import { TripService } from '../../../common/services/trip.service';
import { SessionAuthService } from '../../../common/services/session-auth.service';
import { RolePermissionService } from '../../../common/services/role-permission.service';
import { FinanceApiService, FinanceRecord, PaymentMethod, PaymentType } from '../../../common/services/finance-api.service';
import { StatusPillPipe } from '../../../common/pipes/status-pill.pipe';
import { TripApiService, DeliveryInvoiceRecord } from '../../../common/services/trip-api.service';
import { ExpenseApiService, ExpenseRecord } from '../../../common/services/expenses-api.service';
import { ToastService } from '../../../common/services/toast.service';
import { TenantConfigService } from '../../../common/services/tenant-config.service';

interface SupplierReceiptLine {
  orderTypeId: number;
  name: string;
  plannedQty: number;
  plannedWeight: number;
  plannedRate: number;
  plannedTotal: number;
  quantity: number | null;
  weight: number | null;
  rate: number | null;
}

interface DeliveryOrderLineForm {
  orderTypeId: number;
  name: string;
  quantity: number;
  weight: number;
  rate: number;
}

interface SupplierReceiptForm {
  vendorId: string; vendorName: string;
  broiler: number | null; broilerWeight: number | null; broilerRate: number | null;
  culls: number | null; cullsWeight: number | null; cullsRate: number | null;
  feed: number | null; feedWeight: number | null; feedRate: number | null; reason: string;
  lines: SupplierReceiptLine[];
}

@Component({
  selector: 'app-trip-deliveries', standalone: true, imports: [CommonModule, LoadingSkeletonComponent, InfoPopoverComponent, FormsModule, RouterLink, StatusPillPipe],
  templateUrl: './trip-deliveries.component.html', styleUrl: './trip-deliveries.component.css'
})
export class TripDeliveriesComponent implements OnInit, OnDestroy {
  tripPdfModalOpen = false;
  tripPdfLoading = false;
  tripPdfSafeUrl?: SafeResourceUrl;
  private tripPdfObjectUrl?: string;
  trips: TripRecord[] = [];
  tripsPage = 0;
  tripsTotalPages = 0;
  loadingMoreTrips = false;
  trip?: TripRecord;
  destinations: TripRecord[] = [];
  deliveries: TripRecord[] = [];
  supplierPickups: TripVendorPickup[] = [];
  supplierReceipts: TripRecord[] = [];
  supplierReceiptForms: SupplierReceiptForm[] = [];
  tripPayments: FinanceRecord[] = [];
  tripExpenses: ExpenseRecord[] = [];
  readonly expenseCategories = ['TRANSPORT', 'LOADING', 'FUEL', 'MARKET_FEE', 'OTHER'];
  expenseCategory = 'TRANSPORT';
  expenseAmount: number | null = null;
  expenseDate = new Date().toISOString().slice(0, 10);
  expenseNote = '';
  showExpenseForm = false;
  editingExpenseId = '';
  showAddStopForm = false;
  newStopVendorId = '';
  newStopBroilerQty = 0;
  newStopBroilerWeight = 0;
  newStopBroilerRate = 0;
  newStopCullsQty = 0;
  newStopCullsWeight = 0;
  newStopCullsRate = 0;
  newStopFeedQty = 0;
  newStopFeedWeight = 0;
  newStopFeedRate = 0;
  allSuppliers: TripRecord[] = [];
  allDeliveryVendors: TripRecord[] = [];
  private pendingSupplierPickupIds: Record<string, string> = {};
  private pendingVendorDeliveryIds: string[] = [];
  activePickupVendorId = '';
  loadedBroiler = 0;
  loadedCulls = 0;
  loadedBirdsCount = 0;
  mortalities: TripRecord[] = [];
  loading = true;
  saving = false;
  error = '';
  dateFilter = '';
  vehicleFilter = '';
  routeFilter = '';
  statusFilter = '';
  activeOrderId = '';
  expandedDestinationIds = new Set<string>();
  expandedDestinationTotal = false;
  editingDeliveryId = '';
  broiler = 0;
  broilerWeight = 0;
  broilerRate = 0;
  culls = 0;
  cullsWeight = 0;
  cullsRate = 0;
  feed = 0;
  feedWeight = 0;
  feedRate = 0;
  deliveryLines: DeliveryOrderLineForm[] = [];
  orderTypeNames = new Map<number, string>();
  remarks = '';
  reason = '';
  mortalityQuantity = 0;
  mortalityWeight = 0;
  mortalityRemarks = '';
  mortalityImageFile: File | null = null;
  mortalityImagePreviewUrl = '';
  activeMortalityImageUrl = '';
  showMortalityForm = false;
  editingMortalityId = '';
  paymentType: PaymentType = 'BUYER_RECEIPT';
  paymentPartyId = '';
  paymentAmount: number | null = null;
  paymentDate = new Date().toISOString().slice(0, 10);
  paymentMethod: PaymentMethod = 'UPI';
  paymentReference = '';
  deliveryBillNumber = '';
  tripInvoices: DeliveryInvoiceRecord[] = [];
  generatingInvoiceForId = '';
  deliveryInvoiceEnabled = false;
  groupedTripPaymentsEnabled = false;
  expandedPaymentGroupKeys = new Set<string>();
  inlineAddGroupKey = '';
  showViewBillsModal = false;
  activeInvoicePdfSafeUrl: SafeResourceUrl | null = null;
  activeInvoicePdfObjectUrl = '';
  activeInvoiceTitle = '';
  loadingInvoicePdf = false;
  activeInvoiceVendorDeliveryId = '';
  activeInvoiceDestination: TripRecord | null = null;
  activeInvoiceRecord: DeliveryInvoiceRecord | null = null;
  showPaymentForm = false;
  showQrCodeModal = false;
  editingPaymentId = '';

  constructor(private readonly service: TripService, private readonly finance: FinanceApiService, private readonly expensesApi: ExpenseApiService, private readonly tripApi: TripApiService, private readonly route: ActivatedRoute, private readonly router: Router, readonly auth: SessionAuthService, readonly rolePermissions: RolePermissionService, private readonly toast: ToastService, private readonly sanitizer: DomSanitizer, @Optional() private readonly tenantConfig?: TenantConfigService) {}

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

  async openTripPdf(): Promise<void> {
    if (!this.trip || !this.canViewTripPdf || this.tripPdfLoading) return;
    if (this.actualSalesTotal() <= 0 || this.actualSupplierCost() <= 0) {
      this.toast.error('Fill up the rates to fetch PDF.');
      return;
    }
    this.tripPdfLoading = true;
    try {
      const blob = await this.tripApi.getTripPdfBlob(this.id(this.trip));
      this.setTripPdfBlob(blob);
      this.tripPdfModalOpen = true;
    } catch (e) {
      this.toast.error(this.extractHttpErrorMessage(e, 'Unable to load trip PDF.'));
    } finally {
      this.tripPdfLoading = false;
    }
  }

  async regenerateTripPdf(): Promise<void> {
    if (!this.trip || !this.canViewTripPdf || this.tripPdfLoading) return;
    if (this.actualSalesTotal() <= 0 || this.actualSupplierCost() <= 0) {
      this.toast.error('Fill up the rates to fetch PDF.');
      return;
    }
    this.tripPdfLoading = true;
    try {
      const blob = await this.tripApi.regenerateTripPdfBlob(this.id(this.trip));
      this.setTripPdfBlob(blob);
      this.toast.success('Trip PDF regenerated.');
    } catch (e) {
      this.toast.error(this.extractHttpErrorMessage(e, 'Unable to regenerate trip PDF.'));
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
    this.tripPdfSafeUrl = this.sanitizer.bypassSecurityTrustResourceUrl(`${this.tripPdfObjectUrl}#view=FitH`);
  }

  private extractHttpErrorMessage(error: unknown, fallback: string): string {
    const httpErr = error as { error?: { message?: string; detail?: string } };
    return httpErr?.error?.message || httpErr?.error?.detail || (error instanceof Error ? error.message : fallback);
  }

  async ngOnInit(): Promise<void> {
    const state = this.router.getCurrentNavigation()?.extras.state as { successMessage?: string } | undefined;
    if (state?.successMessage) this.toast.success(state.successMessage);
    await this.load();
  }

  private async load(): Promise<void> {
    this.loading = true; this.error = '';
    try {
      const tripId = this.route.snapshot.paramMap.get('tripId');
      if (tripId) {
        this.readPendingSupplierPickups(tripId);
        this.readPendingVendorDeliveries(tripId);
        const [data, payments, suppliersDirectory, deliveryVendorsDirectory, tenantFeatures] = await Promise.all([
          this.service.getDeliveryData(tripId, this.pendingPickupIds(), this.pendingDeliveryIds()),
          this.finance.paymentsForTrip(tripId),
          this.tripApi.getBuyingParties(),
          this.tripApi.getSellingParties(),
          this.tripApi.getTenantFeatures().catch(() => ({} as Record<string, boolean>))
        ]);
        this.deliveryInvoiceEnabled = !!tenantFeatures['delivery_invoice_enabled'];
        this.groupedTripPaymentsEnabled = !!tenantFeatures['grouped_trip_payments_enabled'];
        const invoices = this.deliveryInvoiceEnabled
          ? await this.tripApi.getTripInvoices(tripId).catch(() => [])
          : [];
        this.trip = data.trip; this.destinations = data.destinations; this.deliveries = data.deliveries; this.mortalities = data.mortalities;
        this.supplierPickups = data.supplierPickups; this.supplierReceipts = data.supplierReceipts;
        this.orderTypeNames = new Map((data.orderTypes ?? []).map((ot) => [Number(ot.id), ot.name]));
        this.tripPayments = payments;
        this.tripExpenses = data.expenses;
        this.tripInvoices = invoices;
        this.allSuppliers = suppliersDirectory.filter((party) => this.isAvailablePaymentParty(party)) as TripRecord[];
        this.allDeliveryVendors = deliveryVendorsDirectory.filter((party) => this.isAvailablePaymentParty(party)) as TripRecord[];
        this.supplierReceiptForms = data.supplierPickups.map((pickup) => {
          const receipt = data.supplierReceipts.find((record) => String(record['vendorId'] ?? '') === pickup.vendorId);
          const actualLinesMap = new Map(
            this.parseOrderLines(receipt?.['orderLines']).map((l) => [Number(l.orderTypeId), l])
          );
          const lines: SupplierReceiptLine[] = (pickup.orderLines?.length)
            ? pickup.orderLines.map((plannedLine) => {
                const otId = Number(plannedLine.orderTypeId);
                const actualLine = actualLinesMap.get(otId);
                const pQty = this.number(plannedLine.quantity);
                const pWeight = this.number(plannedLine.weight);
                const pRate = this.number(plannedLine.rate);
                return {
                  orderTypeId: otId,
                  name: plannedLine.orderTypeName || this.orderTypeName(otId),
                  plannedQty: pQty,
                  plannedWeight: pWeight,
                  plannedRate: pRate,
                  plannedTotal: Math.round(pWeight * pRate * 100) / 100,
                  quantity: actualLine ? this.number(actualLine.quantity) : 0,
                  weight: actualLine ? this.number(actualLine.weight) : 0,
                  rate: actualLine ? this.number(actualLine.rate) : pRate
                };
              })
            : (['broiler', 'culls', 'feed'] as const)
                .filter((kind) => pickup[kind].quantity > 0 || (pickup[kind].weight ?? 0) > 0)
                .map((kind, idx) => ({
                  orderTypeId: -(idx + 1),
                  name: kind === 'broiler' ? 'Broiler' : kind === 'culls' ? 'Culls' : `Feed (${this.trip?.['feedUnit'] ?? ''})`,
                  plannedQty: this.number(pickup[kind].quantity),
                  plannedWeight: this.number(pickup[kind].weight),
                  plannedRate: this.number(pickup[kind].rate),
                  plannedTotal: this.number(pickup[kind].total),
                  quantity: receipt ? this.number(receipt[`${kind}Quantity`]) : 0,
                  weight: receipt ? this.number(receipt[`${kind}Weight`]) : 0,
                  rate: receipt ? this.number(receipt[`${kind}Rate`]) : this.number(pickup[kind].rate)
                }));
          return {
            vendorId: pickup.vendorId, vendorName: pickup.vendorName,
            broiler: receipt ? this.number(receipt['broilerQuantity']) : 0,
            broilerWeight: receipt ? this.number(receipt['broilerWeight']) : 0,
            broilerRate: receipt ? this.number(receipt['broilerRate']) : this.number(pickup.broiler.rate),
            culls: receipt ? this.number(receipt['cullsQuantity']) : 0,
            cullsWeight: receipt ? this.number(receipt['cullsWeight']) : 0,
            cullsRate: receipt ? this.number(receipt['cullsRate']) : this.number(pickup.culls.rate),
            feed: receipt ? this.number(receipt['feedQuantity']) : 0,
            feedWeight: receipt ? this.number(receipt['feedWeight']) : 0,
            feedRate: receipt ? this.number(receipt['feedRate']) : this.number(pickup.feed.rate),
            reason: String(receipt?.['reason'] ?? ''),
            lines
          };
        });
        this.loadedBroiler = data.loadedBroiler; this.loadedCulls = data.loadedCulls;
        this.loadedBirdsCount = data.loadedBirds;
      } else {
        await this.loadDeliveryTripsPage(0, true);
      }
    } catch (e) { this.error = e instanceof Error ? e.message : 'Trip delivery data could not be loaded.'; }
    finally { this.loading = false; }
  }

  @HostListener('window:scroll')
  onWindowScroll(): void {
    if (this.trip || this.loading || this.loadingMoreTrips || this.tripsPage + 1 >= this.tripsTotalPages) {
      return;
    }
    const threshold = 200;
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - threshold) {
      void this.loadDeliveryTripsPage(this.tripsPage + 1, false);
    }
  }

  async loadDeliveryTripsPage(targetPage: number, reset: boolean): Promise<void> {
    if (!reset) {
      this.loadingMoreTrips = true;
    }
    try {
      const result = await this.service.getDeliveryTripsPage(targetPage, 5);
      this.trips = reset ? result.items : [...this.trips, ...result.items];
      this.tripsPage = result.page;
      this.tripsTotalPages = result.totalPages;
    } catch (e) {
      this.error = e instanceof Error ? e.message : 'Trip delivery data could not be loaded.';
    } finally {
      this.loadingMoreTrips = false;
    }
  }

  get filteredTrips(): TripRecord[] {
    return this.trips.filter((trip) => (!this.dateFilter || trip['tripDate'] === this.dateFilter) &&
      (!this.vehicleFilter || String(trip['vehicleName'] ?? '').toLowerCase().includes(this.vehicleFilter.toLowerCase())) &&
      (!this.routeFilter || String(trip['route'] ?? '').toLowerCase().includes(this.routeFilter.toLowerCase())) &&
      (!this.statusFilter || String(trip['status'] ?? '') === this.statusFilter));
  }
  id(record: TripRecord): string { return String(record['_demoId'] ?? ''); }
  private pendingPickupIds(): string[] { return Object.values(this.pendingSupplierPickupIds); }
  private pendingDeliveryIds(): string[] { return this.pendingVendorDeliveryIds; }
  private pendingPickupStorageKey(tripId: string): string { return `trip-delivery-pickups:${tripId}`; }
  private pendingDeliveryStorageKey(tripId: string): string { return `trip-delivery-vendor-deliveries:${tripId}`; }
  private readPendingSupplierPickups(tripId: string): void {
    this.pendingSupplierPickupIds = {};
    if (typeof window === 'undefined') return;
    const stored = window.sessionStorage.getItem(this.pendingPickupStorageKey(tripId));
    if (!stored) return;
    let parsed: unknown;
    try { parsed = JSON.parse(stored); }
    catch { throw new Error("Saved supplier pickup IDs could not be read. Clear this trip's pending pickup data and try again."); }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw new Error("Saved supplier pickup IDs are invalid. Clear this trip's pending pickup data and try again.");
    }
    for (const [vendorId, pickupId] of Object.entries(parsed)) {
      if (!vendorId || typeof pickupId !== 'string' || !/^\d+$/.test(pickupId)) {
        throw new Error("Saved supplier pickup IDs are invalid. Clear this trip's pending pickup data and try again.");
      }
      this.pendingSupplierPickupIds[vendorId] = pickupId;
    }
  }
  private persistPendingSupplierPickups(tripId: string): void {
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem(this.pendingPickupStorageKey(tripId), JSON.stringify(this.pendingSupplierPickupIds));
    }
  }
  private clearPendingSupplierPickups(tripId: string): void {
    this.pendingSupplierPickupIds = {};
    if (typeof window !== 'undefined') window.sessionStorage.removeItem(this.pendingPickupStorageKey(tripId));
  }
  private readPendingVendorDeliveries(tripId: string): void {
    this.pendingVendorDeliveryIds = [];
    if (typeof window === 'undefined') return;
    const stored = window.sessionStorage.getItem(this.pendingDeliveryStorageKey(tripId));
    if (!stored) return;
    let parsed: unknown;
    try { parsed = JSON.parse(stored); }
    catch { throw new Error("Saved vendor delivery IDs could not be read. Clear this trip's pending delivery data and try again."); }
    if (!Array.isArray(parsed) || !parsed.every((id): id is string => typeof id === 'string' && /^\d+$/.test(id))) {
      throw new Error("Saved vendor delivery IDs are invalid. Clear this trip's pending delivery data and try again.");
    }
    this.pendingVendorDeliveryIds = [...new Set(parsed)];
  }
  private persistPendingVendorDeliveries(tripId: string): void {
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem(this.pendingDeliveryStorageKey(tripId), JSON.stringify(this.pendingVendorDeliveryIds));
    }
  }
  private clearPendingVendorDeliveries(tripId: string): void {
    this.pendingVendorDeliveryIds = [];
    if (typeof window !== 'undefined') window.sessionStorage.removeItem(this.pendingDeliveryStorageKey(tripId));
  }
  number(value: unknown): number { const parsed = Number(value ?? 0); return Number.isFinite(parsed) ? parsed : 0; }
  usesQuantityAsWeight(name: string | undefined): boolean {
    const normalized = String(name ?? '').trim().toLowerCase();
    return !!normalized && !isBroilerOrderTypeName(normalized);
  }
  syncLineWeight(line: { name: string; quantity: number | null; weight: number | null }): void {
    if (this.usesQuantityAsWeight(line.name)) {
      line.weight = line.quantity;
    }
  }
  get currentDestination(): TripRecord | undefined { return this.destinations.find((destination) => this.id(destination) === this.activeOrderId); }
  get canModifyDeliveries(): boolean {
    return this.rolePermissions.can('deliveries', 'update') || this.rolePermissions.can('deliveries', 'transition');
  }
  get canEnterDelivery(): boolean {
    const status = String(this.trip?.['status'] ?? '');
    const role = this.auth.currentUser?.role;
    return this.canModifyDeliveries && (
      ['In transit', 'Delivery in progress'].includes(status) ||
      (status === 'Pending reconciliation' && role !== 'Supervisor')
    );
  }
  get canStartTrip(): boolean {
    return this.rolePermissions.can('deliveries', 'transition') && String(this.trip?.['status'] ?? '') === 'Assigned';
  }
  get canReopenTrip(): boolean {
    const role = this.auth.currentUser?.role ?? '';
    return ['Organization Admin', 'Booker', 'Sales Manager'].includes(role) &&
      this.canUpdateTrip &&
      ['Completed', 'Pending reconciliation'].includes(String(this.trip?.['status'] ?? ''));
  }
  get canUpdateTrip(): boolean { return this.rolePermissions.can('trips', 'update'); }
  get canAddVendorStop(): boolean {
    return this.rolePermissions.can('deliveries', 'update');
  }
  get availableStopVendors(): TripRecord[] {
    const existingIds = new Set(this.destinations.map((d) => String(d['vendorId'] ?? d['_demoId'] ?? '')));
    return this.allDeliveryVendors
      .filter((v) => !existingIds.has(String(v['_demoId'] ?? '')))
      .sort((a, b) => String(a['name'] ?? '').localeCompare(String(b['name'] ?? ''), undefined, { sensitivity: 'base' }));
  }
  toggleAddStopForm(): void {
    this.showAddStopForm = !this.showAddStopForm;
    this.error = '';
    if (this.showAddStopForm) {
      this.newStopVendorId = '';
      this.newStopBroilerQty = 0; this.newStopBroilerWeight = 0; this.newStopBroilerRate = 0;
      this.newStopCullsQty = 0; this.newStopCullsWeight = 0; this.newStopCullsRate = 0;
      this.newStopFeedQty = 0; this.newStopFeedWeight = 0; this.newStopFeedRate = 0;
    }
  }
  newStopPlannedTotal(): number {
    return this.number(this.newStopBroilerWeight) * this.number(this.newStopBroilerRate)
      + this.number(this.newStopCullsQty) * this.number(this.newStopCullsRate)
      + this.number(this.newStopFeedQty) * this.number(this.newStopFeedRate);
  }
  async saveNewStop(): Promise<void> {
    if (!this.trip || !this.canAddVendorStop) return;
    const vendor = this.allDeliveryVendors.find((v) => String(v['_demoId'] ?? '') === this.newStopVendorId);
    if (!vendor) { this.error = 'Select a delivery vendor.'; return; }
    this.saving = true; this.error = '';
    try {
      const tripId = this.id(this.trip);
      const deliveryId = await this.tripApi.addVendorStop(tripId, vendor, {
        broilerQuantity: this.number(this.newStopBroilerQty),
        broilerWeight: this.number(this.newStopBroilerWeight),
        broilerRate: this.number(this.newStopBroilerRate),
        cullsQuantity: this.number(this.newStopCullsQty),
        cullsWeight: this.number(this.newStopCullsQty),
        cullsRate: this.number(this.newStopCullsRate),
        feedQuantity: this.number(this.newStopFeedQty),
        feedWeight: this.number(this.newStopFeedQty),
        feedRate: this.number(this.newStopFeedRate)
      });
      if (deliveryId && !this.pendingVendorDeliveryIds.includes(deliveryId)) {
        this.pendingVendorDeliveryIds.push(deliveryId);
        this.persistPendingVendorDeliveries(tripId);
      }
      await this.tripApi.updateTripStatus(tripId, 'Pending reconciliation');
      this.showAddStopForm = false;
      this.toast.success('Vendor stop added. Trip submitted for reconciliation and admin approval.');
      await this.load();
    } catch (e) {
      this.error = e instanceof Error ? e.message : 'Vendor stop could not be added.';
    } finally { this.saving = false; }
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
  get canViewHeaderSales(): boolean {
    return ['Organization Admin', 'Supervisor'].includes(this.auth.currentUser?.role ?? '') ||
      (this.isOpenTrip && this.isBookerOrSalesManager);
  }
  get canViewActualSales(): boolean {
    return ['Organization Admin', 'Supervisor', 'Labour'].includes(this.auth.currentUser?.role ?? '') ||
      (this.isOpenTrip && this.isBookerOrSalesManager);
  }
  get canViewDestinationRates(): boolean {
    return this.auth.currentUser?.role === 'Organization Admin' ||
      (this.isOpenTrip && this.isBookerOrSalesManager);
  }
  get canEditActualRates(): boolean {
    return this.auth.currentUser?.role === 'Organization Admin';
  }
  get canEditActualDelivery(): boolean {
    return this.rolePermissions.can('deliveries', 'update');
  }
  get canEditActualDeliveryRates(): boolean {
    return this.auth.currentUser?.role === 'Organization Admin' && this.rolePermissions.can('deliveries', 'update');
  }
  get canDeleteOrderRecords(): boolean {
    return this.auth.currentUser?.role === 'Organization Admin' && this.rolePermissions.can('deliveries', 'update');
  }
  get canEditSupplierPickup(): boolean {
    if (!this.canModifyDeliveries) return false;
    if (String(this.trip?.['status'] ?? '') !== 'Completed') return true;
    const role = this.auth.currentUser?.role;
    return (role === 'Organization Admin' && this.canUpdateTrip) ||
      (role === 'Supervisor' && this.rolePermissions.can('deliveries', 'update'));
  }
  get paymentParties(): { id: string; name: string }[] {
    const parties = this.paymentType === 'BUYER_RECEIPT'
      ? this.allDeliveryVendors.map((party) => ({
        id: `SELLING:${this.directoryPartyId(party)}`,
        name: String(party['name'] ?? party['vendorName'] ?? 'Unnamed vendor')
      })).filter((party) => party.id !== 'SELLING:')
      : this.allSuppliers.map((party) => ({
        id: `BUYING:${this.directoryPartyId(party)}`,
        name: String(party['name'] ?? party['vendorName'] ?? 'Unnamed supplier')
      })).filter((party) => party.id !== 'BUYING:');
    return parties.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  }
  private directoryPartyId(party: TripRecord): string {
    return String(party['_demoId'] ?? party['id'] ?? party['vendorId'] ?? party['supplierId'] ?? party['vendorDestinationId'] ?? '');
  }
  private isAvailablePaymentParty(party: Record<string, unknown>): boolean {
    const status = String(party['status'] ?? '').trim().toLowerCase();
    return party['isDeleted'] !== true && party['isActive'] !== false &&
      (!status || status === 'active');
  }
  private paymentPartyRole(payment: FinanceRecord): 'BUYING' | 'SELLING' {
    if (payment['partyRole'] === 'BUYING' || payment['buyingPartyId'] != null) return 'BUYING';
    if (payment['partyRole'] === 'SELLING' || payment['sellingPartyId'] != null) return 'SELLING';
    return payment['paymentType'] === 'SELLER_PAYOUT' ? 'BUYING' : 'SELLING';
  }
  paymentPartyName(payment: FinanceRecord): string {
    const partyId = String(payment['partyId'] ?? payment['buyingPartyId'] ?? payment['sellingPartyId'] ?? '');
    const partyRole = this.paymentPartyRole(payment);
    const directory = partyRole === 'BUYING' ? this.allSuppliers : this.allDeliveryVendors;
    const tripParties = partyRole === 'BUYING' ? this.supplierPickups : this.destinations;
    const directoryName = directory.find((party) => this.directoryPartyId(party) === partyId)?.['name'];
    const tripName = partyRole === 'BUYING'
      ? (tripParties as TripVendorPickup[]).find((party) => party.vendorId === partyId)?.vendorName
      : (tripParties as TripRecord[]).find((party) => String(party['vendorDestinationId'] ?? '') === partyId)?.['vendorName'];
    return String(directoryName ?? tripName ?? payment['partyName'] ?? payment['buyingPartyName'] ?? payment['sellingPartyName'] ?? partyId ?? '—');
  }
  togglePaymentForm(): void {
    if (this.showPaymentForm || this.editingPaymentId) this.cancelPaymentEdit();
    else this.showPaymentForm = true;
  }
  toggleExpenseForm(): void {
    if (this.showExpenseForm) this.cancelExpenseEdit();
    else this.showExpenseForm = true;
  }
  editExpense(expense: ExpenseRecord): void {
    this.editingExpenseId = String(expense['id'] ?? '');
    if (!this.editingExpenseId) return;
    this.expenseCategory = String(expense['category'] ?? 'OTHER');
    this.expenseAmount = this.number(expense['amount']);
    this.expenseDate = String(expense['expenseDate'] ?? '').slice(0, 10);
    this.expenseNote = String(expense['note'] ?? '');
    this.showExpenseForm = true;
  }
  cancelExpenseEdit(): void {
    this.editingExpenseId = '';
    this.expenseCategory = 'TRANSPORT';
    this.expenseAmount = null;
    this.expenseDate = new Date().toISOString().slice(0, 10);
    this.expenseNote = '';
    this.showExpenseForm = false;
  }
  expenseCategoryLabel(category: unknown): string {
    return String(category ?? '').replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
  }
  totalTripExpenses(): number {
    return this.tripExpenses
      .filter((expense) => expense['isDeleted'] !== true && expense['isActive'] !== false)
      .reduce((sum, expense) => sum + this.number(expense['amount']), 0);
  }
  private async refreshTripExpenses(): Promise<void> {
    if (!this.trip) return;
    this.tripExpenses = await this.expensesApi.expensesForTrip(this.id(this.trip));
  }
  async saveExpense(): Promise<void> {
    if (!this.trip || this.saving) return;
    const amount = Number(this.expenseAmount);
    if (!this.expenseCategory.trim() || !Number.isFinite(amount) || amount <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(this.expenseDate)) {
      this.error = 'Select an expense category, enter a positive amount, and choose a valid date.';
      return;
    }
    this.saving = true; this.error = '';
    try {
      const editing = !!this.editingExpenseId;
      const existing = this.tripExpenses.find((expense) => String(expense['id'] ?? '') === this.editingExpenseId);
      const input: ExpenseRecord = {
        ...(existing ?? {}),
        ...(editing ? { id: Number(this.editingExpenseId) } : {}),
        tripId: Number(this.id(this.trip)),
        category: this.expenseCategory.trim(),
        amount: Math.round(amount * 100) / 100,
        expenseDate: this.expenseDate,
        note: this.expenseNote.trim(),
        isActive: existing?.['isActive'] ?? true,
        isDeleted: false
      };
      if (editing) await this.expensesApi.updateExpense(this.editingExpenseId, input);
      else await this.expensesApi.createExpense(input);
      this.cancelExpenseEdit();
      this.toast.success(editing ? 'Trip expense updated successfully.' : 'Trip expense added successfully.');
      try {
        await this.refreshTripExpenses();
      } catch (refreshError) {
        this.toast.warning(`Expense was saved, but the list could not be refreshed: ${refreshError instanceof Error ? refreshError.message : 'Unknown error.'}`);
      }
    } catch (e) { this.toast.error(e instanceof Error ? e.message : 'Expense could not be saved.'); }
    finally { this.saving = false; }
  }
  async deleteExpense(expense: ExpenseRecord): Promise<void> {
    const expenseId = String(expense['id'] ?? '');
    if (!expenseId || this.saving || expense['isDeleted'] === true) return;
    if (!window.confirm('Delete this expense?')) return;
    this.saving = true; this.error = '';
    try {
      await this.expensesApi.deleteExpense(expenseId);
      if (this.editingExpenseId === expenseId) this.cancelExpenseEdit();
      this.toast.success('Trip expense deleted successfully.');
      try {
        await this.refreshTripExpenses();
      } catch (refreshError) {
        this.toast.warning(`Expense was deleted, but the list could not be refreshed: ${refreshError instanceof Error ? refreshError.message : 'Unknown error.'}`);
      }
    } catch (e) { this.toast.error(e instanceof Error ? e.message : 'Expense could not be deleted.'); }
    finally { this.saving = false; }
  }
  toggleMortalityForm(): void {
    if (this.showMortalityForm) this.cancelMortalityEdit();
    else this.showMortalityForm = true;
  }
  editPayment(payment: FinanceRecord): void {
    this.editingPaymentId = String(payment['id'] ?? payment['paymentId'] ?? '');
    if (!this.editingPaymentId) return;
    this.paymentType = payment['paymentType'] === 'SELLER_PAYOUT' ? 'SELLER_PAYOUT' : 'BUYER_RECEIPT';
    const partyRole = this.paymentPartyRole(payment);
    this.paymentPartyId = `${partyRole}:${String(payment['partyId'] ?? payment['buyingPartyId'] ?? payment['sellingPartyId'] ?? '')}`;
    this.paymentAmount = this.number(payment['amount']);
    this.paymentDate = String(payment['paymentDate'] ?? '').slice(0, 10);
    this.paymentMethod = payment['paymentMethod'] as PaymentMethod;
    this.paymentReference = String(payment['reference'] ?? payment['externalReference'] ?? '');
    this.showPaymentForm = false;
  }
  paymentId(payment: FinanceRecord): string {
    return String(payment['id'] ?? payment['paymentId'] ?? '');
  }
  get groupedTripPayments(): Array<{
    key: string;
    paymentType: PaymentType;
    partyIdKey: string;
    partyName: string;
    totalAmount: number;
    methodSummary: string;
    items: FinanceRecord[];
  }> {
    const groups = new Map<string, {
      key: string;
      paymentType: PaymentType;
      partyIdKey: string;
      partyName: string;
      totalAmount: number;
      methods: Set<string>;
      items: FinanceRecord[];
    }>();
    for (const payment of this.tripPayments) {
      const pType: PaymentType = payment['paymentType'] === 'SELLER_PAYOUT' ? 'SELLER_PAYOUT' : 'BUYER_RECEIPT';
      const role = this.paymentPartyRole(payment);
      const rawPartyId = String(payment['partyId'] ?? payment['buyingPartyId'] ?? payment['sellingPartyId'] ?? '');
      const partyIdKey = `${role}:${rawPartyId}`;
      const key = `${pType}|${partyIdKey}`;
      let group = groups.get(key);
      if (!group) {
        group = {
          key,
          paymentType: pType,
          partyIdKey,
          partyName: this.paymentPartyName(payment),
          totalAmount: 0,
          methods: new Set<string>(),
          items: []
        };
        groups.set(key, group);
      }
      group.items.push(payment);
      if (payment['isDeleted'] !== true) {
        group.totalAmount += this.number(payment['amount']);
        const method = String(payment['paymentMethod'] ?? '').trim();
        if (method) group.methods.add(method === 'UPI' ? 'PhonePe / UPI' : method === 'CASH' ? 'Cash' : method.replace('_', ' '));
      }
    }
    return Array.from(groups.values()).map((g) => ({
      key: g.key,
      paymentType: g.paymentType,
      partyIdKey: g.partyIdKey,
      partyName: g.partyName,
      totalAmount: Math.round(g.totalAmount * 100) / 100,
      methodSummary: `${Array.from(g.methods).join(', ') || '—'} (${g.items.length})`,
      items: g.items
    }));
  }
  isPaymentGroupExpanded(key: string): boolean {
    return this.expandedPaymentGroupKeys.has(key) ||
      this.groupedTripPayments.some((g) => g.key === key && g.items.some((item) => this.paymentId(item) === this.editingPaymentId));
  }
  togglePaymentGroup(key: string): void {
    if (this.expandedPaymentGroupKeys.has(key)) this.expandedPaymentGroupKeys.delete(key);
    else this.expandedPaymentGroupKeys.add(key);
  }
  addMorePaymentForGroup(group: { key: string; paymentType: PaymentType; partyIdKey: string }): void {
    this.editingPaymentId = '';
    this.showPaymentForm = false;
    this.inlineAddGroupKey = group.key;
    this.paymentType = group.paymentType;
    this.paymentPartyId = group.partyIdKey;
    this.paymentAmount = null;
    this.paymentDate = new Date().toISOString().slice(0, 10);
    this.paymentMethod = 'UPI';
    this.paymentReference = '';
  }
  cancelInlineAddGroup(): void {
    this.inlineAddGroupKey = '';
    this.cancelPaymentEdit();
  }
  cancelPaymentEdit(): void {
    this.editingPaymentId = '';
    this.paymentPartyId = '';
    this.paymentAmount = null;
    this.paymentDate = new Date().toISOString().slice(0, 10);
    this.paymentMethod = 'UPI';
    this.paymentReference = '';
    this.showPaymentForm = false;
  }
  editMortality(record: TripRecord): void {
    this.editingMortalityId = this.id(record);
    if (!this.editingMortalityId) return;
    this.mortalityQuantity = this.number(record['quantity']);
    this.mortalityWeight = this.number(record['weight']);
    this.mortalityRemarks = String(record['remarks'] ?? '');
    this.showMortalityForm = true;
  }
  cancelMortalityEdit(): void {
    this.editingMortalityId = '';
    this.mortalityQuantity = 0;
    this.mortalityWeight = 0;
    this.mortalityRemarks = '';
    this.mortalityImageFile = null;
    if (this.mortalityImagePreviewUrl) {
      URL.revokeObjectURL(this.mortalityImagePreviewUrl);
      this.mortalityImagePreviewUrl = '';
    }
    this.showMortalityForm = false;
  }

  onMortalityImageSelected(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0] ?? null;
    if (this.mortalityImagePreviewUrl) {
      URL.revokeObjectURL(this.mortalityImagePreviewUrl);
      this.mortalityImagePreviewUrl = '';
    }
    this.mortalityImageFile = file;
    if (file) {
      this.mortalityImagePreviewUrl = URL.createObjectURL(file);
    }
  }

  async openMortalityImage(record: TripRecord): Promise<void> {
    const mortalityId = this.id(record);
    if (!mortalityId) return;
    try {
      const blob = await this.service.getMortalityImageBlob(mortalityId);
      if (this.activeMortalityImageUrl) {
        URL.revokeObjectURL(this.activeMortalityImageUrl);
      }
      this.activeMortalityImageUrl = URL.createObjectURL(blob);
    } catch (e) {
      this.toast.error(e instanceof Error ? e.message : 'Mortality image could not be loaded.');
    }
  }

  closeMortalityImageModal(): void {
    if (this.activeMortalityImageUrl) {
      URL.revokeObjectURL(this.activeMortalityImageUrl);
      this.activeMortalityImageUrl = '';
    }
  }
  changePaymentType(): void { this.paymentPartyId = ''; }
  entrySales(): number {
    if (this.deliveryLines.length) {
      return this.deliveryLines.reduce(
        (sum, line) => sum + this.number(line.weight) * this.number(line.rate), 0
      );
    }
    return this.number(this.broilerWeight) * this.number(this.broilerRate) +
      this.number(this.cullsWeight) * this.number(this.cullsRate) +
      this.number(this.feedWeight) * this.number(this.feedRate);
  }
  get hasReconciliationMismatch(): boolean { return this.unreconciled() !== 0; }
  get hasPlannedDeliveryExcess(): boolean {
    return this.destinations.some((destination) => {
      const id = this.id(destination);
      const plannedQuantity = this.number(destination['orderedBroiler']) + this.number(destination['orderedCulls']);
      const deliveredQuantity = this.delivered(id, 'broiler') + this.delivered(id, 'culls');
      const plannedFeed = this.number(destination['orderedFeed']);
      const deliveredFeed = this.delivered(id, 'feed');
      const plannedWeight = this.number(destination['orderedBroilerWeight']) +
        this.number(destination['orderedCullsWeight']) + this.number(destination['orderedFeedWeight']);
      const deliveredWeight = this.deliveredWeight(id, 'broiler') +
        this.deliveredWeight(id, 'culls') + this.deliveredWeight(id, 'feed');
      const hasPlannedQuantity = destination['orderedBroiler'] != null || destination['orderedCulls'] != null;
      const hasPlannedFeed = destination['orderedFeed'] != null;
      const hasPlannedWeight = destination['orderedBroilerWeight'] != null ||
        destination['orderedCullsWeight'] != null || destination['orderedFeedWeight'] != null;
      return (hasPlannedQuantity && deliveredQuantity > plannedQuantity) ||
        (hasPlannedFeed && deliveredFeed > plannedFeed) ||
        (hasPlannedWeight && deliveredWeight > plannedWeight);
    });
  }
  readonly weightToleranceKg = TRIP_WEIGHT_RECONCILIATION_TOLERANCE_KG;
  get hasWeightReconciliationMismatch(): boolean {
    const allDestinationsDelivered = this.destinations.length > 0 && this.destinations.every((destination) =>
      this.deliveries.some((delivery) => String(delivery['vendorDestinationId'] ?? '') === String(destination['vendorDestinationId'] ?? ''))
    );
    return this.supplierReceipts.length > 0 && allDestinationsDelivered &&
      this.weightReconciliationDifference() > this.weightToleranceKg;
  }
  private isCullsMortality(record: TripRecord): boolean {
    const note = String(record['remarks'] ?? record['reason'] ?? '').trim().toLowerCase();
    return /\bculls?\b|\d+culls?/i.test(note);
  }
  totalMortalityWeight(): number {
    return this.mortalities.reduce((sum, record) => {
      if (this.isCullsMortality(record)) return sum;
      return sum + this.number(record['weight']);
    }, 0);
  }
  weightReconciliationDifference(): number {
    if (!this.supplierReceipts.length || !this.deliveries.length) return 0;
    return Math.round(Math.abs(
      this.totalActualSupplierBroilerWeight() - this.totalActualVendorDeliveryBroilerWeight() - this.totalMortalityWeight()
    ) * 100) / 100;
  }
  get hasMissingDestinationDeliveries(): boolean {
    return this.destinations.some((destination) => !this.entries(this.id(destination)).length);
  }
  firstBillNumber(destination: TripRecord): string {
    return String(this.entries(this.id(destination))[0]?.['billNumber'] ?? '').trim();
  }

  get billNumberSortedDestinations(): TripRecord[] {
    return [...this.destinations].sort((a, b) => {
      const billA = String(this.entries(this.id(a))[0]?.['billNumber'] ?? '').trim();
      const billB = String(this.entries(this.id(b))[0]?.['billNumber'] ?? '').trim();
      if (!billA) return billB ? 1 : 0;
      if (!billB) return -1;
      return billA.localeCompare(billB, undefined, { numeric: true, sensitivity: 'base' });
    });
  }
  entries(destinationId: string): TripRecord[] { return this.deliveries.filter((item) => String(item['vendorDestinationId']) === destinationId); }
  delivered(destinationId: string, kind: 'broiler' | 'culls' | 'feed'): number { return this.entries(destinationId).reduce((sum, item) => sum + Number(item[kind] ?? 0), 0); }
  deliveredWeight(destinationId: string, kind: 'broiler' | 'culls' | 'feed'): number { return this.entries(destinationId).reduce((sum, item) => sum + Number(item[`${kind}Weight`] ?? 0), 0); }
  deliveryRevenue(destinationId: string): number { return this.entries(destinationId).reduce((sum, item) => sum + Number(item['deliveryTotal'] ?? 0), 0); }
  destinationProposedActualAmount(destination: TripRecord): number {
    const destinationId = this.id(destination);
    return (this.deliveredWeight(destinationId, 'broiler') * this.number(destination['broilerRate'])) +
      (this.deliveredWeight(destinationId, 'culls') * this.number(destination['cullsRate'])) +
      (this.deliveredWeight(destinationId, 'feed') * this.number(destination['feedRate']));
  }
  deliveryLineSales(destinationId: string, kind: 'broiler' | 'culls' | 'feed'): number {
    return this.entries(destinationId).reduce((sum, item) => sum + this.number(item[`${kind}Total`]), 0);
  }
  deliveryLineRate(destinationId: string, kind: 'broiler' | 'culls' | 'feed'): number {
    const weight = this.deliveredWeight(destinationId, kind);
    return weight > 0 ? this.deliveryLineSales(destinationId, kind) / weight : 0;
  }
  get canExpandDestinationDetails(): boolean {
    return this.auth.currentUser?.role !== 'Supervisor';
  }
  isDestinationExpanded(destinationId: string): boolean {
    return (this.canExpandDestinationDetails && this.expandedDestinationIds.has(destinationId)) ||
      this.activeOrderId === destinationId;
  }
  get allDestinationsExpanded(): boolean {
    return this.canExpandDestinationDetails &&
      this.destinations.length > 0 &&
      this.destinations.every((destination) => this.expandedDestinationIds.has(this.id(destination)));
  }
  toggleAllDestinationDetails(): void {
    if (!this.canExpandDestinationDetails) return;
    if (this.allDestinationsExpanded) {
      this.expandedDestinationIds.clear();
      return;
    }
    this.destinations.forEach((destination) => this.expandedDestinationIds.add(this.id(destination)));
  }
  toggleDestinationDetails(destinationId: string): void {
    if (!this.canExpandDestinationDetails) return;
    if (this.isDestinationExpanded(destinationId)) this.expandedDestinationIds.delete(destinationId);
    else this.expandedDestinationIds.add(destinationId);
  }
  private isFeedOrderType(orderTypeId: number): boolean {
    return (this.orderTypeNames.get(Number(orderTypeId)) ?? '').trim().toLowerCase().includes('feed');
  }

  private isBroilerOrderType(orderTypeId: number): boolean {
    return isBroilerOrderTypeName(this.orderTypeNames.get(Number(orderTypeId)));
  }

  private destinationPlannedBirdQty(destination: TripRecord): number {
    const plannedLines = this.parseOrderLines(destination['orderLines']);
    if (plannedLines.length) {
      return plannedLines.reduce((sum, l) => this.isFeedOrderType(l.orderTypeId) ? sum : sum + l.quantity, 0);
    }
    return this.number(destination['orderedBroiler']) + this.number(destination['orderedCulls']);
  }

  destinationPlannedQty(destination: TripRecord): number {
    const lines = this.destinationPlannedLines(destination);
    if (lines.length) {
      return lines.reduce((sum, l) => sum + l.quantity, 0);
    }
    return this.number(destination['orderedBroiler']) + this.number(destination['orderedCulls']);
  }

  destinationPlannedWeight(destination: TripRecord): number {
    const lines = this.destinationPlannedLines(destination);
    if (lines.length) {
      return lines.reduce((sum, l) => sum + l.weight, 0);
    }
    return this.number(destination['orderedBroilerWeight']) +
      this.number(destination['orderedCullsWeight']) +
      this.number(destination['orderedFeedWeight']);
  }

  destinationDeliveredQty(destinationId: string): number {
    const destEntries = this.entries(destinationId);
    const hasOrderLines = destEntries.some((e) => this.parseOrderLines(e['orderLines']).length > 0);
    if (hasOrderLines) {
      return destEntries.reduce((sum, entry) =>
        sum + this.parseOrderLines(entry['orderLines']).reduce((lSum, l) => lSum + l.quantity, 0), 0);
    }
    return this.delivered(destinationId, 'broiler') + this.delivered(destinationId, 'culls');
  }

  private destinationDeliveredBirdQty(destinationId: string): number {
    const destEntries = this.entries(destinationId);
    const hasOrderLines = destEntries.some((e) => this.parseOrderLines(e['orderLines']).length > 0);
    if (hasOrderLines) {
      return destEntries.reduce((sum, entry) =>
        sum + this.parseOrderLines(entry['orderLines']).reduce((lSum, l) =>
          this.isFeedOrderType(l.orderTypeId) ? lSum : lSum + l.quantity, 0), 0);
    }
    return this.delivered(destinationId, 'broiler') + this.delivered(destinationId, 'culls');
  }

  remaining(destination: TripRecord): string {
    const plannedBirds = this.destinationPlannedBirdQty(destination);
    const amount = plannedBirds - this.destinationDeliveredBirdQty(this.id(destination));
    if (amount === 0) return '0';
    return amount < 0 ? `${Math.abs(amount)} excess` : `${amount} less`;
  }
  deliveredBroilerTotal(): number { return this.deliveries.reduce((sum, item) => sum + this.number(item['broiler']), 0); }
  deliveredCullsTotal(): number { return this.deliveries.reduce((sum, item) => sum + this.number(item['culls']), 0); }
  deliveredFeedTotal(): number { return this.deliveries.reduce((sum, item) => sum + this.number(item['feed']), 0); }
  totalDelivered(): number {
    return this.deliveries.reduce((sum, item) => {
      const lines = this.parseOrderLines(item['orderLines']);
      if (lines.length) {
        return sum + lines.reduce((lSum, l) => this.isFeedOrderType(l.orderTypeId) ? lSum : lSum + l.quantity, 0);
      }
      return sum + this.number(item['broiler']) + this.number(item['culls']);
    }, 0);
  }
  totalLoaded(): number { return this.loadedBirdsCount || (this.loadedBroiler + this.loadedCulls); }
  totalMortality(): number { return this.mortalities.reduce((sum, record) => sum + this.number(record['quantity']), 0); }
  formatRecordedAt(value: unknown): string {
    const raw = String(value ?? '').trim();
    if (!raw) return '—';
    const normalized = raw.replace(/(\.\d{3})\d+/, '$1');
    const date = new Date(normalized);
    if (Number.isNaN(date.getTime())) return raw;
    const dd = String(date.getDate()).padStart(2, '0');
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const yyyy = date.getFullYear();
    const hours24 = date.getHours();
    const period = hours24 >= 12 ? 'pm' : 'am';
    const hh = String(hours24 % 12 || 12).padStart(2, '0');
    const min = String(date.getMinutes()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}, ${hh}:${min} ${period}`;
  }
  totalLoadedWeight(): number { return this.supplierReceipts.reduce((sum, receipt) => sum + this.number(receipt['broilerWeight']) + this.number(receipt['cullsWeight']), 0); }
  totalActualSupplierWeight(): number {
    return this.supplierReceipts.reduce((sum, receipt) => {
      const lines = this.parseOrderLines(receipt['orderLines']);
      if (lines.length) {
        return sum + lines.reduce((lSum, l) => lSum + l.weight, 0);
      }
      return sum + this.number(receipt['broilerWeight']) + this.number(receipt['cullsWeight']) + this.number(receipt['feedWeight']);
    }, 0);
  }
  totalActualVendorDeliveryWeight(): number {
    return this.deliveries.reduce((sum, delivery) => {
      const lines = this.parseOrderLines(delivery['orderLines']);
      if (lines.length) {
        return sum + lines.reduce((lSum, l) => lSum + l.weight, 0);
      }
      return sum + this.number(delivery['broilerWeight']) + this.number(delivery['cullsWeight']) + this.number(delivery['feedWeight']);
    }, 0);
  }
  totalActualSupplierBroilerWeight(): number {
    return this.sumActualBroilerWeight(this.supplierReceipts);
  }
  totalActualVendorDeliveryBroilerWeight(): number {
    return this.sumActualBroilerWeight(this.deliveries);
  }
  private sumActualBroilerWeight(records: TripRecord[]): number {
    const total = records.reduce((sum, record) => {
      const lines = this.parseOrderLines(record['orderLines']);
      if (lines.length && this.orderTypeNames.size > 0) {
        return sum + lines.reduce((lSum, l) => this.isBroilerOrderType(l.orderTypeId) ? lSum + l.weight : lSum, 0);
      }
      return sum + this.number(record['broilerWeight']);
    }, 0);
    return Math.round(total * 100) / 100;
  }
  allSupplierReceiptsSaved(): boolean { return this.supplierReceiptForms.length > 0 && this.supplierReceiptForms.every((form) => !!this.supplierReceipt(form.vendorId)); }
  proposedLoadedBroiler(): number { return this.supplierPickups.reduce((sum, pickup) => sum + pickup.broiler.quantity, 0); }
  proposedLoadedCulls(): number { return this.supplierPickups.reduce((sum, pickup) => sum + pickup.culls.quantity, 0); }
  proposedLoadedWeight(): number { return this.supplierPickups.reduce((sum, pickup) => sum + Number(pickup.broiler.weight ?? 0) + Number(pickup.culls.weight ?? 0), 0); }
  proposedFeedQuantity(): number { return this.supplierPickups.reduce((sum, pickup) => sum + pickup.feed.quantity, 0); }
  actualFeedQuantity(): number { return this.supplierReceipts.reduce((sum, receipt) => sum + this.number(receipt['feedQuantity']), 0); }
  plannedSupplier(vendorId: string): TripVendorPickup | undefined { return this.supplierPickups.find((pickup) => pickup.vendorId === vendorId); }
  supplierReceipt(vendorId: string): TripRecord | undefined { return this.supplierReceipts.find((receipt) => String(receipt['vendorId'] ?? '') === vendorId); }
  orderTypeName(orderTypeId: number): string {
    return this.orderTypeNames.get(Number(orderTypeId)) ?? `Order #${orderTypeId}`;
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
        return {
          orderTypeId: Number(record['orderTypeId']),
          quantity: this.number(record['quantity']),
          weight: this.number(record['weight']),
          rate: this.number(record['rate']),
          total: this.number(record['total']) || Math.round(this.number(record['weight']) * this.number(record['rate']) * 100) / 100
        };
      })
      .filter((line) => Number.isSafeInteger(line.orderTypeId) && line.orderTypeId > 0);
  }

  supplierLineActualSummary(form: SupplierReceiptForm, line: SupplierReceiptLine): string {
    const receipt = this.supplierReceipt(form.vendorId);
    const actualLine = this.parseOrderLines(receipt?.['orderLines']).find((l) => l.orderTypeId === line.orderTypeId);
    const qty = actualLine ? actualLine.quantity : 0;
    const wt = actualLine ? actualLine.weight : 0;
    const total = actualLine ? actualLine.total : 0;
    const base = this.usesQuantityAsWeight(line.name) ? `${qty}` : `${qty} · ${wt} kg`;
    return this.canViewPickupFinancials ? `${base} · ₹${total.toFixed(2)}` : base;
  }

  destinationPlannedLines(destination: TripRecord): Array<{ orderTypeId: number; name: string; quantity: number; weight: number; rate: number; total: number }> {
    const parsed = this.parseOrderLines(destination['orderLines']);
    if (parsed.length) {
      return parsed.map((line) => ({
        ...line,
        name: this.orderTypeName(line.orderTypeId)
      }));
    }
    return ([
      { key: 'broiler', name: 'Broiler', q: 'orderedBroiler', w: 'orderedBroilerWeight', r: 'broilerRate', t: 'broilerTotal', id: -1 },
      { key: 'culls', name: 'Culls', q: 'orderedCulls', w: 'orderedCullsWeight', r: 'cullsRate', t: 'cullsTotal', id: -2 },
      { key: 'feed', name: `Feed (${this.trip?.['feedUnit'] ?? ''})`, q: 'orderedFeed', w: 'orderedFeedWeight', r: 'feedRate', t: 'feedTotal', id: -3 }
    ] as const)
      .filter((spec) => this.number(destination[spec.q]) > 0 || this.number(destination[spec.w]) > 0)
      .map((spec) => ({
        orderTypeId: spec.id,
        name: spec.name,
        quantity: this.number(destination[spec.q]),
        weight: this.number(destination[spec.w]),
        rate: this.number(destination[spec.r]),
        total: this.number(destination[spec.t])
      }));
  }

  destinationActualLines(destination: TripRecord): Array<{ orderTypeId: number; name: string; quantity: number; weight: number; rate: number; total: number }> {
    const destId = this.id(destination);
    const destEntries = this.entries(destId);
    const planned = this.destinationPlannedLines(destination);
    const actualByType = new Map<number, { quantity: number; weight: number; total: number }>();
    for (const entry of destEntries) {
      for (const line of this.parseOrderLines(entry['orderLines'])) {
        const curr = actualByType.get(line.orderTypeId) ?? { quantity: 0, weight: 0, total: 0 };
        curr.quantity += line.quantity;
        curr.weight += line.weight;
        curr.total += line.total;
        actualByType.set(line.orderTypeId, curr);
      }
    }
    if (actualByType.size > 0 || planned.every((p) => p.orderTypeId > 0)) {
      return planned.map((p) => {
        const agg = actualByType.get(p.orderTypeId) ?? { quantity: 0, weight: 0, total: 0 };
        return {
          orderTypeId: p.orderTypeId,
          name: p.name,
          quantity: agg.quantity,
          weight: agg.weight,
          rate: agg.weight > 0 ? agg.total / agg.weight : 0,
          total: agg.total
        };
      });
    }
    return planned.map((p) => {
      const kind = p.orderTypeId === -1 ? 'broiler' : p.orderTypeId === -2 ? 'culls' : 'feed';
      return {
        orderTypeId: p.orderTypeId,
        name: p.name,
        quantity: this.delivered(destId, kind),
        weight: this.deliveredWeight(destId, kind),
        rate: this.deliveryLineRate(destId, kind),
        total: this.deliveryLineSales(destId, kind)
      };
    });
  }

  totalDestinationActualLines(): Array<{ orderTypeId: number; name: string; quantity: number; weight: number; total: number }> {
    const totals = new Map<number, { name: string; quantity: number; weight: number; total: number }>();
    for (const destination of this.destinations) {
      for (const line of this.destinationActualLines(destination)) {
        const current = totals.get(line.orderTypeId) ?? { name: line.name, quantity: 0, weight: 0, total: 0 };
        current.quantity += line.quantity;
        current.weight += line.weight;
        current.total += line.total;
        totals.set(line.orderTypeId, current);
      }
    }
    return [...totals.entries()]
      .map(([orderTypeId, line]) => ({ orderTypeId, ...line }))
      .filter((line) => line.quantity > 0 || line.weight > 0 || line.total > 0)
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  toggleDestinationTotalDetails(): void {
    if (!this.canExpandDestinationDetails) return;
    this.expandedDestinationTotal = !this.expandedDestinationTotal;
  }

  supplierActualSummary(vendorId: string, kind: 'broiler' | 'culls' | 'feed'): string {
    const receipt = this.supplierReceipt(vendorId);
    const base = `${this.number(receipt?.[`${kind}Quantity`])} · ${this.number(receipt?.[`${kind}Weight`])} kg`;
    return this.canViewPickupFinancials ? `${base} · ₹${this.number(receipt?.[`${kind}Total`]).toFixed(2)}` : base;
  }
  toggleSupplierReceiptForm(form: SupplierReceiptForm): void {
    if (!this.canEditSupplierPickup || this.saving) return;
    this.activePickupVendorId = this.activePickupVendorId === form.vendorId ? '' : form.vendorId;
  }
  plannedSalesTotal(): number { return this.destinations.reduce((sum, destination) => sum + this.number(destination['deliveryTotal']), 0); }

  averageBroilerPickupRate(): number {
    let totalCost = 0;
    let totalWeight = 0;
    for (const receipt of this.supplierReceipts) {
      const lines = this.parseOrderLines(receipt['orderLines']);
      if (lines.length) {
        for (const line of lines) {
          if (!isBroilerOrderTypeName(this.orderTypeName(line.orderTypeId))) continue;
          totalCost += line.total;
          totalWeight += line.weight;
        }
      } else {
        const weight = this.number(receipt['broilerWeight']);
        totalWeight += weight;
        totalCost += weight * this.number(receipt['broilerRate']);
      }
    }
    return totalWeight > 0 ? totalCost / totalWeight : 0;
  }

  averageBroilerSellRate(): number {
    let totalSales = 0;
    let totalWeight = 0;
    for (const delivery of this.deliveries) {
      const lines = this.parseOrderLines(delivery['orderLines']);
      if (lines.length) {
        for (const line of lines) {
          if (!isBroilerOrderTypeName(this.orderTypeName(line.orderTypeId))) continue;
          totalSales += line.total;
          totalWeight += line.weight;
        }
      } else {
        const weight = this.number(delivery['broilerWeight']);
        totalWeight += weight;
        totalSales += this.number(delivery['broilerTotal']) || weight * this.number(delivery['broilerRate']);
      }
    }
    return totalWeight > 0 ? totalSales / totalWeight : 0;
  }

  actualSalesTotal(): number { return this.deliveries.reduce((sum, entry) => sum + this.number(entry['deliveryTotal']), 0); }
  proposedSupplierCost(): number { return this.number(this.trip?.['grandTotal']); }
  actualSupplierCost(): number { return this.supplierReceipts.reduce((sum, receipt) => sum + this.number(receipt['total']), 0); }
  tripProfit(): number { return this.actualSalesTotal() - this.actualSupplierCost() - this.totalTripExpenses(); }
  paymentMethodBreakdown(): { method: string; label: string; amount: number }[] {
    const totals = new Map<string, number>();
    for (const payment of this.tripPayments) {
      if (payment['paymentType'] !== 'BUYER_RECEIPT' || payment['status'] !== 'COMPLETED' || payment['isDeleted'] === true) continue;
      const method = String(payment['paymentMethod'] ?? 'OTHER').toUpperCase();
      totals.set(method, (totals.get(method) ?? 0) + this.number(payment['amount']));
    }
    const labels: Record<string, string> = {
      BANK_TRANSFER: 'Bank Transfer', CASH: 'Cash', CHEQUE: 'Cheque', UPI: 'UPI', CARD: 'Card', OTHER: 'Other'
    };
    return [...totals.entries()]
      .filter(([, amount]) => amount > 0)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([method, amount]) => ({ method, label: labels[method] ?? method.replace(/_/g, ' '), amount }));
  }
  openQrCodeModal(): void { this.showQrCodeModal = true; }
  closeQrCodeModal(): void { this.showQrCodeModal = false; }

  totalPaymentReceived(): number {
    return this.tripPayments
      .filter((payment) => payment['paymentType'] === 'BUYER_RECEIPT' && payment['status'] === 'COMPLETED' && payment['isDeleted'] !== true)
      .reduce((sum, payment) => sum + this.number(payment['amount']), 0);
  }
  buyerPaymentsDue(): number { return Math.max(0, this.actualSalesTotal() - this.totalPaymentReceived()); }
  totalSupplierPaymentsMade(): number {
    const currentTripSupplierIds = new Set(this.supplierPickups.map((pickup) => String(pickup.vendorId)));
    return this.tripPayments
      .filter((payment) => {
        const partyId = String(payment['partyId'] ?? payment['buyingPartyId'] ?? payment['sellingPartyId'] ?? '');
        return payment['paymentType'] === 'SELLER_PAYOUT' && this.paymentPartyRole(payment) === 'BUYING' &&
          currentTripSupplierIds.has(partyId) && payment['status'] === 'COMPLETED' && payment['isDeleted'] !== true;
      })
      .reduce((sum, payment) => sum + this.number(payment['amount']), 0);
  }
  paymentsToBeDone(): number {
    return Math.max(0, this.actualSupplierCost() - this.totalSupplierPaymentsMade());
  }
  supplierReceiptEntryCost(form: SupplierReceiptForm): number {
    if (form.lines?.length) {
      return form.lines.reduce((sum, line) => {
        const rate = this.canEditActualRates ? this.number(line.rate) : this.number(line.plannedRate);
        return sum + this.number(line.weight) * rate;
      }, 0);
    }
    const planned = this.plannedSupplier(form.vendorId);
    const broilerRate = this.canEditActualRates ? this.number(form.broilerRate) : this.number(planned?.broiler.rate);
    const cullsRate = this.canEditActualRates ? this.number(form.cullsRate) : this.number(planned?.culls.rate);
    const feedRate = this.canEditActualRates ? this.number(form.feedRate) : this.number(planned?.feed.rate);
    return this.number(form.broilerWeight) * broilerRate +
      this.number(form.cullsWeight) * cullsRate +
      this.number(form.feedWeight) * feedRate;
  }
  completedSupplierPickups(): number { return this.supplierReceiptForms.filter((form) => !!this.supplierReceipt(form.vendorId)).length; }
  recordedDestinations(): number {
    return this.destinations.filter((destination) => this.entries(this.id(destination)).length > 0).length;
  }
  progress(): number {
    return this.destinations.length
      ? Math.round(this.recordedDestinations() * 100 / this.destinations.length)
      : 0;
  }
  destinationStatus(destination: TripRecord): string {
    const id = this.id(destination); const destinationEntries = this.entries(id); const count = destinationEntries.length;
    if (!count) return 'Pending';
    const deliveredBirds = this.destinationDeliveredBirdQty(id);
    const plannedBirds = this.destinationPlannedBirdQty(destination);
    if (deliveredBirds >= plannedBirds) return 'Delivered';
    return count > 1 ? 'Partially Delivered' : 'In Progress';
  }
  open(order: TripRecord): void {
    const orderId = this.id(order);
    if (this.activeOrderId === orderId && !this.editingDeliveryId) {
      this.cancelEntry();
      return;
    }
    this.editingDeliveryId = '';
    this.activeOrderId = orderId;
    this.broiler = 0; this.broilerWeight = 0; this.broilerRate = this.number(order['broilerRate']);
    this.culls = 0; this.cullsWeight = 0; this.cullsRate = this.number(order['cullsRate']);
    this.feed = 0; this.feedWeight = 0; this.feedRate = this.number(order['feedRate']);
    this.deliveryLines = this.destinationPlannedLines(order).map((line) => ({
      orderTypeId: line.orderTypeId,
      name: line.name,
      quantity: 0,
      weight: 0,
      rate: line.rate
    }));
    this.remarks = ''; this.reason = ''; this.deliveryBillNumber = ''; this.error = '';
  }
  editActualDelivery(delivery: TripRecord): void {
    if (!this.canEditActualDelivery) return;
    const deliveryId = this.id(delivery);
    if (this.editingDeliveryId === deliveryId) {
      this.cancelEntry();
      return;
    }
    this.editingDeliveryId = deliveryId;
    this.activeOrderId = String(delivery['vendorDestinationId'] ?? '');
    if (!this.editingDeliveryId || !this.activeOrderId) {
      this.cancelEntry();
      this.error = 'This actual delivery could not be opened for editing.';
      return;
    }
    this.broiler = this.number(delivery['broiler']);
    this.broilerWeight = this.number(delivery['broilerWeight']);
    this.broilerRate = this.number(delivery['broilerRate']);
    this.culls = this.number(delivery['culls']);
    this.cullsWeight = this.number(delivery['cullsWeight']);
    this.cullsRate = this.number(delivery['cullsRate']);
    this.feed = this.number(delivery['feed']);
    this.feedWeight = this.number(delivery['feedWeight']);
    this.feedRate = this.number(delivery['feedRate']);
    const dest = this.currentDestination;
    const actualByType = new Map(this.parseOrderLines(delivery['orderLines']).map((l) => [l.orderTypeId, l]));
    this.deliveryLines = dest
      ? this.destinationPlannedLines(dest).map((line) => {
          const actual = actualByType.get(line.orderTypeId);
          return {
            orderTypeId: line.orderTypeId,
            name: line.name,
            quantity: actual ? actual.quantity : 0,
            weight: actual ? actual.weight : 0,
            rate: actual ? actual.rate :
              line.orderTypeId === -1 ? this.broilerRate :
              line.orderTypeId === -2 ? this.cullsRate :
              line.orderTypeId === -3 ? this.feedRate : line.rate
          };
        })
      : [];
    this.reason = '';
    this.remarks = String(delivery['remarks'] ?? delivery['reason'] ?? '');
    this.deliveryBillNumber = String(delivery['billNumber'] ?? '');
    this.error = '';
  }
  cancelEntry(): void { this.activeOrderId = ''; this.editingDeliveryId = ''; this.deliveryLines = []; this.deliveryBillNumber = ''; }
  async startTrip(): Promise<void> {
    if (!this.trip || !this.canStartTrip || this.saving) return;
    this.saving = true; this.error = '';
    try { await this.service.startAssignedTrip(this.id(this.trip)); this.toast.success('Trip marked in transit.'); await this.load(); }
    catch (e) { this.toast.error(e instanceof Error ? e.message : 'Trip could not be started.'); }
    finally { this.saving = false; }
  }
  async reopenTrip(): Promise<void> {
    if (!this.trip || !this.canReopenTrip || this.saving) return;
    if (!window.confirm('Reopen this trip and set its status back to In transit?')) return;
    this.saving = true; this.error = '';
    try { await this.service.reopenTrip(this.id(this.trip)); this.toast.success('Trip reopened and marked In transit.'); await this.load(); }
    catch (e) { this.toast.error(e instanceof Error ? e.message : 'Trip could not be reopened.'); }
    finally { this.saving = false; }
  }
  async saveEntry(): Promise<void> {
    if (!this.trip || !this.activeOrderId || this.saving ||
      (this.editingDeliveryId && !this.canEditActualDelivery)) return;
    this.saving = true; this.error = '';
    let deliverySaved = false;
    try {
      const tripId = this.id(this.trip);
      const editing = !!this.editingDeliveryId;
      const hasPositiveOrderLines = this.deliveryLines.some((l) => l.orderTypeId > 0);
      const deliveryId = await this.service.saveDelivery(tripId, this.activeOrderId, {
        broiler: Number(this.broiler), broilerWeight: Number(this.broilerWeight),
        broilerRate: Number(this.deliveryLines.find((line) => line.orderTypeId === -1)?.rate ?? this.broilerRate),
        culls: Number(this.culls), cullsWeight: Number(this.cullsWeight),
        cullsRate: Number(this.deliveryLines.find((line) => line.orderTypeId === -2)?.rate ?? this.cullsRate),
        feed: Number(this.feed), feedWeight: Number(this.feedWeight),
        feedRate: Number(this.deliveryLines.find((line) => line.orderTypeId === -3)?.rate ?? this.feedRate),
        remarks: this.remarks, reason: this.reason, billNumber: this.deliveryBillNumber.trim(),
        ...(hasPositiveOrderLines ? {
          orderLines: this.deliveryLines
            .filter((l) => l.orderTypeId > 0)
            .map((l) => ({
              orderTypeId: l.orderTypeId,
              orderTypeName: l.name,
              quantity: Number(l.quantity ?? 0),
              weight: Number(l.weight ?? 0),
              rate: Number(l.rate ?? 0)
            }))
        } : {})
      }, this.pendingPickupIds(), this.pendingDeliveryIds(), this.editingDeliveryId || undefined);
      deliverySaved = true;
      if (!editing && !this.pendingVendorDeliveryIds.includes(deliveryId)) this.pendingVendorDeliveryIds.push(deliveryId);
      this.persistPendingVendorDeliveries(tripId);
      this.cancelEntry();
      await this.load();
      this.toast.success(
        editing
          ? 'Actual delivery updated successfully.'
          : 'Delivery saved successfully. Record mortality if applicable, review reconciliation, and complete the trip below.'
      );
    } catch (e) {
      if (deliverySaved && this.trip) {
        this.cancelEntry();
        await this.load();
      }
      this.toast.error(e instanceof Error ? e.message : 'Delivery could not be saved.');
    }
    finally { this.saving = false; }
  }
  async deleteVendorOrder(destination: TripRecord): Promise<void> {
    const destinationId = this.id(destination);
    if (!this.trip || !destinationId || this.saving || !this.canEditActualDelivery) return;
    if (!window.confirm(`Delete order for ${destination['vendorName']} from both proposed and actual orders?`)) return;
    this.saving = true; this.error = '';
    try {
      const tripId = this.id(this.trip);
      const actualEntries = this.entries(destinationId);
      const deletedIds = new Set<string>();
      for (const delivery of actualEntries) {
        const deliveryId = this.id(delivery);
        if (!deliveryId) continue;
        await this.tripApi.deleteVendorDelivery(deliveryId);
        deletedIds.add(deliveryId);
      }
      if (deletedIds.size) {
        this.pendingVendorDeliveryIds = this.pendingVendorDeliveryIds.filter((id) => !deletedIds.has(id));
        this.persistPendingVendorDeliveries(tripId);
      }
      await this.tripApi.removeVendorStop(tripId, destinationId);
      if (String(this.trip['status'] ?? '') === 'Completed') {
        await this.service.reopenCompletedTripForWeightMismatch(tripId);
      }
      if (this.activeOrderId === destinationId || (this.editingDeliveryId && deletedIds.has(this.editingDeliveryId))) {
        this.cancelEntry();
      }
      this.toast.success('Order deleted from proposed and actual orders.');
      await this.load();
    } catch (e) { this.toast.error(e instanceof Error ? e.message : 'Order could not be deleted.'); }
    finally { this.saving = false; }
  }
  async deleteSupplierReceipt(form: SupplierReceiptForm): Promise<void> {
    const receipt = this.supplierReceipt(form.vendorId);
    const pickupId = receipt ? this.id(receipt) : '';
    if (!this.trip || !pickupId || this.saving || !this.canEditActualDelivery) return;
    if (!window.confirm(`Delete actual supplier pickup from ${form.vendorName}?`)) return;
    this.saving = true; this.error = '';
    try {
      const tripId = this.id(this.trip);
      await this.tripApi.deleteSupplierPickup(pickupId);
      delete this.pendingSupplierPickupIds[form.vendorId];
      this.persistPendingSupplierPickups(tripId);
      if (String(this.trip['status'] ?? '') === 'Completed') {
        await this.service.reopenCompletedTripForWeightMismatch(tripId);
      }
      if (this.activePickupVendorId === form.vendorId) this.activePickupVendorId = '';
      this.toast.success(`Actual supplier pickup from ${form.vendorName} deleted successfully.`);
      await this.load();
    } catch (e) { this.toast.error(e instanceof Error ? e.message : 'Supplier pickup could not be deleted.'); }
    finally { this.saving = false; }
  }
  async saveMortality(): Promise<void> {
    if (!this.trip || this.saving || !this.allSupplierReceiptsSaved()) return;
    this.saving = true; this.error = '';
    try {
      const editing = !!this.editingMortalityId;
      await this.service.saveTripMortality(this.id(this.trip), Number(this.mortalityQuantity), this.mortalityRemarks, this.pendingPickupIds(), this.pendingDeliveryIds(), this.editingMortalityId || undefined, this.mortalityImageFile, Number(this.mortalityWeight ?? 0));
      this.cancelMortalityEdit();
      this.toast.success(editing ? 'Trip mortality record updated successfully.' : 'Trip mortality record saved successfully.');
      await this.load();
    }
    catch (e) { this.toast.error(e instanceof Error ? e.message : 'Mortality could not be saved.'); }
    finally { this.saving = false; }
  }
  async deleteMortality(record: TripRecord): Promise<void> {
    const mortalityId = this.id(record);
    if (!this.trip || !mortalityId || this.saving || String(this.trip['status']) === 'Completed') return;
    if (!window.confirm('Delete this mortality record?')) return;
    this.saving = true; this.error = '';
    try {
      await this.service.deleteTripMortality(this.id(this.trip), mortalityId);
      if (this.editingMortalityId === mortalityId) this.cancelMortalityEdit();
      this.toast.success('Trip mortality record deleted successfully.');
      await this.load();
    } catch (e) { this.toast.error(e instanceof Error ? e.message : 'Mortality record could not be deleted.'); }
    finally { this.saving = false; }
  }
  private async refreshTripPaymentHistory(): Promise<void> {
    if (!this.trip) return;
    this.tripPayments = await this.finance.paymentsForTrip(this.id(this.trip));
  }

  async savePayment(keepFormOpenForParty = false): Promise<void> {
    if (!this.trip || this.saving || !this.paymentPartyId || !this.paymentAmount || this.paymentAmount <= 0) {
      this.error = 'Select a party and enter a positive payment amount.';
      return;
    }
    this.saving = true; this.error = '';
    try {
      const editing = !!this.editingPaymentId;
      const existing = this.tripPayments.find((item) => String(item['id'] ?? item['paymentId'] ?? '') === this.editingPaymentId);
      const status = (['PENDING', 'COMPLETED', 'FAILED', 'VOID'] as const)
        .find((value) => value === existing?.['status']) ?? 'COMPLETED';
      const [partyRole, partyId] = this.paymentPartyId.split(':', 2);
      if ((partyRole !== 'BUYING' && partyRole !== 'SELLING') || !/^\d+$/.test(partyId)) {
        this.error = 'Select a valid party.';
        return;
      }
      const selectedPartyRole: 'BUYING' | 'SELLING' = partyRole;
      const input = {
        paymentType: this.paymentType, partyId: Number(partyId), partyRole: selectedPartyRole, amount: this.paymentAmount,
        paymentDate: this.paymentDate, paymentMethod: this.paymentMethod, reference: this.paymentReference,
        status: editing ? status : 'COMPLETED', tripId: Number(this.id(this.trip))
      };
      if (editing) await this.finance.updatePayment(this.editingPaymentId, input);
      else await this.finance.createPayment(input);
      if (keepFormOpenForParty && !editing) {
        const savedType = this.paymentType;
        const savedPartyId = this.paymentPartyId;
        const groupKey = `${savedType}|${savedPartyId}`;
        this.expandedPaymentGroupKeys.add(groupKey);
        this.paymentAmount = null;
        this.paymentReference = '';
        this.paymentMethod = this.paymentMethod === 'CASH' ? 'UPI' : 'CASH';
        if (this.inlineAddGroupKey === groupKey) {
          this.showPaymentForm = false;
        } else {
          this.showPaymentForm = true;
        }
      } else {
        this.inlineAddGroupKey = '';
        this.cancelPaymentEdit();
      }
      this.toast.success(editing ? 'Payment updated successfully.' : 'Payment created successfully.');
      try {
        await this.refreshTripPaymentHistory();
      } catch (refreshError) {
        this.toast.warning(`Payment was saved, but payment history could not be refreshed: ${refreshError instanceof Error ? refreshError.message : 'Unknown error.'}`);
      }
    } catch (e) { this.toast.error(e instanceof Error ? e.message : 'Payment could not be recorded.'); }
    finally { this.saving = false; }
  }
  invoiceForDelivery(vendorDeliveryId: string): DeliveryInvoiceRecord | undefined {
    return this.tripInvoices.find((inv) => String(inv.vendorDeliveryId) === vendorDeliveryId);
  }

  deliveryForPaymentParty(partyIdKey: string): TripRecord | undefined {
    const [role, partyId] = partyIdKey.split(':', 2);
    if (role !== 'SELLING' || !partyId) return undefined;
    return this.deliveries.find((d) => String(d['vendorDestinationId'] ?? '') === partyId);
  }

  deliveryForPayment(payment: FinanceRecord): TripRecord | undefined {
    const role = this.paymentPartyRole(payment);
    const partyId = String(payment['partyId'] ?? payment['buyingPartyId'] ?? payment['sellingPartyId'] ?? '');
    return this.deliveryForPaymentParty(`${role}:${partyId}`);
  }

  async viewPaymentBillPdf(payment: FinanceRecord): Promise<void> {
    const role = this.paymentPartyRole(payment);
    const partyId = String(payment['partyId'] ?? payment['buyingPartyId'] ?? payment['sellingPartyId'] ?? '');
    await this.viewPartyBillPdf(`${role}:${partyId}`);
  }

  async viewPartyBillPdf(partyIdKey: string): Promise<void> {
    const delivery = this.deliveryForPaymentParty(partyIdKey);
    if (!delivery) {
      this.toast.error('No vendor delivery recorded for this party yet.');
      return;
    }
    const vdId = this.id(delivery);
    this.activeInvoiceVendorDeliveryId = vdId;
    this.activeInvoiceDestination = this.destinations.find((d) => this.id(d) === String(delivery['vendorDestinationId'] ?? '')) ?? null;
    await this.generateOrRegenerateInvoice(vdId);
  }

  closeViewBillsModal(): void {
    this.showViewBillsModal = false;
    this.activeInvoicePdfSafeUrl = null;
    this.activeInvoiceTitle = '';
    this.activeInvoiceVendorDeliveryId = '';
    this.activeInvoiceDestination = null;
    this.activeInvoiceRecord = null;
    if (this.activeInvoicePdfObjectUrl) {
      URL.revokeObjectURL(this.activeInvoicePdfObjectUrl);
      this.activeInvoicePdfObjectUrl = '';
    }
  }

  async generateOrRegenerateInvoice(vendorDeliveryId: string): Promise<void> {
    if (!this.trip || !vendorDeliveryId || this.generatingInvoiceForId) return;
    this.generatingInvoiceForId = vendorDeliveryId;
    try {
      const saved = await this.tripApi.generateDeliveryInvoice(this.id(this.trip), vendorDeliveryId);
      const rest = this.tripInvoices.filter((inv) => String(inv.vendorDeliveryId) !== vendorDeliveryId);
      this.tripInvoices = [...rest, saved];
      await this.openInvoicePdf(saved);
    } catch (e: unknown) {
      const httpErr = e as { error?: { message?: string; detail?: string }; message?: string };
      const msg = httpErr?.error?.message || httpErr?.error?.detail || (e instanceof Error ? e.message : 'Could not generate invoice.');
      this.toast.error(msg);
    } finally {
      this.generatingInvoiceForId = '';
    }
  }

  async openInvoicePdf(invoice: DeliveryInvoiceRecord): Promise<void> {
    this.loadingInvoicePdf = true;
    try {
      const blob = await this.tripApi.getInvoicePdfBlob(invoice.id);
      if (this.activeInvoicePdfObjectUrl) {
        URL.revokeObjectURL(this.activeInvoicePdfObjectUrl);
      }
      this.activeInvoicePdfObjectUrl = URL.createObjectURL(blob);
      this.activeInvoicePdfSafeUrl = this.sanitizer.bypassSecurityTrustResourceUrl(`${this.activeInvoicePdfObjectUrl}#view=FitH`);
      this.activeInvoiceRecord = invoice;
      this.activeInvoiceTitle = `${invoice.invoiceNumber}${invoice.sellingPartyName ? ' — ' + invoice.sellingPartyName : ''}`;
      this.showViewBillsModal = true;
    } catch (e) {
      this.toast.error(e instanceof Error ? e.message : 'Unable to open invoice PDF.');
    } finally {
      this.loadingInvoicePdf = false;
    }
  }

  async shareInvoiceToWhatsApp(invoice: DeliveryInvoiceRecord, destination: TripRecord): Promise<void> {
    try {
      const blob = await this.tripApi.getInvoicePdfBlob(invoice.id);
      const safeFilename = `${invoice.invoiceNumber.replace(/[^a-zA-Z0-9._-]+/g, '_')}.pdf`;
      const pdfFile = new File([blob], safeFilename, { type: 'application/pdf' });
      const partyName = invoice.sellingPartyName || String(destination['vendorName'] ?? 'Customer');
      const text = [
        `Invoice: ${invoice.invoiceNumber}`,
        `Party: ${partyName}`,
        `Total Bill: ₹${Number(invoice.totalBillAmount ?? 0).toFixed(2)}`,
        `Amount Received: ₹${Number(invoice.amountReceived ?? 0).toFixed(2)}`,
        `Balance Due: ₹${Number(invoice.balanceDue ?? 0).toFixed(2)}`
      ].join('\n');

      const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
      if (nav.share && nav.canShare?.({ files: [pdfFile] })) {
        await nav.share({ files: [pdfFile], title: invoice.invoiceNumber, text });
        return;
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = safeFilename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);

      const rawPhone = String(invoice.sellingPartyPhone ?? destination['phone'] ?? '').replace(/\D/g, '');
      const waTarget = rawPhone ? `https://wa.me/${rawPhone.length === 10 ? '91' + rawPhone : rawPhone}` : 'https://wa.me/';
      window.open(`${waTarget}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
    } catch (e) {
      this.toast.error(e instanceof Error ? e.message : 'Unable to share invoice.');
    }
  }

  async deletePayment(payment: FinanceRecord): Promise<void> {
    const paymentId = String(payment['id'] ?? payment['paymentId'] ?? '');
    if (!paymentId || this.saving || payment['isDeleted'] === true) return;
    if (!window.confirm('Delete this payment? It will remain in the system for audit history.')) return;
    this.saving = true; this.error = '';
    try {
      await this.finance.deletePayment(paymentId);
      if (this.editingPaymentId === paymentId) this.cancelPaymentEdit();
      this.toast.success('Payment deleted successfully.');
      try {
        await this.refreshTripPaymentHistory();
      } catch (refreshError) {
        this.toast.warning(`Payment was deleted, but payment history could not be refreshed: ${refreshError instanceof Error ? refreshError.message : 'Unknown error.'}`);
      }
    } catch (e) { this.toast.error(e instanceof Error ? e.message : 'Payment could not be deleted.'); }
    finally { this.saving = false; }
  }
  async saveSupplierReceipt(form: SupplierReceiptForm): Promise<void> {
    if (!this.trip || this.saving || !this.canEditSupplierPickup) return;
    this.saving = true; this.error = '';
    try {
      const tripId = this.id(this.trip);
      const hasOrderLines = form.lines.some((l) => l.orderTypeId > 0);
      const pickupId = await this.service.saveSupplierPickup(tripId, form.vendorId, {
        broiler: Number(form.broiler ?? 0), broilerWeight: Number(form.broilerWeight ?? 0),
        culls: Number(form.culls ?? 0), cullsWeight: Number(form.cullsWeight ?? 0),
        feed: Number(form.feed ?? 0), feedWeight: Number(form.feedWeight ?? 0),
        ...(this.canEditActualRates ? {
          broilerRate: Number(form.broilerRate ?? 0),
          cullsRate: Number(form.cullsRate ?? 0),
          feedRate: Number(form.feedRate ?? 0)
        } : {}),
        reason: form.reason,
        ...(hasOrderLines ? {
          orderLines: form.lines
            .filter((l) => l.orderTypeId > 0)
            .map((l) => ({
              orderTypeId: l.orderTypeId,
              orderTypeName: l.name,
              quantity: Number(l.quantity ?? 0),
              weight: Number(l.weight ?? 0),
              rate: Number(this.canEditActualRates ? (l.rate ?? 0) : l.plannedRate)
            }))
        } : {})
      }, this.pendingPickupIds());
      this.pendingSupplierPickupIds[form.vendorId] = pickupId;
      this.persistPendingSupplierPickups(tripId);
      this.toast.success(`Actual supplier pickup from ${form.vendorName} saved successfully.`);
      this.activePickupVendorId = '';
      await this.load();
    } catch (e) { this.toast.error(e instanceof Error ? e.message : 'Supplier pickup could not be saved.'); }
    finally { this.saving = false; }
  }
  unreconciled(): number { return this.totalLoaded() - this.totalDelivered() - this.totalMortality(); }
  async complete(): Promise<void> {
    if (!this.trip || this.saving) return;
    this.saving = true; this.error = '';
    try {
      const tripId = this.id(this.trip);
      const result = await this.service.submitForReconciliation(tripId, this.pendingPickupIds(), this.pendingDeliveryIds());
      this.clearPendingSupplierPickups(tripId);
      this.clearPendingVendorDeliveries(tripId);
      if (result === 'completed') {
        await this.router.navigate(['/people-logistics/trips/deliveries'], {
          state: { successMessage: 'Trip completed successfully.' }
        });
      } else {
        this.toast.success('Trip submitted for Organization Admin reconciliation approval.');
        await this.load();
      }
    }
    catch (e) { this.toast.error(e instanceof Error ? e.message : 'Trip could not be completed.'); }
    finally { this.saving = false; }
  }
}
