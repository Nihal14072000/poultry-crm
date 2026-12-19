import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface LayerShed {
  id: number;
  code: string;
  name: string;
  capacity: number;
  location?: string | null;
  isActive: boolean;
}

export interface LayerGodown {
  id: number;
  code: string;
  name: string;
  location?: string | null;
  isActive: boolean;
}

export type LayerItemCategory = 'FEED' | 'MEDICINE' | 'MATERIAL';

export interface LayerItem {
  id: number;
  sku?: string | null;
  name: string;
  category: LayerItemCategory;
  unit: string;
  openingStock: number;
  currentStock: number;
  minStockAlert: number;
  isActive: boolean;
}

export interface LayerEggGrade {
  id: number;
  name: string;
  sortOrder: number;
  isDamage: boolean;
  isSystem: boolean;
  isActive: boolean;
}

export interface LayerBirdBatch {
  id: number;
  batchCode: string;
  breed?: string | null;
  placementDate: string;
  initialQty: number;
  currentQty: number;
  status: string;
  notes?: string | null;
}

export interface BirdAllocationView {
  id: number;
  batchId: number;
  batchCode: string;
  breed?: string | null;
  shedId: number;
  shedCode: string;
  shedName: string;
  liveQty: number;
}

export interface BirdMovementView {
  id: number;
  batchId: number;
  batchCode: string;
  movementType: 'INWARD' | 'MORTALITY' | 'TRANSFER' | string;
  fromShedId?: number | null;
  fromShedName?: string | null;
  toShedId?: number | null;
  toShedName?: string | null;
  qty: number;
  movementDate: string;
  notes?: string | null;
}

export interface ConsumptionView {
  id: number;
  logDate: string;
  shedId: number;
  shedName: string;
  batchId?: number | null;
  batchCode?: string | null;
  itemId: number;
  itemName: string;
  unit: string;
  qty: number;
  notes?: string | null;
}

export interface EggProductionView {
  id: number;
  productionDate: string;
  shedId: number;
  shedName: string;
  batchId?: number | null;
  batchCode?: string | null;
  godownId: number;
  godownName: string;
  totalEggs: number;
  notes?: string | null;
}

export interface EggStockView {
  id: number;
  godownId: number;
  godownName: string;
  eggGradeId: number;
  eggGradeName: string;
  isDamage: boolean;
  qty: number;
}

export interface EggGradingLineView {
  id: number;
  eggGradeId: number;
  eggGradeName: string;
  isDamage: boolean;
  qty: number;
}

export interface EggGradingView {
  id: number;
  gradingDate: string;
  godownId: number;
  godownName: string;
  sourceGradeId: number;
  sourceGradeName: string;
  totalGradedQty: number;
  notes?: string | null;
  lines: EggGradingLineView[];
}

export interface EggTransferView {
  id: number;
  transferDate: string;
  fromGodownId: number;
  fromGodownName: string;
  toGodownId: number;
  toGodownName: string;
  eggGradeId: number;
  eggGradeName: string;
  qty: number;
  notes?: string | null;
}

export interface EggStockRegisterRow {
  godownId: number;
  godownName: string;
  eggGradeId: number;
  eggGradeName: string;
  isDamage: boolean;
  openingStock: number;
  production: number;
  stockIn: number;
  sales: number;
  damage: number;
  stockOut: number;
  closingStock: number;
}

export interface ItemInventoryRow {
  itemId: number;
  sku?: string | null;
  name: string;
  category: LayerItemCategory;
  unit: string;
  openingStock: number;
  purchaseIn: number;
  consumed: number;
  adjustmentNet: number;
  closingStock: number;
  minStockAlert: number;
  lowStock: boolean;
}

export interface StockMovementView {
  id: number;
  movementDate: string;
  itemType: string;
  itemLabel: string;
  locationLabel: string;
  movementType: string;
  qtyIn: number;
  qtyOut: number;
  sourceType?: string | null;
  notes?: string | null;
}

export interface InventoryOverviewView {
  totalEggs: number;
  saleableEggs: number;
  crackedOrDamagedEggs: number;
  eggStock: EggStockView[];
  itemInventory: ItemInventoryRow[];
  lowStockItems: ItemInventoryRow[];
  birdAllocations: BirdAllocationView[];
}

export interface DailySummaryView {
  date: string;
  totalLiveBirds: number;
  mortalityOnDate: number;
  inwardOnDate: number;
  eggsProducedOnDate: number;
  totalEggsInStock: number;
  feedConsumedOnDate: number;
  medicineConsumedOnDate: number;
  lowStockItemsCount: number;
}

