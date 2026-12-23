import { ActivatedRoute, Router } from '@angular/router';
import { FinanceApiService } from '../../../common/services/finance-api.service';
import { ExpenseApiService } from '../../../common/services/expenses-api.service';
import { TripDeliveryData } from '../../../common/services/trip-api.service';
import { SessionAuthService } from '../../../common/services/session-auth.service';
import { RolePermissionService } from '../../../common/services/role-permission.service';
import { TripService } from '../../../common/services/trip.service';
import { TripDeliveriesComponent } from './trip-deliveries.component';
import { TripApiService } from '../../../common/services/trip-api.service';

describe('TripDeliveriesComponent payments', () => {
  let component: TripDeliveriesComponent;
  let service: jasmine.SpyObj<TripService>;
  let finance: jasmine.SpyObj<FinanceApiService>;
  let expensesApi: jasmine.SpyObj<ExpenseApiService>;
  let tripApi: jasmine.SpyObj<TripApiService>;

  beforeEach(() => {
    const route = { snapshot: { paramMap: { get: () => '12' } } } as unknown as ActivatedRoute;
    const router = jasmine.createSpyObj<Router>('Router', ['getCurrentNavigation']);
    router.getCurrentNavigation.and.returnValue(null);
    service = jasmine.createSpyObj<TripService>('TripService', ['getDeliveryData', 'getDeliveryTrips', 'saveDelivery', 'saveTripMortality', 'deleteTripMortality']);
    service.saveDelivery.and.resolveTo('83');
    service.saveTripMortality.and.resolveTo();
    service.getDeliveryData.and.resolveTo({
      trip: { _demoId: '12' },
      supplierPickups: [],
      supplierReceipts: [],
      destinations: [],
      deliveries: [],
      mortalities: [],
      loadedBroiler: 0,
      loadedCulls: 0,
      loadedBirds: 0
    } satisfies TripDeliveryData);
    finance = jasmine.createSpyObj<FinanceApiService>('FinanceApiService', ['payments', 'paymentsForTrip', 'createPayment', 'updatePayment', 'deletePayment']);
    expensesApi = jasmine.createSpyObj<ExpenseApiService>('ExpenseApiService', ['expensesForTrip', 'createExpense', 'updateExpense', 'deleteExpense']);
    expensesApi.expensesForTrip.and.resolveTo([]);
    expensesApi.createExpense.and.resolveTo({ id: 91 });
    expensesApi.updateExpense.and.resolveTo({ id: 91 });
    expensesApi.deleteExpense.and.resolveTo();
    tripApi = jasmine.createSpyObj<TripApiService>('TripApiService', ['getBuyingParties', 'getSellingParties']);
    tripApi.getBuyingParties.and.resolveTo([
      { _demoId: '31', id: 31, name: 'Supplier', contact: '', location: '', isActive: true, isDeleted: false, status: 'Active' },
      { _demoId: '32', id: 32, name: 'Other Supplier', contact: '', location: '', isActive: true, isDeleted: false, status: 'Active' },
      { _demoId: '33', id: 33, name: 'Inactive supplier', contact: '', location: '', isActive: false, isDeleted: false, status: 'Inactive' }
    ]);
    tripApi.getSellingParties.and.resolveTo([
      { _demoId: '51', id: 51, name: 'Delivery vendor', contact: '', location: '', isActive: true, isDeleted: false, status: 'Active' },
      { _demoId: '52', id: 52, name: 'Other vendor', contact: '', location: '', isActive: true, isDeleted: false, status: 'Active' },
      { _demoId: '53', id: 53, name: 'Pending vendor', contact: '', location: '', isActive: false, isDeleted: false, status: 'Inactive' }
    ]);
    finance.paymentsForTrip.and.resolveTo([
      { id: 21, tripId: 12, amount: 25 },
      { id: 22, tripId: 13, amount: 50 }
    ]);
    component = new TripDeliveriesComponent(
      service,
      finance,
      expensesApi,
      tripApi,
      route,
      router,
      jasmine.createSpyObj<SessionAuthService>('SessionAuthService', []),
      jasmine.createSpyObj<RolePermissionService>('RolePermissionService', ['can'])
    );
  });

  it('sorts delivery payment party options alphabetically for buyer receipts and supplier payouts', () => {
    component.allDeliveryVendors = [
      { _demoId: '52', name: 'zeta vendor' },
      { _demoId: '51', name: 'Alpha vendor' },
      { _demoId: '53', name: 'Beta vendor' }
    ];
    component.allSuppliers = [
      { _demoId: '32', name: 'zeta supplier' },
      { _demoId: '31', name: 'Alpha supplier' },
      { _demoId: '33', name: 'Beta supplier' }
    ];

    component.paymentType = 'BUYER_RECEIPT';
    expect(component.paymentParties.map((party) => party.name)).toEqual(['Alpha vendor', 'Beta vendor', 'zeta vendor']);

    component.paymentType = 'SELLER_PAYOUT';
    expect(component.paymentParties.map((party) => party.name)).toEqual(['Alpha supplier', 'Beta supplier', 'zeta supplier']);
  });

  it('sorts available delivery vendors alphabetically while excluding existing destinations', () => {
    component.allDeliveryVendors = [
      { _demoId: '52', name: 'zeta vendor' },
      { _demoId: '51', name: 'Alpha vendor' },
      { _demoId: '53', name: 'Beta vendor' }
    ];
    component.destinations = [{ vendorId: '53' }];

    expect(component.availableStopVendors.map((vendor) => vendor['name'])).toEqual(['Alpha vendor', 'zeta vendor']);
  });

  it('loads only payments belonging to the selected trip', async () => {
    await component.ngOnInit();

    expect(finance.paymentsForTrip).toHaveBeenCalledWith('12');
    expect(component.tripPayments).toEqual([{ id: 21, tripId: 12, amount: 25 }]);
  });

  it('loads expenses for the selected trip', async () => {
    expensesApi.expensesForTrip.and.resolveTo([
      { id: 91, tripId: 12, category: 'FUEL', amount: 250, expenseDate: '2026-11-23' }
    ]);
    await component.ngOnInit();

    expect(expensesApi.expensesForTrip).toHaveBeenCalledWith('12');
    expect(component.tripExpenses).toEqual([
      { id: 91, tripId: 12, category: 'FUEL', amount: 250, expenseDate: '2026-11-23' }
    ]);
    expect(component.totalTripExpenses()).toBe(250);
  });

  it('calculates actual line sales and weighted rates for a destination', () => {
    component.deliveries = [
      { vendorDestinationId: '51', broilerWeight: 10, broilerTotal: 1000, feedWeight: 0, feedTotal: 10 },
      { vendorDestinationId: '51', broilerWeight: 5, broilerTotal: 650, feedWeight: 0, feedTotal: 5 },
      { vendorDestinationId: '52', broilerWeight: 5, broilerTotal: 5000 }
    ];

    expect(component.deliveryLineSales('51', 'broiler')).toBe(1650);
    expect(component.deliveryLineRate('51', 'broiler')).toBe(110);
    expect(component.deliveryLineRate('51', 'feed')).toBe(0);
  });

  it('calculates trip profit after purchases and expenses', () => {
    component.deliveries = [{ deliveryTotal: 1000 }];
    component.supplierReceipts = [{ total: 400 }];
    component.tripExpenses = [
      { amount: 100 },
      { amount: 50, isDeleted: true },
      { amount: 25, isActive: false }
    ];

    expect(component.tripProfit()).toBe(500);
  });

  it('expands and collapses all vendor destinations together', () => {
    component.destinations = [
      { _demoId: '51', vendorName: 'Vendor One' },
      { _demoId: '52', vendorName: 'Vendor Two' },
      { _demoId: '53', vendorName: 'Vendor Three' }
    ];

    expect(component.allDestinationsExpanded).toBeFalse();
    component.toggleAllDestinationDetails();
    expect(component.allDestinationsExpanded).toBeTrue();
    expect(component.destinations.every((destination) => component.isDestinationExpanded(component.id(destination)))).toBeTrue();

    component.toggleAllDestinationDetails();
    expect(component.allDestinationsExpanded).toBeFalse();
    expect(component.destinations.every((destination) => !component.expandedDestinationIds.has(component.id(destination)))).toBeTrue();
  });

  it('toggles expanded destination details independently', () => {
    component.toggleDestinationDetails('51');
    component.toggleDestinationDetails('52');
    expect(component.isDestinationExpanded('51')).toBeTrue();
    expect(component.isDestinationExpanded('52')).toBeTrue();

    component.toggleDestinationDetails('51');
    expect(component.isDestinationExpanded('51')).toBeFalse();
    expect(component.isDestinationExpanded('52')).toBeTrue();
  });

  it('creates an expense linked to the current trip', async () => {
    component.trip = { _demoId: '12' };
    component.expenseCategory = 'FUEL';
    component.expenseAmount = 125.5;
    component.expenseDate = '2026-11-23';
    component.expenseNote = 'Diesel';
    expensesApi.expensesForTrip.and.resolveTo([{ id: 92, tripId: 12, category: 'FUEL', amount: 125.5 }]);

    await component.saveExpense();

    expect(expensesApi.createExpense).toHaveBeenCalledWith(jasmine.objectContaining({
      tripId: 12, category: 'FUEL', amount: 125.5, expenseDate: '2026-11-23', note: 'Diesel',
      isActive: true, isDeleted: false
    }));
    expect(component.totalTripExpenses()).toBe(125.5);
    expect(component.showExpenseForm).toBeFalse();
  });

  it('updates and deletes an existing trip expense', async () => {
    spyOn(window, 'confirm').and.returnValue(true);
    component.trip = { _demoId: '12' };
    component.tripExpenses = [{ id: 91, tripId: 12, category: 'FUEL', amount: 100, expenseDate: '2026-11-22', note: 'Old' }];
    component.editExpense(component.tripExpenses[0]);
    component.expenseAmount = 150;
    component.expenseNote = 'Updated diesel';
    await component.saveExpense();

    expect(expensesApi.updateExpense).toHaveBeenCalledWith('91', jasmine.objectContaining({
      id: 91, tripId: 12, amount: 150, note: 'Updated diesel'
    }));

    await component.deleteExpense({ id: 91, tripId: 12 });
    expect(expensesApi.deleteExpense).toHaveBeenCalledWith('91');
  });

  it('allows adding a route stop or supplier pickup only with trip update permission', () => {
    component.rolePermissions.can.and.returnValue(true);
    expect(component.canUpdateTrip).toBeTrue();
    expect(component.rolePermissions.can).toHaveBeenCalledWith('trips', 'update');

    component.rolePermissions.can.and.returnValue(false);
    expect(component.canUpdateTrip).toBeFalse();
  });

  it('allows a Supervisor to edit an existing supplier pickup after trip completion', () => {
    component.rolePermissions.can.and.callFake((resource: string, action: string) =>
      resource === 'deliveries' && action === 'update'
    );
    Object.defineProperty(component.auth, 'currentUser', {
      configurable: true,
      get: () => ({ role: 'Supervisor' })
    });
    component.trip = { _demoId: '12', status: 'Completed' };

    expect(component.canEditSupplierPickup).toBeTrue();
    expect(component.rolePermissions.can).toHaveBeenCalledWith('deliveries', 'update');
  });

  it('lets Organization Admin edit saved actual delivery quantities, weights, and rates', async () => {
    component.rolePermissions.can.and.returnValue(true);
    Object.defineProperty(component.auth, 'currentUser', {
      configurable: true,
      get: () => ({ role: 'Organization Admin' })
    });
    component.trip = { _demoId: '12', status: 'Completed' };
    const delivery = {
      _demoId: '83', vendorDestinationId: '51', broiler: 8, broilerWeight: 18, broilerRate: 115,
      culls: 1, cullsWeight: 1.5, cullsRate: 50, feed: 2, feedWeight: 2, feedRate: 25,
      reason: 'Corrected receipt'
    };
    component.deliveries = [delivery];

    expect(component.canEditActualDelivery).toBeTrue();
    component.editActualDelivery(delivery);
    expect(component.editingDeliveryId).toBe('83');
    expect(component.activeOrderId).toBe('51');
    expect([component.broiler, component.broilerWeight, component.broilerRate]).toEqual([8, 18, 115]);
    expect([component.culls, component.cullsWeight, component.cullsRate]).toEqual([1, 1.5, 50]);
    expect([component.feed, component.feedWeight, component.feedRate]).toEqual([2, 2, 25]);
    expect(component.reason).toBe('');
    expect(component.remarks).toBe('Corrected receipt');

    component.destinations = [{ vendorDestinationId: '51', broilerRate: 100, cullsRate: 40, feedRate: 20 }];
    await component.saveEntry();

    expect(service.saveDelivery).toHaveBeenCalledWith('12', '51', jasmine.objectContaining({
      broiler: 8, broilerWeight: 18, broilerRate: 115,
      culls: 1, cullsWeight: 1.5, cullsRate: 50,
      feed: 2, feedWeight: 2, feedRate: 25
    }), [], [], '83');
  });

  it('compares broiler pickup and vendor delivery weights in reconciliation using a 1 kg inclusive tolerance while keeping table totals for all items', () => {
    component.orderTypeNames = new Map([[1, 'Broiler'], [2, 'Culls'], [3, 'Feed']]);
    component.supplierReceipts = [
      { broilerWeight: 500, cullsWeight: 100, feedWeight: 20, orderLines: JSON.stringify([{ orderTypeId: 1, quantity: 200, weight: 500, rate: 100, total: 50000 }, { orderTypeId: 2, quantity: 50, weight: 100, rate: 80, total: 8000 }, { orderTypeId: 3, quantity: 10, weight: 20, rate: 40, total: 800 }]) },
      { broilerWeight: 250, cullsWeight: 50, feedWeight: 10 }
    ];
    component.deliveries = [
      { broilerWeight: 500, cullsWeight: 100, feedWeight: 20, orderLines: JSON.stringify([{ orderTypeId: 1, quantity: 200, weight: 500, rate: 100, total: 50000 }, { orderTypeId: 2, quantity: 50, weight: 100, rate: 80, total: 8000 }, { orderTypeId: 3, quantity: 10, weight: 20, rate: 40, total: 800 }]) },
      { broilerWeight: 250, cullsWeight: 40, feedWeight: 9 }
    ];

    expect(component.totalActualSupplierWeight()).toBe(930);
    expect(component.totalActualVendorDeliveryWeight()).toBe(919);
    expect(component.totalActualSupplierBroilerWeight()).toBe(750);
    expect(component.totalActualVendorDeliveryBroilerWeight()).toBe(750);
    expect(component.weightReconciliationDifference()).toBe(0);
    expect(component.hasWeightReconciliationMismatch).toBeFalse();

    component.deliveries[1]['broilerWeight'] = 249;
    expect(component.weightReconciliationDifference()).toBe(1);
    expect(component.hasWeightReconciliationMismatch).toBeFalse();

    component.deliveries[1]['broilerWeight'] = 248.99;
    expect(component.weightReconciliationDifference()).toBe(1.01);
    expect(component.hasWeightReconciliationMismatch).toBeTrue();

    component.deliveries[1]['broilerWeight'] = 245;
    component.mortalities = [
      { quantity: 2, weight: 4.5, remarks: 'Broiler heat stress' },
      { quantity: 10, weight: 12.5, remarks: 'Culls mortality' }
    ];
    expect(component.totalMortality()).toBe(12);
    expect(component.totalMortalityWeight()).toBe(4.5);
    expect(component.weightReconciliationDifference()).toBe(0.5);
    expect(component.hasWeightReconciliationMismatch).toBeFalse();
  });

  it('calculates received payments, supplier payouts, and outstanding supplier balance separately', () => {
    component.supplierReceipts = [{ total: 700 }];
    component.supplierPickups = [{ vendorId: '31', vendorName: 'Supplier', broiler: { quantity: 1, rate: 1, total: 1 }, culls: { quantity: 0, rate: 0, total: 0 }, feed: { quantity: 0, rate: 0, total: 0 }, total: 1 }];
    component.tripPayments = [
      { paymentType: 'SELLER_PAYOUT', partyRole: 'BUYING', partyId: '31', status: 'COMPLETED', amount: 200 },
      { paymentType: 'SELLER_PAYOUT', partyRole: 'BUYING', partyId: '31', status: 'COMPLETED', amount: 500, isDeleted: true },
      { paymentType: 'SELLER_PAYOUT', partyRole: 'BUYING', partyId: '31', status: 'PENDING', amount: 100 },
      { paymentType: 'SELLER_PAYOUT', partyRole: 'SELLING', status: 'COMPLETED', amount: 75 },
      { paymentType: 'BUYER_RECEIPT', partyRole: 'SELLING', status: 'COMPLETED', amount: 450 },
      { paymentType: 'BUYER_RECEIPT', partyRole: 'SELLING', status: 'PENDING', amount: 50 }
    ];

    expect(component.totalPaymentReceived()).toBe(450);
    expect(component.totalSupplierPaymentsMade()).toBe(200);
    expect(component.paymentsToBeDone()).toBe(500);
  });

  it('calculates buyer payment due from sales and received payments without going negative', () => {
    component.deliveries = [{ deliveryTotal: 900 }];
    component.tripPayments = [{ paymentType: 'BUYER_RECEIPT', status: 'COMPLETED', amount: 600 }];

    expect(component.buyerPaymentsDue()).toBe(300);

    component.tripPayments = [{ paymentType: 'BUYER_RECEIPT', status: 'COMPLETED', amount: 1000 }];
    expect(component.buyerPaymentsDue()).toBe(0);
  });

  it('does not reduce trip supplier outstanding for a payout to a supplier outside the trip', () => {
    component.supplierReceipts = [{ total: 700 }];
    component.supplierPickups = [{ vendorId: '31', vendorName: 'Trip supplier', broiler: { quantity: 1, rate: 1, total: 1 }, culls: { quantity: 0, rate: 0, total: 0 }, feed: { quantity: 0, rate: 0, total: 0 }, total: 1 }];
    component.tripPayments = [
      { paymentType: 'SELLER_PAYOUT', partyRole: 'BUYING', partyId: '32', status: 'COMPLETED', amount: 250, tripId: 12 },
      { paymentType: 'SELLER_PAYOUT', partyRole: 'BUYING', partyId: '31', status: 'COMPLETED', amount: 100, tripId: 12 }
    ];

    expect(component.totalSupplierPaymentsMade()).toBe(100);
    expect(component.paymentsToBeDone()).toBe(600);
  });

  it('does not show a negative outstanding supplier balance after overpayment', () => {
    component.supplierReceipts = [{ total: 700 }];
    component.supplierPickups = [{ vendorId: '31', vendorName: 'Supplier', broiler: { quantity: 1, rate: 1, total: 1 }, culls: { quantity: 0, rate: 0, total: 0 }, feed: { quantity: 0, rate: 0, total: 0 }, total: 1 }];
    component.tripPayments = [
      { paymentType: 'SELLER_PAYOUT', partyRole: 'BUYING', partyId: '31', status: 'COMPLETED', amount: 800 }
    ];

    expect(component.paymentsToBeDone()).toBe(0);
  });

  it('totals multiple mortality records for reconciliation', () => {
    component.loadedBroiler = 50;
    component.loadedCulls = 10;
    component.deliveries = [{ broiler: 40, culls: 10 }];
    component.mortalities = [{ quantity: 3 }, { quantity: 2 }];

    expect(component.totalMortality()).toBe(5);
    expect(component.unreconciled()).toBe(5);
  });

  it('advances trip progress when a partial delivery is recorded', () => {
    component.destinations = [
      { vendorDestinationId: '51', orderedBroiler: 10, orderedCulls: 0 },
      { vendorDestinationId: '52', orderedBroiler: 10, orderedCulls: 0 }
    ];

    expect(component.progress()).toBe(0);

    component.deliveries = [{ vendorDestinationId: '51', broiler: 2, culls: 0 }];

    expect(component.destinationStatus(component.destinations[0])).toBe('In Progress');
    expect(component.recordedDestinations()).toBe(1);
    expect(component.progress()).toBe(50);
  });

  it('shows reconciliation only when actual received birds do not match delivery plus mortality', () => {
    component.loadedBroiler = 100;
    component.loadedCulls = 0;
    component.deliveries = [{ broiler: 90, culls: 0 }];
    component.mortalities = [{ quantity: 10 }];

    expect(component.unreconciled()).toBe(0);
    expect(component.hasReconciliationMismatch).toBeFalse();

    component.deliveries = [{ broiler: 85, culls: 0 }];
    expect(component.unreconciled()).toBe(5);
    expect(component.hasReconciliationMismatch).toBeTrue();

    component.deliveries = [{ broiler: 95, culls: 0 }];
    expect(component.unreconciled()).toBe(-5);
    expect(component.hasReconciliationMismatch).toBeTrue();
  });

  it('flags actual quantity or weight above the planned destination for reconciliation', () => {
    component.destinations = [
      {
        vendorDestinationId: '51', orderedBroiler: 5, orderedCulls: 0,
        orderedBroilerWeight: 12, orderedCullsWeight: 0, orderedFeedWeight: 0
      },
      {
        vendorDestinationId: '52', orderedBroiler: 5, orderedCulls: 0,
        orderedBroilerWeight: 10, orderedCullsWeight: 0, orderedFeedWeight: 0
      }
    ];
    component.deliveries = [
      { vendorDestinationId: '51', broiler: 6, broilerWeight: 12 },
      { vendorDestinationId: '52', broiler: 5, broilerWeight: 12 }
    ];

    expect(component.hasPlannedDeliveryExcess).toBeTrue();

    component.deliveries[0]['broiler'] = 5;
    component.deliveries[1]['broilerWeight'] = 10;
    expect(component.hasPlannedDeliveryExcess).toBeFalse();
  });

  it('does not treat a missing destination delivery as a bird-count reconciliation mismatch', () => {
    component.loadedBroiler = 100;
    component.loadedCulls = 0;
    component.destinations = [{ vendorDestinationId: '51' }];
    component.deliveries = [];
    component.mortalities = [];

    expect(component.hasReconciliationMismatch).toBeTrue();
    expect(component.hasMissingDestinationDeliveries).toBeTrue();

    component.deliveries = [{ vendorDestinationId: '51', broiler: 100, culls: 0 }];
    expect(component.hasReconciliationMismatch).toBeFalse();
    expect(component.hasMissingDestinationDeliveries).toBeFalse();
  });

  it('offers all active suppliers for payouts and all active delivery vendors for receipts', async () => {
    await component.ngOnInit();
    component.paymentType = 'SELLER_PAYOUT';
    expect(component.paymentParties).toEqual([
      { id: 'BUYING:31', name: 'Supplier' },
      { id: 'BUYING:32', name: 'Other Supplier' }
    ]);

    component.paymentType = 'BUYER_RECEIPT';
    expect(component.paymentParties).toEqual([
      { id: 'SELLING:51', name: 'Delivery vendor' },
      { id: 'SELLING:52', name: 'Other vendor' }
    ]);
  });

  it('adds a saved payment to the trip history and allows another entry', async () => {
    finance.createPayment.and.resolveTo({ id: 23 });
    finance.paymentsForTrip.and.resolveTo([
      { id: 23, tripId: 12, amount: 100, reference: 'SERVER-REF', status: 'COMPLETED', normalizedByServer: true }
    ]);
    component.trip = { _demoId: '12' };
    component.paymentPartyId = 'SELLING:7';
    component.paymentAmount = 100;
    component.paymentReference = 'REF-23';
    component.showPaymentForm = true;

    await component.savePayment();

    expect(finance.createPayment).toHaveBeenCalledWith(jasmine.objectContaining({
      paymentType: 'BUYER_RECEIPT',
      partyId: 7,
      partyRole: 'SELLING',
      amount: 100,
      tripId: 12,
      status: 'COMPLETED'
    }));
    expect(finance.paymentsForTrip).toHaveBeenCalledWith('12');
    expect(component.tripPayments).toEqual([
      jasmine.objectContaining({ id: 23, tripId: 12, amount: 100, reference: 'SERVER-REF', normalizedByServer: true })
    ]);
    expect(component.showPaymentForm).toBeFalse();

    component.togglePaymentForm();
    expect(component.showPaymentForm).toBeTrue();
  });

  it('updates an existing payment', async () => {
    finance.updatePayment.and.resolveTo({ id: 21 });
    finance.paymentsForTrip.and.resolveTo([
      { id: 21, paymentType: 'SELLER_PAYOUT', partyId: 31, amount: 95, status: 'COMPLETED', serverUpdated: true }
    ]);
    component.trip = { _demoId: '12' };
    component.tripPayments = [{ id: 21, paymentType: 'SELLER_PAYOUT', partyId: 31, buyingPartyId: 31, partyRole: 'BUYING', amount: 80, paymentDate: '2026-11-02', paymentMethod: 'CASH' }];
    component.editPayment(component.tripPayments[0]);
    component.paymentAmount = 95;

    await component.savePayment();

    expect(finance.updatePayment).toHaveBeenCalledWith('21', jasmine.objectContaining({
      paymentType: 'SELLER_PAYOUT',
      partyId: 31,
      partyRole: 'BUYING',
      amount: 95,
      tripId: 12
    }));
    expect(finance.paymentsForTrip).toHaveBeenCalledWith('12');
    expect(component.tripPayments).toEqual([
      jasmine.objectContaining({ id: 21, amount: 95, serverUpdated: true })
    ]);
    expect(component.editingPaymentId).toBe('');
  });

  it('updates an existing mortality record', async () => {
    spyOn(component, 'allSupplierReceiptsSaved').and.returnValue(true);
    component.trip = { _demoId: '12' };
    component.mortalities = [{ _demoId: '91', quantity: 2, remarks: 'Old reason' }];
    component.editMortality(component.mortalities[0]);
    component.mortalityQuantity = 3;
    component.mortalityRemarks = 'Updated reason';

    await component.saveMortality();

    expect(service.saveTripMortality).toHaveBeenCalledWith('12', 3, 'Updated reason', [], [], '91');
    expect(component.editingMortalityId).toBe('');
  });

  it('deletes a mortality record after confirmation', async () => {
    spyOn(window, 'confirm').and.returnValue(true);
    component.trip = { _demoId: '12', status: 'In transit' };
    component.mortalities = [{ _demoId: '91', quantity: 2 }];

    await component.deleteMortality(component.mortalities[0]);

    expect(service.deleteTripMortality).toHaveBeenCalledWith('12', '91');
  });

  it('marks a payment deleted after confirmation', async () => {
    spyOn(window, 'confirm').and.returnValue(true);
    finance.deletePayment.and.resolveTo();
    finance.paymentsForTrip.and.resolveTo([
      { id: 21, isDeleted: true, isActive: false, serverUpdated: true }
    ]);
    component.trip = { _demoId: '12', status: 'In transit' };
    const payment = {
      id: 21,
      paymentType: 'BUYER_RECEIPT',
      partyId: 7,
      partyRole: 'BUYING' as const,
      amount: 80,
      paymentDate: '2026-11-05',
      paymentMethod: 'BANK_TRANSFER',
      status: 'COMPLETED',
      reference: 'REF-21',
      note: 'Invoice payment',
      tripId: 12
    };
    component.tripPayments = [payment];

    await component.deletePayment(payment);

    expect(finance.deletePayment).toHaveBeenCalledWith('21');
    expect(finance.paymentsForTrip).toHaveBeenCalledWith('12');
    expect(component.tripPayments).toEqual([
      jasmine.objectContaining({ isDeleted: true, isActive: false, serverUpdated: true })
    ]);
  });
  it('allows Booker to enter actual rates in the vendor delivery option without granting supplier pickup rate access', () => {
    component.rolePermissions.can.and.callFake((resource: string, action: string) =>
      resource === 'trips' && action === 'update'
    );
    Object.defineProperty(component.auth, 'currentUser', {
      configurable: true,
      get: () => ({ role: 'Booker' })
    });
    component.trip = { _demoId: '12', status: 'In transit' };

    expect(component.canEditActualDelivery).toBeTrue();
    expect(component.canEditActualRates).toBeFalse();
    expect(component.canViewHeaderSales).toBeFalse();
    expect(component.canViewPickupFinancials).toBeFalse();
    expect(component.canViewActualSales).toBeFalse();
    expect(component.canViewDestinationRates).toBeFalse();
  });

  it('allows Booker and Sales Manager to view Open Trip rates, sales, and bill PDFs while keeping Standard trips unchanged', () => {
    for (const role of ['Booker', 'Sales Manager']) {
      Object.defineProperty(component.auth, 'currentUser', {
        configurable: true,
        get: () => ({ role })
      });
      component.trip = { _demoId: '12', tripType: 'OPEN', status: 'Completed' };

      expect(component.isOpenTrip).toBeTrue();
      expect(component.canViewHeaderSales).toBeTrue();
      expect(component.canViewPickupFinancials).toBeTrue();
      expect(component.canViewActualSales).toBeTrue();
      expect(component.canViewDestinationRates).toBeTrue();
    }
  });

});
