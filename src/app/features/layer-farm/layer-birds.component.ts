import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  BirdAllocationView,
  BirdMovementView,
  LayerBirdBatch,
  LayerFarmApiService,
  LayerShed
} from '../../common/services/layer-farm-api.service';
import { ToastService } from '../../common/services/toast.service';

@Component({
  selector: 'app-layer-birds',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './layer-birds.component.html',
  styleUrl: './layer-farm.css'
})
export class LayerBirdsComponent implements OnInit {
  loading = false;
  saving = false;

  sheds: LayerShed[] = [];
  batches: LayerBirdBatch[] = [];
  allocations: BirdAllocationView[] = [];
  movements: BirdMovementView[] = [];
  historyBatchFilter = '';

  showBatchModal = false;
  batchForm = {
    batchCode: '',
    breed: 'BV-300 Layer',
    shedId: 0,
    placementDate: new Date().toISOString().slice(0, 10),
    initialQty: 0,
    notes: ''
  };

  showMovementModal = false;
  movementForm: {
    batchId: number;
    movementType: 'INWARD' | 'MORTALITY' | 'TRANSFER';
    fromShedId: number | null;
    toShedId: number | null;
    qty: number;
    movementDate: string;
    notes: string;
  } = {
    batchId: 0,
    movementType: 'MORTALITY',
    fromShedId: null,
    toShedId: null,
    qty: 0,
    movementDate: new Date().toISOString().slice(0, 10),
    notes: ''
  };

  constructor(
    private readonly api: LayerFarmApiService,
    private readonly toast: ToastService
  ) {}

  async ngOnInit(): Promise<void> {
    await this.loadAll();
  }

  get totalLiveBirds(): number {
    return this.batches.reduce((sum, b) => sum + (b.currentQty || 0), 0);
  }

  get totalShedCapacity(): number {
    return this.sheds.reduce((sum, s) => sum + (s.capacity || 0), 0);
  }

  get filteredMovements(): BirdMovementView[] {
    if (!this.historyBatchFilter) return this.movements;
    return this.movements.filter((m) => String(m.batchId) === this.historyBatchFilter);
  }

  async loadAll(): Promise<void> {
    this.loading = true;
    try {
      const [sheds, batches, allocations, movements] = await Promise.all([
        this.api.listSheds(),
        this.api.listBatches(),
        this.api.listBirdAllocations(),
        this.api.listBirdMovements()
      ]);
      this.sheds = sheds;
      this.batches = batches;
      this.allocations = allocations;
      this.movements = movements;
      if (!this.batchForm.shedId && sheds.length) {
        this.batchForm.shedId = sheds[0].id;
      }
    } catch {
      this.toast.error('Unable to load bird batch data.');
    } finally {
      this.loading = false;
    }
  }

  openCreateBatch(): void {
    this.batchForm = {
      batchCode: '',
      breed: 'BV-300 Layer',
      shedId: this.sheds[0]?.id ?? 0,
      placementDate: new Date().toISOString().slice(0, 10),
      initialQty: 0,
      notes: ''
    };
    this.showBatchModal = true;
  }

  async createBatch(): Promise<void> {
    this.saving = true;
    try {
      await this.api.createBatch(this.batchForm);
      this.toast.success('Bird batch created.');
      this.showBatchModal = false;
      await this.loadAll();
    } catch (e: unknown) {
      const err = e as { error?: { message?: string }; message?: string };
      this.toast.error(err?.error?.message || err?.message || 'Could not create bird batch.');
    } finally {
      this.saving = false;
    }
  }

  openMovement(
    type: 'INWARD' | 'MORTALITY' | 'TRANSFER',
    alloc?: BirdAllocationView
  ): void {
    const batchId = alloc?.batchId ?? this.batches[0]?.id ?? 0;
    const defaultShedId = alloc?.shedId ?? this.sheds[0]?.id ?? null;
    const altShedId = this.sheds.find((s) => s.id !== defaultShedId)?.id ?? null;
    this.movementForm = {
      batchId,
      movementType: type,
      fromShedId: type === 'INWARD' ? null : defaultShedId,
      toShedId: type === 'MORTALITY' ? null : (type === 'TRANSFER' ? altShedId : defaultShedId),
      qty: 0,
      movementDate: new Date().toISOString().slice(0, 10),
      notes: ''
    };
    this.showMovementModal = true;
  }

  async saveMovement(): Promise<void> {
    this.saving = true;
    try {
      await this.api.recordBirdMovement(this.movementForm);
      this.toast.success('Bird movement recorded.');
      this.showMovementModal = false;
      await this.loadAll();
    } catch (e: unknown) {
      const err = e as { error?: { message?: string }; message?: string };
      this.toast.error(err?.error?.message || err?.message || 'Could not save bird movement.');
    } finally {
      this.saving = false;
    }
  }
}