@Injectable({ providedIn: 'root' })
export class LayerFarmApiService {
  private readonly base = `${environment.apiUrl}/layer`;

  constructor(private readonly http: HttpClient) {}

  getDailySummary(date?: string): Promise<DailySummaryView> {
    const params: Record<string, string> = {};
    if (date) params['date'] = date;
    return firstValueFrom(this.http.get<DailySummaryView>(`${this.base}/summary`, { params }));
  }

  listSheds(): Promise<LayerShed[]> {
    return firstValueFrom(this.http.get<LayerShed[]>(`${this.base}/sheds`));
  }

  saveShed(payload: Partial<LayerShed>): Promise<LayerShed> {
    return firstValueFrom(this.http.post<LayerShed>(`${this.base}/sheds`, payload));
  }

  deleteShed(id: number): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${this.base}/sheds/${id}`));
  }

  listGodowns(): Promise<LayerGodown[]> {
    return firstValueFrom(this.http.get<LayerGodown[]>(`${this.base}/godowns`));
  }

  saveGodown(payload: Partial<LayerGodown>): Promise<LayerGodown> {
    return firstValueFrom(this.http.post<LayerGodown>(`${this.base}/godowns`, payload));
  }

  deleteGodown(id: number): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${this.base}/godowns/${id}`));
  }

  listItems(category?: LayerItemCategory): Promise<LayerItem[]> {
    const params: Record<string, string> = {};
    if (category) params['category'] = category;
    return firstValueFrom(this.http.get<LayerItem[]>(`${this.base}/items`, { params }));
  }

  saveItem(payload: Partial<LayerItem>): Promise<LayerItem> {
    return firstValueFrom(this.http.post<LayerItem>(`${this.base}/items`, payload));
  }

  deleteItem(id: number): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${this.base}/items/${id}`));
  }

  listEggGrades(): Promise<LayerEggGrade[]> {
    return firstValueFrom(this.http.get<LayerEggGrade[]>(`${this.base}/egg-grades`));
  }

  saveEggGrade(payload: Partial<LayerEggGrade>): Promise<LayerEggGrade> {
    return firstValueFrom(this.http.post<LayerEggGrade>(`${this.base}/egg-grades`, payload));
  }

  deleteEggGrade(id: number): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${this.base}/egg-grades/${id}`));
  }

  listBatches(): Promise<LayerBirdBatch[]> {
    return firstValueFrom(this.http.get<LayerBirdBatch[]>(`${this.base}/batches`));
  }

  createBatch(payload: {
    batchCode: string;
    breed?: string;
    shedId: number;
    placementDate: string;
    initialQty: number;
    notes?: string;
  }): Promise<LayerBirdBatch> {
    return firstValueFrom(this.http.post<LayerBirdBatch>(`${this.base}/batches`, payload));
  }

  listBirdAllocations(): Promise<BirdAllocationView[]> {
    return firstValueFrom(this.http.get<BirdAllocationView[]>(`${this.base}/bird-allocations`));
  }

  listBirdMovements(batchId?: number): Promise<BirdMovementView[]> {
    const params: Record<string, string | number> = {};
    if (batchId != null) params['batchId'] = batchId;
    return firstValueFrom(this.http.get<BirdMovementView[]>(`${this.base}/bird-movements`, { params }));
  }

  recordBirdMovement(payload: {
    batchId: number;
    movementType: 'INWARD' | 'MORTALITY' | 'TRANSFER';
    fromShedId?: number | null;
    toShedId?: number | null;
    qty: number;
    movementDate: string;
    notes?: string;
  }): Promise<BirdMovementView> {
    return firstValueFrom(this.http.post<BirdMovementView>(`${this.base}/bird-movements`, payload));
  }

  listFeedConsumptions(): Promise<ConsumptionView[]> {
    return firstValueFrom(this.http.get<ConsumptionView[]>(`${this.base}/feed-consumptions`));
  }

  recordFeedConsumption(payload: {
    logDate: string;
    shedId: number;
    batchId?: number | null;
    itemId: number;
    qty: number;
    notes?: string;
  }): Promise<ConsumptionView> {
    return firstValueFrom(this.http.post<ConsumptionView>(`${this.base}/feed-consumptions`, payload));
  }

  deleteFeedConsumption(id: number): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${this.base}/feed-consumptions/${id}`));
  }

  listMedicineConsumptions(): Promise<ConsumptionView[]> {
    return firstValueFrom(this.http.get<ConsumptionView[]>(`${this.base}/medicine-consumptions`));
  }

  recordMedicineConsumption(payload: {
    logDate: string;
    shedId: number;
    batchId?: number | null;
    itemId: number;
    qty: number;
    notes?: string;
  }): Promise<ConsumptionView> {
    return firstValueFrom(this.http.post<ConsumptionView>(`${this.base}/medicine-consumptions`, payload));
  }

  deleteMedicineConsumption(id: number): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${this.base}/medicine-consumptions/${id}`));
  }

  listEggProductions(): Promise<EggProductionView[]> {
    return firstValueFrom(this.http.get<EggProductionView[]>(`${this.base}/egg-productions`));
  }

  recordEggProduction(payload: {
    productionDate: string;
    shedId: number;
    batchId?: number | null;
    godownId: number;
    totalEggs: number;
    notes?: string;
  }): Promise<EggProductionView> {
    return firstValueFrom(this.http.post<EggProductionView>(`${this.base}/egg-productions`, payload));
  }

  deleteEggProduction(id: number): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${this.base}/egg-productions/${id}`));
  }

  listEggStock(): Promise<EggStockView[]> {
    return firstValueFrom(this.http.get<EggStockView[]>(`${this.base}/egg-stock`));
  }

  listEggGradings(): Promise<EggGradingView[]> {
    return firstValueFrom(this.http.get<EggGradingView[]>(`${this.base}/egg-gradings`));
  }

  recordEggGrading(payload: {
    gradingDate: string;
    godownId: number;
    sourceGradeId?: number | null;
    lines: Array<{ eggGradeId: number; qty: number }>;
    notes?: string;
  }): Promise<EggGradingView> {
    return firstValueFrom(this.http.post<EggGradingView>(`${this.base}/egg-gradings`, payload));
  }

  deleteEggGrading(id: number): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${this.base}/egg-gradings/${id}`));
  }

  listEggTransfers(): Promise<EggTransferView[]> {
    return firstValueFrom(this.http.get<EggTransferView[]>(`${this.base}/egg-transfers`));
  }

  recordEggTransfer(payload: {
    transferDate: string;
    fromGodownId: number;
    toGodownId: number;
    eggGradeId: number;
    qty: number;
    notes?: string;
  }): Promise<EggTransferView> {
    return firstValueFrom(this.http.post<EggTransferView>(`${this.base}/egg-transfers`, payload));
  }

  deleteEggTransfer(id: number): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${this.base}/egg-transfers/${id}`));
  }

  recordStockAdjustment(payload: {
    movementDate: string;
    itemType: string;
    itemId?: number | null;
    godownId?: number | null;
    eggGradeId?: number | null;
    movementType: 'ADJUSTMENT_IN' | 'ADJUSTMENT_OUT' | 'DAMAGE';
    qty: number;
    notes?: string;
  }): Promise<void> {
    return firstValueFrom(this.http.post<void>(`${this.base}/stock-adjustments`, payload));
  }

  getEggStockRegister(filters: {
    fromDate?: string;
    toDate?: string;
    godownId?: number | null;
    gradeId?: number | null;
  }): Promise<EggStockRegisterRow[]> {
    const params: Record<string, string | number> = {};
    if (filters.fromDate) params['fromDate'] = filters.fromDate;
    if (filters.toDate) params['toDate'] = filters.toDate;
    if (filters.godownId != null) params['godownId'] = filters.godownId;
    if (filters.gradeId != null) params['gradeId'] = filters.gradeId;
    return firstValueFrom(this.http.get<EggStockRegisterRow[]>(`${this.base}/egg-stock-register`, { params }));
  }

  getInventoryOverview(): Promise<InventoryOverviewView> {
    return firstValueFrom(this.http.get<InventoryOverviewView>(`${this.base}/inventory/overview`));
  }

  listStockMovements(filters: { fromDate?: string; toDate?: string; itemType?: string }): Promise<StockMovementView[]> {
    const params: Record<string, string> = {};
    if (filters.fromDate) params['fromDate'] = filters.fromDate;
    if (filters.toDate) params['toDate'] = filters.toDate;
    if (filters.itemType) params['itemType'] = filters.itemType;
    return firstValueFrom(this.http.get<StockMovementView[]>(`${this.base}/stock-movements`, { params }));
  }
}
