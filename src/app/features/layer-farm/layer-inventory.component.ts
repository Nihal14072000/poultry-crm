import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  EggStockRegisterRow,
  InventoryOverviewView,
  LayerEggGrade,
  LayerFarmApiService,
  LayerGodown,
  LayerItem,
  StockMovementView
} from '../../common/services/layer-farm-api.service';
import { ToastService } from '../../common/services/toast.service';

type InventoryTab = 'overview' | 'register' | 'movements' | 'adjust';

@Component({
  selector: 'app-layer-inventory',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './layer-inventory.component.html',
  styleUrl: './layer-farm.css'
})
export class LayerInventoryComponent implements OnInit {
  tab: InventoryTab = 'overview';
  loading = false;
  saving = false;

  overview: InventoryOverviewView | null = null;
  godowns: LayerGodown[] = [];
  grades: LayerEggGrade[] = [];
  items: LayerItem[] = [];
  registerRows: EggStockRegisterRow[] = [];
  movements: StockMovementView[] = [];

  registerFilter: { fromDate: string; toDate: string; godownId: number | null; gradeId: number | null } = {
    fromDate: new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10),
    toDate: new Date().toISOString().slice(0, 10),
    godownId: null,
    gradeId: null
  };

  movementFilter: { fromDate: string; toDate: string; itemType: string } = {
    fromDate: '',
    toDate: '',
    itemType: ''
  };

  adjForm: {
    movementDate: string;
    itemType: 'EGG' | 'FEED' | 'MEDICINE' | 'MATERIAL';
    itemId: number | null;
    godownId: number | null;
    eggGradeId: number | null;
    movementType: 'DAMAGE' | 'ADJUSTMENT_IN' | 'ADJUSTMENT_OUT';
    qty: number;
    notes: string;
  } = {
    movementDate: new Date().toISOString().slice(0, 10),
    itemType: 'EGG',
    itemId: null,
    godownId: null,
    eggGradeId: null,
    movementType: 'DAMAGE',
    qty: 0,
    notes: ''
  };

  constructor(
    private readonly api: LayerFarmApiService,
    private readonly toast: ToastService
  ) {}

  async ngOnInit(): Promise<void> {
    await this.loadAll();
  }

  get filteredItemsForAdjustment(): LayerItem[] {
    return this.items.filter((i) => i.category === this.adjForm.itemType);
  }

  async loadAll(): Promise<void> {
    this.loading = true;
    try {
      const [overview, godowns, grades, items, registerRows, movements] = await Promise.all([
        this.api.getInventoryOverview(),
        this.api.listGodowns(),
        this.api.listEggGrades(),
        this.api.listItems(),
        this.api.getEggStockRegister(this.registerFilter),
        this.api.listStockMovements(this.movementFilter)
      ]);
      this.overview = overview;
      this.godowns = godowns;
      this.grades = grades;
      this.items = items;
      this.registerRows = registerRows;
      this.movements = movements;
      if (this.adjForm.godownId == null && godowns.length) this.adjForm.godownId = godowns[0].id;
      if (this.adjForm.eggGradeId == null && grades.length) this.adjForm.eggGradeId = grades[0].id;
    } catch {
      this.toast.error('Unable to load inventory data.');
    } finally {
      this.loading = false;
    }
  }

  async loadRegister(): Promise<void> {
    this.registerRows = await this.api.getEggStockRegister(this.registerFilter);
  }

  async loadMovements(): Promise<void> {
    this.movements = await this.api.listStockMovements(this.movementFilter);
  }

  onAdjustmentTypeChange(): void {
    const first = this.filteredItemsForAdjustment[0];
    this.adjForm.itemId = first?.id ?? null;
  }

  async saveAdjustment(): Promise<void> {
    this.saving = true;
    try {
      await this.api.recordStockAdjustment(this.adjForm);
      this.toast.success('Stock adjustment saved.');
      this.adjForm.qty = 0;
      this.adjForm.notes = '';
      await this.loadAll();
    } catch (e: unknown) {
      const err = e as { error?: { message?: string }; message?: string };
      this.toast.error(err?.error?.message || err?.message || 'Could not save stock adjustment.');
    } finally {
      this.saving = false;
    }
  }
}
