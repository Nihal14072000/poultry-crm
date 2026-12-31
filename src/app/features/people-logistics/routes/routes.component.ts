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

export interface RouteRecord {
  id: number;
  name: string;
  billPrefix?: string | null;
  billSequence?: number | null;
  isActive?: boolean;
  isDeleted?: boolean;
  createDate?: string;
  updatedDate?: string;
}

@Component({
  selector: 'app-routes',
  standalone: true,
  imports: [CommonModule, FormsModule, StatusPillPipe],
  templateUrl: './routes.component.html',
  styleUrl: './routes.component.css'
})
export class RoutesComponent implements OnInit {
  private readonly baseUrl = `${environment.apiUrl.replace(/\/+$/, '')}/routes`;

  routes: RouteRecord[] = [];
  loading = true;
  saving = false;
  error = '';
  query = '';
  statusFilter = '';

  editingId: number | null = null;
  name = '';
  billPrefix = '';
  billSequence: number | null = 0;
  isActive = true;

  constructor(
    private readonly http: HttpClient,
    private readonly rolePermissions: RolePermissionService,
    private readonly toast: ToastService,
    private readonly tripApi: TripApiService
  ) {}

  get canCreate(): boolean {
    return this.rolePermissions.can('routes', 'create');
  }

  get canUpdate(): boolean {
    return this.rolePermissions.can('routes', 'update');
  }

  get canDelete(): boolean {
    return this.rolePermissions.can('routes', 'delete');
  }

  get canSubmitForm(): boolean {
    return this.editingId !== null ? this.canUpdate : this.canCreate;
  }

  get filteredRoutes(): RouteRecord[] {
    const q = this.query.trim().toLowerCase();
    return this.routes.filter((item) => {
      if (item.isDeleted === true) return false;
      const activeLabel = item.isActive === false ? 'Inactive' : 'Active';
      if (this.statusFilter && activeLabel !== this.statusFilter) return false;
      if (q) {
        const nameMatch = String(item.name ?? '').toLowerCase().includes(q);
        const prefixMatch = String(item.billPrefix ?? '').toLowerCase().includes(q);
        if (!nameMatch && !prefixMatch) return false;
      }
      return true;
    });
  }

  async ngOnInit(): Promise<void> {
    await this.loadRoutes();
  }

  async loadRoutes(): Promise<void> {
    this.loading = true;
    this.error = '';
    try {
      const rows = await firstValueFrom(this.http.get<RouteRecord[]>(this.baseUrl));
      this.routes = (rows ?? []).filter((item) => item.isDeleted !== true);
    } catch (err) {
      const httpErr = err as HttpErrorResponse;
      this.error = httpErr.error?.message || httpErr.message || 'Unable to load routes.';
    } finally {
      this.loading = false;
    }
  }

  startEdit(item: RouteRecord): void {
    if (!this.canUpdate) return;
    this.editingId = item.id;
    this.name = String(item.name ?? '');
    this.billPrefix = String(item.billPrefix ?? '');
    this.billSequence = item.billSequence ?? 0;
    this.isActive = item.isActive !== false;
    this.error = '';
  }

  cancelEdit(): void {
    this.editingId = null;
    this.name = '';
    this.billPrefix = '';
    this.billSequence = 0;
    this.isActive = true;
    this.error = '';
  }

  async saveRoute(): Promise<void> {
    if (!this.canSubmitForm || this.saving) return;
    const trimmed = this.name.trim();
    if (!trimmed) {
      this.error = 'Route name is required.';
      return;
    }
    const normalizedPrefix = this.billPrefix.trim().toUpperCase();
    if (normalizedPrefix.length > 20) {
      this.error = 'Bill prefix must be at most 20 characters.';
      return;
    }
    const seqNum = this.billSequence === null || this.billSequence === undefined
      ? 0
      : Math.trunc(Number(this.billSequence));
    if (!Number.isFinite(seqNum) || seqNum < 0) {
      this.error = 'Last sequence must be 0 or greater.';
      return;
    }
    this.saving = true;
    this.error = '';
    try {
      const payload = {
        ...(this.editingId !== null ? { id: this.editingId } : {}),
        name: trimmed,
        billPrefix: normalizedPrefix || null,
        billSequence: seqNum,
        isActive: this.isActive,
        isDeleted: false
      };
      if (this.editingId !== null) {
        await firstValueFrom(this.http.put<RouteRecord>(`${this.baseUrl}/${this.editingId}`, payload));
        this.toast.success('Route updated.');
      } else {
        await firstValueFrom(this.http.post<RouteRecord>(this.baseUrl, payload));
        this.toast.success('Route created.');
      }
      this.tripApi.invalidateRoutesCache();
      this.cancelEdit();
      await this.loadRoutes();
    } catch (err) {
      const httpErr = err as HttpErrorResponse;
      this.error = httpErr.error?.message || httpErr.message || 'Unable to save route.';
    } finally {
      this.saving = false;
    }
  }

  async deleteRoute(item: RouteRecord): Promise<void> {
    if (!this.canDelete || this.saving) return;
    if (!window.confirm(`Delete route "${item.name}"?`)) return;
    this.saving = true;
    this.error = '';
    try {
      await firstValueFrom(this.http.delete<void>(`${this.baseUrl}/${item.id}`));
      if (this.editingId === item.id) {
        this.cancelEdit();
      }
      this.tripApi.invalidateRoutesCache();
      this.toast.success('Route deleted.');
      await this.loadRoutes();
    } catch (err) {
      const httpErr = err as HttpErrorResponse;
      this.error = httpErr.error?.message || httpErr.message || 'Unable to delete route.';
    } finally {
      this.saving = false;
    }
  }
}
