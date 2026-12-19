import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  BirdMovementView,
  ConsumptionView,
  DailySummaryView,
  EggProductionView,
  EggStockView,
  LayerBirdBatch,
  LayerFarmApiService,
  LayerGodown,
  LayerItem,
  LayerShed
} from '../../common/services/layer-farm-api.service';
import { ToastService } from '../../common/services/toast.service';

type OpsTab = 'eggs' | 'feed' | 'medicine' | 'mortality';

@Component({
  selector: 'app-layer-daily-ops',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './layer-daily-ops.component.html',
  styleUrl: './layer-farm.css'
})
export class LayerDailyOpsComponent implements OnInit {
  tab: OpsTab = 'eggs';
  selectedDate = new Date().toISOString().slice(0, 10);
  loading = false;
  saving = false;

  summary: DailySummaryView | null = null;
  sheds: LayerShed[] = [];
  godowns: LayerGodown[] = [];
  batches: LayerBirdBatch[] = [];
  feedItems: LayerItem[] = [];
  medicineItems: LayerItem[] = [];

  eggProductions: EggProductionView[] = [];
  eggStock: EggStockView[] = [];
  feedConsumptions: ConsumptionView[] = [];
  medicineConsumptions: ConsumptionView[] = [];
  birdMovements: BirdMovementView[] = [];

  eggForm: { productionDate: string; shedId: number; batchId: number | null; godownId: number; totalEggs: number; notes: string } = {
    productionDate: this.selectedDate, shedId: 0, batchId: null, godownId: 0, totalEggs: 0, notes: ''
  };
  feedForm: { logDate: string; shedId: number; batchId: number | null; itemId: number; qty: number; notes: string } = {
    logDate: this.selectedDate, shedId: 0, batchId: null, itemId: 0, qty: 0, notes: ''
  };
  medForm: { logDate: string; shedId: number; batchId: number | null; itemId: number; qty: number; notes: string } = {
    logDate: this.selectedDate, shedId: 0, batchId: null, itemId: 0, qty: 0, notes: ''
  };
  birdForm: {
    movementDate: string;
    batchId: number;
    movementType: 'MORTALITY' | 'TRANSFER' | 'INWARD';
    fromShedId: number | null;
    toShedId: number | null;
    qty: number;
    notes: string;
  } = {
    movementDate: this.selectedDate, batchId: 0, movementType: 'MORTALITY', fromShedId: null, toShedId: null, qty: 0, notes: ''
  };

  constructor(
    private readonly api: LayerFarmApiService,
    private readonly toast: ToastService
  ) {}

  async ngOnInit(): Promise<void> {
    await this.loadAll();
  }

  async loadAll(): Promise<void> {
    this.loading = true;
    try {
      const [
        summary, sheds, godowns, batches, feedItems, medItems,
        eggProductions, eggStock, feedConsumptions, medConsumptions, birdMovements
      ] = await Promise.all([
        this.api.getDailySummary(this.selectedDate),
        this.api.listSheds(),
        this.api.listGodowns(),
        this.api.listBatches(),
        this.api.listItems('FEED'),
        this.api.listItems('MEDICINE'),
        this.api.listEggProductions(),
        this.api.listEggStock(),
        this.api.listFeedConsumptions(),
        this.api.listMedicineConsumptions(),
        this.api.listBirdMovements()
      ]);
      this.summary = summary;
      this.sheds = sheds;
      this.godowns = godowns;
      this.batches = batches;
      this.feedItems = feedItems;
      this.medicineItems = medItems;
      this.eggProductions = eggProductions;
      this.eggStock = eggStock;
      this.feedConsumptions = feedConsumptions;
      this.medicineConsumptions = medConsumptions;
      this.birdMovements = birdMovements;
      this.applyFormDefaults();
    } catch {
      this.toast.error('Unable to load daily farm operations.');
    } finally {
      this.loading = false;
    }
  }

  async onDateChange(): Promise<void> {
    this.eggForm.productionDate = this.selectedDate;
    this.feedForm.logDate = this.selectedDate;
    this.medForm.logDate = this.selectedDate;
    this.birdForm.movementDate = this.selectedDate;
    this.summary = await this.api.getDailySummary(this.selectedDate);
  }

