import { CommonModule } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { StatusPillPipe } from '../../../common/pipes/status-pill.pipe';
import { RolePermissionService } from '../../../common/services/role-permission.service';
import { ToastService } from '../../../common/services/toast.service';
import { TripApiService } from '../../../common/services/trip-api.service';

export interface OrderTypeRecord {
  id: number;
  name: string;
  isActive?: boolean;
  isDeleted?: boolean;
  createDate?: string;
  updatedDate?: string;
}

@Component({
  selector: 'app-order-types',
  standalone: true,
  imports: [CommonModule, FormsModule, StatusPillPipe],
  templateUrl: './order-types.component.html',
  styleUrl: './order-types.component.css'
})
export class OrderTypesComponent implements OnInit {
  private readonly baseUrl = `${environment.apiUrl.replace(/\/+$/, '')}/order-types`;

  orderTypes: OrderTypeRecord[] = [];
  loading = true;
  saving = false;
  error = '';
  query = '';
  statusFilter = '';

  editingId: number | null = null;
  name = '';
  isActive = true;

  constructor(
    private readonly http: HttpClient,
    private readonly rolePermissions: RolePermissionService,
    private readonly toast: ToastService,
    private readonly tripApi: TripApiService
  ) {}

  get canCreate(): boolean {
    return this.rolePermissions.can('order-types', 'create');
  }

  get canUpdate(): boolean {
    return this.rolePermissions.can('order-types', 'update');
  }

  get canDelete(): boolean {
    return this.rolePermissions.can('order-types', 'delete');
  }

  get canSubmitForm(): boolean {
    return this.editingId !== null ? this.canUpdate : this.canCreate;
  }

  get filteredOrderTypes(): OrderTypeRecord[] {
    const q = this.query.trim().toLowerCase();
    return this.orderTypes.filter((item) => {
      if (item.isDeleted === true) return false;
      const activeLabel = item.isActive === false ? 'Inactive' : 'Active';
      if (this.statusFilter && activeLabel !== this.statusFilter) return false;
      if (q && !String(item.name ?? '').toLowerCase().includes(q)) return false;
      return true;
    });
  }

  async ngOnInit(): Promise<void> {
    await this.loadOrderTypes();
  }

  async loadOrderTypes(): Promise<void> {
    this.loading = true;
    this.error = '';
    try {
      const rows = await firstValueFrom(this.http.get<OrderTypeRecord[]>(this.baseUrl));
      this.orderTypes = (rows ?? []).filter((item) => item.isDeleted !== true);
    } catch (err) {
      const httpErr = err as HttpErrorResponse;
      this.error = httpErr.error?.message || httpErr.message || 'Unable to load order types.';
    } finally {
      this.loading = false;
    }
  }

  startEdit(item: OrderTypeRecord): void {
    if (!this.canUpdate) return;
    this.editingId = item.id;
    this.name = String(item.name ?? '');
    this.isActive = item.isActive !== false;
    this.error = '';
  }

  cancelEdit(): void {
    this.editingId = null;
    this.name = '';
    this.isActive = true;
    this.error = '';
  }

  async saveOrderType(): Promise<void> {
    if (!this.canSubmitForm || this.saving) return;
    const trimmed = this.name.trim();
    if (!trimmed) {
      this.error = 'Order type name is required.';
      return;
    }
    this.saving = true;
    this.error = '';
    try {
      const payload = {
        ...(this.editingId !== null ? { id: this.editingId } : {}),
        name: trimmed,
        isActive: this.isActive,
        isDeleted: false
      };
      if (this.editingId !== null) {
        await firstValueFrom(this.http.put<OrderTypeRecord>(`${this.baseUrl}/${this.editingId}`, payload));
        this.toast.success('Order type updated.');
      } else {
        await firstValueFrom(this.http.post<OrderTypeRecord>(this.baseUrl, payload));
        this.toast.success('Order type created.');
      }
      this.tripApi.invalidateOrderTypesCache();
      this.cancelEdit();
      await this.loadOrderTypes();
    } catch (err) {
      const httpErr = err as HttpErrorResponse;
      this.error = httpErr.error?.message || httpErr.message || 'Unable to save order type.';
    } finally {
      this.saving = false;
    }
  }

  async deleteOrderType(item: OrderTypeRecord): Promise<void> {
    if (!this.canDelete || this.saving) return;
    if (!window.confirm(`Delete order type "${item.name}"?`)) return;
    this.saving = true;
    this.error = '';
    try {
      await firstValueFrom(this.http.delete<void>(`${this.baseUrl}/${item.id}`));
      if (this.editingId === item.id) {
        this.cancelEdit();
      }
      this.tripApi.invalidateOrderTypesCache();
      this.toast.success('Order type deleted.');
      await this.loadOrderTypes();
    } catch (err) {
      const httpErr = err as HttpErrorResponse;
      this.error = httpErr.error?.message || httpErr.message || 'Unable to delete order type.';
    } finally {
      this.saving = false;
    }
  }
}
