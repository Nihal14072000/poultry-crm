import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, Optional } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  PartyDirectoryRecord,
  PartyMergeExecuteResponse,
  PartyMergePreviewResponse,
  TripApiService
} from '../../../common/services/trip-api.service';
import { RolePermissionService } from '../../../common/services/role-permission.service';
import { PartyLoadingSkeletonComponent } from './party-loading-skeleton.component';
import { ToastService } from '../../../common/services/toast.service';
import { SessionAuthService } from '../../../common/services/session-auth.service';
import { TenantConfigService } from '../../../common/services/tenant-config.service';

type PartyType = 'buying' | 'selling';

@Component({
  selector: 'app-party-directory',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, PartyLoadingSkeletonComponent],
  templateUrl: './party-directory.component.html',
  styleUrl: './party-directory.component.css'
})
export class PartyDirectoryComponent implements OnInit, OnDestroy {
  title = '';
  partyType: PartyType = 'buying';
  records: PartyDirectoryRecord[] = [];
  loading = true;
  errorMessage = '';
  searchTerm = '';
  private searchTimer?: ReturnType<typeof setTimeout>;
  page = 0;
  pageSize = 10;
  totalElements = 0;
  totalPages = 0;
  saving = false;
  editorOpen = false;
  editorMode: 'create' | 'edit' = 'create';
  editingParty?: PartyDirectoryRecord;
  deleteCandidate?: PartyDirectoryRecord;
  actionError = '';
  formError = '';
  partyForm = { name: '', contact: '', location: '', outstanding: 0, isActive: true };

  constructor(
    private readonly route: ActivatedRoute,
    private readonly tripApi: TripApiService,
    private readonly rolePermissions: RolePermissionService,
    private readonly toast: ToastService,
    @Optional() private readonly auth?: SessionAuthService,
    @Optional() private readonly tenantConfig?: TenantConfigService
  ) {}

  ngOnInit(): void {
    this.title = this.route.snapshot.data['title'];
    this.partyType = this.route.snapshot.data['partyType'];
    void this.tenantConfig?.ensureLoaded();
    void this.loadParties();
  }