  private applyFormDefaults(): void {
    const shedId = this.sheds[0]?.id ?? 0;
    const godownId = this.godowns[0]?.id ?? 0;
    const batchId = this.batches[0]?.id ?? 0;
    if (!this.eggForm.shedId && shedId) this.eggForm.shedId = shedId;
    if (!this.eggForm.godownId && godownId) this.eggForm.godownId = godownId;
    if (!this.feedForm.shedId && shedId) this.feedForm.shedId = shedId;
    if (!this.feedForm.itemId && this.feedItems.length) this.feedForm.itemId = this.feedItems[0].id;
    if (!this.medForm.shedId && shedId) this.medForm.shedId = shedId;
    if (!this.medForm.itemId && this.medicineItems.length) this.medForm.itemId = this.medicineItems[0].id;
    if (!this.birdForm.batchId && batchId) this.birdForm.batchId = batchId;
    if (!this.birdForm.fromShedId && shedId) this.birdForm.fromShedId = shedId;
  }

  async saveEggProduction(): Promise<void> {
    this.saving = true;
    try {
      await this.api.recordEggProduction(this.eggForm);
      this.toast.success('Egg production saved and egg stock updated.');
      this.eggForm.totalEggs = 0;
      this.eggForm.notes = '';
      await this.loadAll();
    } catch (e: unknown) {
      this.toast.error(this.extractError(e, 'Could not record egg production.'));
    } finally {
      this.saving = false;
    }
  }

  async deleteEggProduction(id: number): Promise<void> {
    try {
      await this.api.deleteEggProduction(id);
      this.toast.success('Egg production reversed.');
      await this.loadAll();
    } catch (e: unknown) {
      this.toast.error(this.extractError(e, 'Could not reverse egg production.'));
    }
  }

  async saveFeedConsumption(): Promise<void> {
    this.saving = true;
    try {
      await this.api.recordFeedConsumption(this.feedForm);
      this.toast.success('Feed consumption logged and stock reduced.');
      this.feedForm.qty = 0;
      this.feedForm.notes = '';
      await this.loadAll();
    } catch (e: unknown) {
      this.toast.error(this.extractError(e, 'Could not record feed consumption.'));
    } finally {
      this.saving = false;
    }
  }

  async deleteFeedConsumption(id: number): Promise<void> {
    try {
      await this.api.deleteFeedConsumption(id);
      this.toast.success('Feed entry deleted and stock restored.');
      await this.loadAll();
    } catch (e: unknown) {
      this.toast.error(this.extractError(e, 'Could not delete feed entry.'));
    }
  }

  async saveMedicineConsumption(): Promise<void> {
    this.saving = true;
    try {
      await this.api.recordMedicineConsumption(this.medForm);
      this.toast.success('Medicine consumption logged and stock reduced.');
      this.medForm.qty = 0;
      this.medForm.notes = '';
      await this.loadAll();
    } catch (e: unknown) {
      this.toast.error(this.extractError(e, 'Could not record medicine consumption.'));
    } finally {
      this.saving = false;
    }
  }

  async deleteMedicineConsumption(id: number): Promise<void> {
    try {
      await this.api.deleteMedicineConsumption(id);
      this.toast.success('Medicine entry deleted and stock restored.');
      await this.loadAll();
    } catch (e: unknown) {
      this.toast.error(this.extractError(e, 'Could not delete medicine entry.'));
    }
  }

  async saveBirdEntry(): Promise<void> {
    this.saving = true;
    try {
      await this.api.recordBirdMovement(this.birdForm);
      this.toast.success('Bird entry saved.');
      this.birdForm.qty = 0;
      this.birdForm.notes = '';
      await this.loadAll();
    } catch (e: unknown) {
      this.toast.error(this.extractError(e, 'Could not record bird entry.'));
    } finally {
      this.saving = false;
    }
  }

  private extractError(e: unknown, fallback: string): string {
    const err = e as { error?: { message?: string }; message?: string };
    return err?.error?.message || err?.message || fallback;
  }
}
