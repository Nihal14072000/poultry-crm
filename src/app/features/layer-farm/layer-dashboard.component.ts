import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ExecutiveDashboardView, LayerCommerceApiService } from '../../common/services/layer-commerce-api.service';
import { ToastService } from '../../common/services/toast.service';

@Component({
  selector: 'app-layer-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './layer-dashboard.component.html',
  styleUrl: './layer-farm.css'
})
export class LayerDashboardComponent implements OnInit {
  loading = false;
  preset: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY' | 'CUSTOM' = 'DAILY';
  fromDate = new Date().toISOString().slice(0, 10);
  toDate = new Date().toISOString().slice(0, 10);
  dashboard: ExecutiveDashboardView | null = null;

  constructor(
    private readonly api: LayerCommerceApiService,
    private readonly toast: ToastService
  ) {}

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  async setPreset(p: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY'): Promise<void> {
    this.preset = p;
    const now = new Date();
    const to = now.toISOString().slice(0, 10);
    let from = to;
    if (p === 'WEEKLY') {
      const d = new Date(now);
      d.setDate(d.getDate() - 6);
      from = d.toISOString().slice(0, 10);
    } else if (p === 'MONTHLY') {
      from = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
    } else if (p === 'YEARLY') {
      const fyYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
      from = `${fyYear}-04-01`;
    }
    this.fromDate = from;
    this.toDate = to;
    await this.load();
  }

  async load(): Promise<void> {
    this.loading = true;
    try {
      this.dashboard = await this.api.getDashboard(this.fromDate, this.toDate);
    } catch {
      this.toast.error('Failed to load Layer ERP dashboard.');
    } finally {
      this.loading = false;
    }
  }
}