  ngOnDestroy(): void {
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
    }
  }

  onSearchChange(value: string): void {
    this.searchTerm = value;
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
    }
    this.searchTimer = setTimeout(() => {
      void this.loadParties(0);
    }, 250);
  }

  clearSearch(): void {
    if (!this.searchTerm) return;
    this.searchTerm = '';
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
    }
    void this.loadParties(0);
  }

  mergeOpen = false;
  mergeLoadingParties = false;
  mergePartiesList: PartyDirectoryRecord[] = [];
  mergePartyAId: number | null = null;
  mergePartyBId: number | null = null;
  mergeKeep: 'A' | 'B' = 'B';
  mergePreview?: PartyMergePreviewResponse;
  mergePreviewLoading = false;
  mergeSubmitting = false;
  mergeError = '';

  private mergePreviewSeq = 0;

  get canCreate(): boolean {
    return this.rolePermissions.can(this.permissionResource, 'create');
  }

  get canMerge(): boolean {
    const role = this.auth?.currentUser?.role?.trim() ?? '';
    const isAdmin = role === 'Organization Admin' || role.toUpperCase() === 'ORG_ADMIN';
    return isAdmin && !!this.tenantConfig?.isFeatureEnabled('party_merge_enabled');
  }

  get mergeSourcePartyId(): number | null {
    return this.mergeKeep === 'A' ? this.mergePartyBId : this.mergePartyAId;
  }

  get mergeTargetPartyId(): number | null {
    return this.mergeKeep === 'A' ? this.mergePartyAId : this.mergePartyBId;
  }

  get canSubmitMerge(): boolean {
    return (
      this.canMerge &&
      !this.mergeSubmitting &&
      !this.mergePreviewLoading &&
      !!this.mergePreview &&
      this.mergeSourcePartyId !== null &&
      this.mergeTargetPartyId !== null &&
      this.mergeSourcePartyId !== this.mergeTargetPartyId
    );
  }

  async openMerge(): Promise<void> {
    if (!this.canMerge) return;
    this.mergeOpen = true;
    this.mergeLoadingParties = true;
    this.mergePartiesList = [];
    this.mergePartyAId = null;
    this.mergePartyBId = null;
    this.mergeKeep = 'B';
    this.mergePreview = undefined;
    this.mergeError = '';
    try {
      const parties =
        this.partyType === 'buying'
          ? await this.tripApi.getBuyingParties()
          : await this.tripApi.getSellingParties();
      this.mergePartiesList = [...parties]
        .filter((party) => !party.isDeleted)
        .sort((left, right) => left.name.localeCompare(right.name));
    } catch (error) {
      this.mergeError = error instanceof Error ? error.message : 'Unable to load parties for merge.';
    } finally {
      this.mergeLoadingParties = false;
    }
  }

  closeMerge(): void {
    if (this.mergeSubmitting) return;
    this.mergeOpen = false;
    this.mergePreview = undefined;
    this.mergeError = '';
  }

  onSelectMergePartyA(event: Event): void {
    const parsed = Number((event.target as HTMLSelectElement).value);
    this.mergePartyAId = Number.isFinite(parsed) && parsed > 0 ? parsed : null;
    void this.refreshMergePreview();
  }

  onSelectMergePartyB(event: Event): void {
    const parsed = Number((event.target as HTMLSelectElement).value);
    this.mergePartyBId = Number.isFinite(parsed) && parsed > 0 ? parsed : null;
    void this.refreshMergePreview();
  }

  setMergeKeep(keep: 'A' | 'B'): void {
    if (this.mergeKeep === keep) return;
    this.mergeKeep = keep;
    void this.refreshMergePreview();
  }

  async refreshMergePreview(): Promise<void> {
    const seq = ++this.mergePreviewSeq;
    this.mergePreview = undefined;
    this.mergeError = '';
    const sourceId = this.mergeSourcePartyId;
    const targetId = this.mergeTargetPartyId;
    if (sourceId === null || targetId === null) return;
    if (sourceId === targetId) {
      this.mergeError = 'Select two different parties to merge.';
      return;
    }
    this.mergePreviewLoading = true;
    try {
      const preview = await this.tripApi.previewPartyMerge(this.partyType, sourceId, targetId);
      if (seq !== this.mergePreviewSeq) return;
      this.mergePreview = preview;
    } catch (error) {
      if (seq !== this.mergePreviewSeq) return;
      this.mergeError = this.extractHttpErrorMessage(error, 'Unable to load merge preview.');
    } finally {
      if (seq === this.mergePreviewSeq) {
        this.mergePreviewLoading = false;
      }
    }
  }

  async confirmMerge(): Promise<void> {
    const sourceId = this.mergeSourcePartyId;
    const targetId = this.mergeTargetPartyId;
    if (!this.canSubmitMerge || sourceId === null || targetId === null) return;
    this.mergeSubmitting = true;
    this.mergeError = '';
    try {
      const result: PartyMergeExecuteResponse = await this.tripApi.mergeParties(
        this.partyType,
        sourceId,
        targetId
      );
      this.mergeOpen = false;
      this.mergePreview = undefined;
      this.toast.success(
        `Merged "${result.sourcePartyName}" into "${result.targetPartyName}"` +
          (result.collidingTripsHandled > 0
            ? ` (${result.collidingTripsHandled} same-trip collision(s) resolved).`
            : '.')
      );
      await this.loadParties();
    } catch (error) {
      this.mergeError = this.extractHttpErrorMessage(error, 'Failed to merge parties.');
    } finally {
      this.mergeSubmitting = false;
    }
  }

  formatAmount(value: number | null | undefined): string {
    const num = Number(value ?? 0);
    return Number.isFinite(num)
      ? num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : '0.00';
  }

  private extractHttpErrorMessage(error: unknown, fallback: string): string {
    const httpErr = error as { error?: { message?: string; detail?: string } | string; message?: string } | null;
    if (httpErr?.error && typeof httpErr.error === 'object') {
      if (typeof httpErr.error.message === 'string' && httpErr.error.message.trim()) {
        return httpErr.error.message;
      }
      if (typeof httpErr.error.detail === 'string' && httpErr.error.detail.trim()) {
        return httpErr.error.detail;
      }
    }
    if (typeof httpErr?.error === 'string' && httpErr.error.trim()) {
      return httpErr.error;
    }
    return error instanceof Error && error.message ? error.message : fallback;
  }

  get canUpdate(): boolean {
    return this.rolePermissions.can(this.permissionResource, 'update');
  }

  get canDelete(): boolean {
    return this.rolePermissions.can(this.permissionResource, 'delete');
  }

  private get permissionResource(): string {
    return this.partyType === 'buying' ? 'suppliers' : 'vendor-destinations';
  }

  openCreate(): void {
    if (!this.canCreate) return;
    this.editorMode = 'create';
    this.editingParty = undefined;
    this.partyForm = { name: '', contact: '', location: '', outstanding: 0, isActive: true };
    this.formError = '';
    this.editorOpen = true;
  }

  openEdit(party: PartyDirectoryRecord): void {
    if (!this.canUpdate || party['isDeleted'] === true) return;
    this.editorMode = 'edit';
    this.editingParty = party;
    this.partyForm = {
      name: String(party['name'] ?? ''),
      contact: String(party['contact'] ?? ''),
      location: String(party['location'] ?? ''),
      outstanding: party['outstanding'] ?? 0,
      isActive: party['isActive'] === true
    };
    this.formError = '';
    this.actionError = '';
    this.editorOpen = true;
  }

  closeEditor(): void {
    if (this.saving) return;
    this.editorOpen = false;
    this.editingParty = undefined;
    this.formError = '';
  }

  async createParty(): Promise<void> {
    if (this.editorMode === 'create' ? !this.canCreate : !this.canUpdate) return;
    if (this.editorMode === 'edit' && !this.editingParty) return;
    const party = {
      name: this.partyForm.name.trim(),
      contact: this.partyForm.contact.trim(),
      location: this.partyForm.location.trim(),
      outstanding: this.partyForm.outstanding,
      isActive: this.partyForm.isActive
    };
    if (!party.name) {
      this.formError = 'Enter a party name.';
      return;
    }

    this.saving = true;
    this.formError = '';
    this.actionError = '';
    try {
      if (this.editorMode === 'edit' && this.editingParty) {
        await this.tripApi.updateParty(this.partyType, String(this.editingParty['_demoId']), {
          ...party,
          isDeleted: false
        });
      } else {
        await this.tripApi.createParty(this.partyType, party);
      }
      this.editorOpen = false;
      this.editingParty = undefined;
      this.toast.success(`${this.title} ${this.editorMode === 'edit' ? 'updated' : 'added'} successfully.`);
      await this.loadParties();
    } catch {
      this.formError = `The party could not be ${this.editorMode === 'edit' ? 'updated' : 'saved'}. Please try again.`;
    } finally {
      this.saving = false;
    }
  }

  requestDelete(party: PartyDirectoryRecord): void {
    if (!this.canDelete || party['isDeleted'] === true) return;
    this.deleteCandidate = party;

    this.actionError = '';
  }

  cancelDelete(): void {
    if (this.saving) return;
    this.deleteCandidate = undefined;
    this.actionError = '';
  }

  async deleteParty(): Promise<void> {
    const party = this.deleteCandidate;
    const id = String(party?.['_demoId'] ?? '');
    if (!party || !id || !this.canDelete || party['isDeleted'] === true) return;

    this.saving = true;
    this.actionError = '';

    try {
      await this.tripApi.updateParty(this.partyType, id, {
        name: String(party['name'] ?? ''),
        contact: String(party['contact'] ?? ''),
        location: String(party['location'] ?? ''),
        outstanding: party['outstanding'] ?? 0,
        isActive: false,
        isDeleted: true
      });
      this.deleteCandidate = undefined;
      this.toast.success(`${this.title} deleted successfully.`);
      await this.loadParties();
    } catch {
      this.actionError = 'The party could not be deleted. Please try again.';
    } finally {
      this.saving = false;
    }
  }

  get rangeStart(): number {
    return this.totalElements === 0 ? 0 : this.page * this.pageSize + 1;
  }

  get rangeEnd(): number {
    return Math.min((this.page + 1) * this.pageSize, this.totalElements);
  }

  async changePageSize(size: number): Promise<void> {
    this.pageSize = Number(size) || 10;
    await this.loadParties(0);
  }

  async loadParties(targetPage = this.page): Promise<void> {
    this.loading = true;
    this.errorMessage = '';
    try {
      const result = await this.tripApi.getPartiesPage(this.partyType, targetPage, this.pageSize, this.searchTerm);
      this.records = result.items;
      this.page = result.page;
      this.pageSize = result.size;
      this.totalElements = result.totalElements;
      this.totalPages = result.totalPages;
    } catch {
      this.errorMessage = `We could not load ${this.title.toLowerCase()}. Please refresh to try again.`;
    } finally {
      this.loading = false;
    }
  }
}
