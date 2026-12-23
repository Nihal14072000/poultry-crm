import { ActivatedRoute } from '@angular/router';
import { RolePermissionService } from '../../../common/services/role-permission.service';
import { PartyDirectoryRecord, TripApiService } from '../../../common/services/trip-api.service';
import { PartyDirectoryComponent } from './party-directory.component';

describe('PartyDirectoryComponent', () => {
  let tripApi: jasmine.SpyObj<TripApiService>;
  let permissions: jasmine.SpyObj<RolePermissionService>;
  let component: PartyDirectoryComponent;

  beforeEach(() => {
    tripApi = jasmine.createSpyObj<TripApiService>('TripApiService', ['getBuyingParties', 'getSellingParties', 'createParty', 'updateParty']);
    tripApi.createParty.and.resolveTo();
    tripApi.updateParty.and.resolveTo();
    permissions = jasmine.createSpyObj<RolePermissionService>('RolePermissionService', ['can']);
    permissions.can.and.returnValue(true);
    component = new PartyDirectoryComponent({} as ActivatedRoute, tripApi, permissions);
  });

  it('loads buying parties from the buying-party endpoint', async () => {
    const records: PartyDirectoryRecord[] = [{
      _demoId: '1', id: 1, name: 'Supplier', contact: '', location: '',
      isActive: false, isDeleted: false, status: 'Inactive'
    }];
    tripApi.getBuyingParties.and.resolveTo(records);
    component.partyType = 'buying';

    await component.loadParties();

    expect(component.records).toEqual(records);
    expect(tripApi.getBuyingParties).toHaveBeenCalled();
    expect(tripApi.getSellingParties).not.toHaveBeenCalled();
  });

  it('loads selling parties from the selling-party endpoint', async () => {
    const records: PartyDirectoryRecord[] = [{
      _demoId: '2', id: 2, name: 'Buyer', contact: '', location: '',
      isActive: true, isDeleted: false, status: 'Active'
    }];
    tripApi.getSellingParties.and.resolveTo(records);
    component.partyType = 'selling';

    await component.loadParties();

    expect(component.records).toEqual(records);
    expect(tripApi.getSellingParties).toHaveBeenCalled();
    expect(tripApi.getBuyingParties).not.toHaveBeenCalled();
  });

  it('creates a party using the selected party type and reloads the directory', async () => {
    tripApi.getBuyingParties.and.resolveTo([]);
    component.partyType = 'buying';
    component.title = 'Buying parties';
    component.partyForm = { name: '  Farm supplier  ', contact: '  Pat  ', location: '  Nashik  ', outstanding: 275.5, isActive: true };

    await component.createParty();

    expect(tripApi.createParty).toHaveBeenCalledWith('buying', {
      name: 'Farm supplier', contact: 'Pat', location: 'Nashik', outstanding: 275.5, isActive: true
    });
    expect(tripApi.getBuyingParties).toHaveBeenCalled();
    expect(component.successMessage).toBe('Buying party added successfully.');
    expect(component.editorOpen).toBeFalse();
  });

  it('requires a party name before submitting', async () => {
    component.partyForm.name = '  ';

    await component.createParty();

    expect(component.formError).toBe('Enter a party name.');
    expect(tripApi.createParty).not.toHaveBeenCalled();
  });

  it('updates the selected party with edited fields', async () => {
    tripApi.getBuyingParties.and.resolveTo([]);
    component.partyType = 'buying';
    component.title = 'Buying parties';
    const party: PartyDirectoryRecord = {
      _demoId: '31', id: 31, name: 'Old name', contact: 'Pat', location: 'Nashik', outstanding: 250, isActive: true, isDeleted: false, status: 'Active'
    };
    component.openEdit(party);
    component.partyForm.name = 'New name';

    await component.createParty();

    expect(tripApi.updateParty).toHaveBeenCalledWith('buying', '31', {
      name: 'New name', contact: 'Pat', location: 'Nashik', outstanding: 250, isActive: true, isDeleted: false
    });
    expect(component.successMessage).toBe('Buying party updated successfully.');
  });

  it('soft-deletes a party through the update API', async () => {
    tripApi.getSellingParties.and.resolveTo([]);
    component.partyType = 'selling';
    component.deleteCandidate = {
      _demoId: '52', id: 52, name: 'Market buyer', contact: 'Desk', location: 'Pune', outstanding: 100, isActive: true, isDeleted: false, status: 'Active'
    };

    await component.deleteParty();

    expect(tripApi.updateParty).toHaveBeenCalledWith('selling', '52', {
      name: 'Market buyer', contact: 'Desk', location: 'Pune', outstanding: 100, isActive: false, isDeleted: true
    });
    expect(component.deleteCandidate).toBeUndefined();
  });

  it('allows party merge only for Organization Admin when party_merge_enabled is enabled', () => {
    type AuthParam = ConstructorParameters<typeof PartyDirectoryComponent>[4];
    type TenantParam = ConstructorParameters<typeof PartyDirectoryComponent>[5];
    type ToastParam = ConstructorParameters<typeof PartyDirectoryComponent>[3];
    const toastStub = { success: jasmine.createSpy('success') } as unknown as ToastParam;

    const nonAdmin = new PartyDirectoryComponent(
      {} as ActivatedRoute,
      tripApi,
      permissions,
      toastStub,
      { currentUser: { role: 'Booker' } } as unknown as AuthParam,
      { isFeatureEnabled: (flag: string) => flag === 'party_merge_enabled' } as unknown as TenantParam
    );
    expect(nonAdmin.canMerge).toBeFalse();

    const adminDisabled = new PartyDirectoryComponent(
      {} as ActivatedRoute,
      tripApi,
      permissions,
      toastStub,
      { currentUser: { role: 'Organization Admin' } } as unknown as AuthParam,
      { isFeatureEnabled: () => false } as unknown as TenantParam
    );
    expect(adminDisabled.canMerge).toBeFalse();

    const adminEnabled = new PartyDirectoryComponent(
      {} as ActivatedRoute,
      tripApi,
      permissions,
      toastStub,
      { currentUser: { role: 'Organization Admin' } } as unknown as AuthParam,
      { isFeatureEnabled: (flag: string) => flag === 'party_merge_enabled' } as unknown as TenantParam
    );
    expect(adminEnabled.canMerge).toBeTrue();
  });

  it('previews and executes party merge into the selected target party', async () => {
    type AuthParam = ConstructorParameters<typeof PartyDirectoryComponent>[4];
    type TenantParam = ConstructorParameters<typeof PartyDirectoryComponent>[5];
    type ToastParam = ConstructorParameters<typeof PartyDirectoryComponent>[3];
    const toastStub = { success: jasmine.createSpy('success') };
    const mergeApi = Object.create(tripApi) as TripApiService & {
      previewPartyMerge: jasmine.Spy;
      mergeParties: jasmine.Spy;
    };
    const previewResponse = {
      partyType: 'buying',
      sourcePartyId: 22,
      sourcePartyName: 'Duplicate Supplier',
      sourceOutstanding: 500,
      targetPartyId: 11,
      targetPartyName: 'Primary Supplier',
      targetOutstanding: 1200,
      plannedRelationsToMigrate: 2,
      actualRecordsToMigrate: 1,
      ordersToMigrate: 2,
      paymentsToMigrate: 1,
      expensesToMigrate: 0,
      settlementsToMigrate: 1,
      invoicesToMigrate: 0,
      layerTransactionsToMigrate: 0,
      collidingTripsCount: 1,
      collidingTrips: [{ tripId: 9, tripNumber: 'TR-009', tripDate: '2026-12-20' }],
      collidingOrdersToSoftDelete: 1,
      collidingPaymentsToSoftDelete: 1
    };
    mergeApi.previewPartyMerge = jasmine.createSpy('previewPartyMerge').and.resolveTo(previewResponse);
    mergeApi.mergeParties = jasmine.createSpy('mergeParties').and.resolveTo({
      partyType: 'buying',
      sourcePartyId: 22,
      sourcePartyName: 'Duplicate Supplier',
      targetPartyId: 11,
      targetPartyName: 'Primary Supplier',
      preservedOutstanding: 1200,
      collidingTripsHandled: 1,
      migratedTripRelations: 2,
      migratedOrders: 2,
      migratedActualRecords: 1,
      migratedPayments: 1,
      migratedExpenses: 0,
      migratedSettlements: 1,
      migratedInvoices: 0,
      migratedLayerTransactions: 0,
      softDeletedCollidingRecords: 3
    });
    tripApi.getBuyingParties.and.resolveTo([
      { _demoId: '11', id: 11, name: 'Primary Supplier', contact: '999', location: 'Pune', outstanding: 1200, isActive: true, isDeleted: false, status: 'Active' },
      { _demoId: '22', id: 22, name: 'Duplicate Supplier', contact: '888', location: 'Pune', outstanding: 500, isActive: true, isDeleted: false, status: 'Active' }
    ]);

    const mergeComponent = new PartyDirectoryComponent(
      {} as ActivatedRoute,
      mergeApi,
      permissions,
      toastStub as unknown as ToastParam,
      { currentUser: { role: 'Organization Admin' } } as unknown as AuthParam,
      { isFeatureEnabled: (flag: string) => flag === 'party_merge_enabled' } as unknown as TenantParam
    );
    mergeComponent.partyType = 'buying';

    await mergeComponent.openMerge();
    mergeComponent.mergePartyAId = 11;
    mergeComponent.mergePartyBId = 22;
    mergeComponent.mergeKeep = 'A';
    await mergeComponent.refreshMergePreview();

    expect(mergeApi.previewPartyMerge).toHaveBeenCalledWith('buying', 22, 11);
    expect(mergeComponent.mergePreview?.collidingTripsCount).toBe(1);
    expect(mergeComponent.canSubmitMerge).toBeTrue();

    await mergeComponent.confirmMerge();

    expect(mergeApi.mergeParties).toHaveBeenCalledWith('buying', 22, 11);
    expect(mergeComponent.mergeOpen).toBeFalse();
    expect(toastStub.success).toHaveBeenCalled();
  });
});
