import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  LayerEggGrade,
  LayerFarmApiService,
  LayerGodown,
  LayerItem,
  LayerItemCategory,
  LayerShed
} from '../../common/services/layer-farm-api.service';
import { ToastService } from '../../common/services/toast.service';

type MasterTab = 'sheds' | 'godowns' | 'items' | 'grades';

@Component({
  selector: 'app-layer-masters',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './layer-masters.component.html',
  styleUrl: './layer-farm.css'
})
export class LayerMastersComponent implements OnInit {
  tab: MasterTab = 'sheds';
  loading = false;
  saving = false;

  sheds: LayerShed[] = [];
  godowns: LayerGodown[] = [];
  items: LayerItem[] = [];
  grades: LayerEggGrade[] = [];
  itemCategoryFilter: '' | LayerItemCategory = '';

  shedForm: { id?: number; code: string; name: string; capacity: number; location: string; isActive: boolean } = {
    code: '', name: '', capacity: 0, location: '', isActive: true
  };
  godownForm: { id?: number; code: string; name: string; location: string; isActive: boolean } = {
    code: '', name: '', location: '', isActive: true
  };
  itemForm: {
    id?: number; sku: string; name: string; category: LayerItemCategory;
    unit: string; openingStock: number; minStockAlert: number; isActive: boolean;
  } = { sku: '', name: '', category: 'FEED', unit: 'kg', openingStock: 0, minStockAlert: 0, isActive: true };
  gradeForm: { id?: number; name: string; sortOrder: number; isDamage: boolean; isActive: boolean } = {
    name: '', sortOrder: 10, isDamage: false, isActive: true
  };

  constructor(
    private readonly api: LayerFarmApiService,
    private readonly toast: ToastService
  ) {}

  async ngOnInit(): Promise<void> {
    await this.loadAll();
  }

  get filteredItems(): LayerItem[] {
    if (!this.itemCategoryFilter) return this.items;
    return this.items.filter((i) => i.category === this.itemCategoryFilter);
  }

  async loadAll(): Promise<void> {
    this.loading = true;
    try {
      const [sheds, godowns, items, grades] = await Promise.all([
        this.api.listSheds(),
        this.api.listGodowns(),
        this.api.listItems(),
        this.api.listEggGrades()
      ]);
      this.sheds = sheds;
      this.godowns = godowns;
      this.items = items;
      this.grades = grades;
    } catch {
      this.toast.error('Failed to load Layer Farm master data.');
    } finally {
      this.loading = false;
    }
  }

  // --- Sheds ---

  editShed(s: LayerShed): void {
    this.shedForm = { id: s.id, code: s.code, name: s.name, capacity: s.capacity, location: s.location ?? '', isActive: s.isActive };
  }

  resetShed(): void {
    this.shedForm = { code: '', name: '', capacity: 0, location: '', isActive: true };
  }

  async saveShed(): Promise<void> {
    this.saving = true;
    try {
      await this.api.saveShed(this.shedForm);
      this.toast.success('Shed saved.');
      this.resetShed();
      this.sheds = await this.api.listSheds();
    } catch (e: unknown) {
      this.toast.error(this.extractError(e, 'Unable to save shed.'));
    } finally {
      this.saving = false;
    }
  }

  async deleteShed(s: LayerShed): Promise<void> {
    try {
      await this.api.deleteShed(s.id);
      this.toast.success('Shed deleted.');
      this.sheds = await this.api.listSheds();
    } catch (e: unknown) {
      this.toast.error(this.extractError(e, 'Unable to delete shed.'));
    }
  }

  // --- Godowns ---

  editGodown(g: LayerGodown): void {
    this.godownForm = { id: g.id, code: g.code, name: g.name, location: g.location ?? '', isActive: g.isActive };
  }

  resetGodown(): void {
    this.godownForm = { code: '', name: '', location: '', isActive: true };
  }

  async saveGodown(): Promise<void> {
    this.saving = true;
    try {
      await this.api.saveGodown(this.godownForm);
      this.toast.success('Godown saved.');
      this.resetGodown();
      this.godowns = await this.api.listGodowns();
    } catch (e: unknown) {
      this.toast.error(this.extractError(e, 'Unable to save godown.'));
    } finally {
      this.saving = false;
    }
  }

  async deleteGodown(g: LayerGodown): Promise<void> {
    try {
      await this.api.deleteGodown(g.id);
      this.toast.success('Godown deleted.');
      this.godowns = await this.api.listGodowns();
    } catch (e: unknown) {
      this.toast.error(this.extractError(e, 'Unable to delete godown.'));
    }
  }

  // --- Items ---

  editItem(i: LayerItem): void {
    this.itemForm = {
      id: i.id,
      sku: i.sku ?? '',
      name: i.name,
      category: i.category,
      unit: i.unit,
      openingStock: i.openingStock,
      minStockAlert: i.minStockAlert,
      isActive: i.isActive
    };
  }

  resetItem(): void {
    this.itemForm = { sku: '', name: '', category: 'FEED', unit: 'kg', openingStock: 0, minStockAlert: 0, isActive: true };
  }

  async saveItem(): Promise<void> {
    this.saving = true;
    try {
      await this.api.saveItem(this.itemForm);
      this.toast.success('Item saved.');
      this.resetItem();
      this.items = await this.api.listItems();
    } catch (e: unknown) {
      this.toast.error(this.extractError(e, 'Unable to save item.'));
    } finally {
      this.saving = false;
    }
  }

  async deleteItem(i: LayerItem): Promise<void> {
    try {
      await this.api.deleteItem(i.id);
      this.toast.success('Item deleted.');
      this.items = await this.api.listItems();
    } catch (e: unknown) {
      this.toast.error(this.extractError(e, 'Unable to delete item.'));
    }
  }

  // --- Egg Grades ---

  editGrade(g: LayerEggGrade): void {
    this.gradeForm = { id: g.id, name: g.name, sortOrder: g.sortOrder, isDamage: g.isDamage, isActive: g.isActive };
  }

  resetGrade(): void {
    this.gradeForm = { name: '', sortOrder: 10, isDamage: false, isActive: true };
  }

  async saveGrade(): Promise<void> {
    this.saving = true;
    try {
      await this.api.saveEggGrade(this.gradeForm);
      this.toast.success('Egg grade saved.');
      this.resetGrade();
      this.grades = await this.api.listEggGrades();
    } catch (e: unknown) {
      this.toast.error(this.extractError(e, 'Unable to save egg grade.'));
    } finally {
      this.saving = false;
    }
  }

  async deleteGrade(g: LayerEggGrade): Promise<void> {
    try {
      await this.api.deleteEggGrade(g.id);
      this.toast.success('Egg grade deleted.');
      this.grades = await this.api.listEggGrades();
    } catch (e: unknown) {
      this.toast.error(this.extractError(e, 'Unable to delete egg grade.'));
    }
  }

  private extractError(e: unknown, fallback: string): string {
    const err = e as { error?: { message?: string }; message?: string };
    return err?.error?.message || err?.message || fallback;
  }
}
