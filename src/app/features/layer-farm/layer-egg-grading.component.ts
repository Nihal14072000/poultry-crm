import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  EggGradingView,
  EggStockView,
  EggTransferView,
  LayerEggGrade,
  LayerFarmApiService,
  LayerGodown
} from '../../common/services/layer-farm-api.service';
import { ToastService } from '../../common/services/toast.service';

@Component({
  selector: 'app-layer-egg-grading',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './layer-egg-grading.component.html',
  styleUrl: './layer-farm.css'
})
export class LayerEggGradingComponent implements OnInit {
  tab: 'grading' | 'transfer' | 'stock' = 'grading';
  loading = false;
  saving = false;

  godowns: LayerGodown[] = [];
  grades: LayerEggGrade[] = [];
  eggStock: EggStockView[] = [];
  gradings: EggGradingView[] = [];
  transfers: EggTransferView[] = [];

  gradingForm: {
    gradingDate: string;
    godownId: number;
    sourceGradeId: number | null;
    notes: string;
  } = {
    gradingDate: new Date().toISOString().slice(0, 10),
    godownId: 0,
    sourceGradeId: null,
    notes: ''
  };
  gradeQtyMap: Record<number, number> = {};

  transferForm: {
    transferDate: string;
    fromGodownId: number;
    toGodownId: number;
    eggGradeId: number;
    qty: number;
    notes: string;
  } = {
    transferDate: new Date().toISOString().slice(0, 10),
    fromGodownId: 0,
    toGodownId: 0,
    eggGradeId: 0,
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

  get targetGrades(): LayerEggGrade[] {
    return this.grades.filter((g) => g.id !== this.gradingForm.sourceGradeId);
  }

  get availableSourceQty(): number {
    if (!this.gradingForm.godownId || !this.gradingForm.sourceGradeId) return 0;
    const match = this.eggStock.find(
      (s) => s.godownId === this.gradingForm.godownId && s.eggGradeId === this.gradingForm.sourceGradeId
    );
    return match?.qty ?? 0;
  }

  get enteredGradingTotal(): number {
    return this.targetGrades.reduce((sum, g) => sum + (Number(this.gradeQtyMap[g.id] ?? 0) || 0), 0);
  }

  get totalEggsInStock(): number {
    return this.eggStock.reduce((sum, s) => sum + (s.qty || 0), 0);
  }

  get damagedEggsInStock(): number {
    return this.eggStock.filter((s) => s.isDamage).reduce((sum, s) => sum + (s.qty || 0), 0);
  }

  async loadAll(): Promise<void> {
    this.loading = true;
    try {
      const [godowns, grades, stock, gradings, transfers] = await Promise.all([
        this.api.listGodowns(),
        this.api.listEggGrades(),
        this.api.listEggStock(),
        this.api.listEggGradings(),
        this.api.listEggTransfers()
      ]);
      this.godowns = godowns;
      this.grades = grades;
      this.eggStock = stock;
      this.gradings = gradings;
      this.transfers = transfers;
      this.applyDefaults();
    } catch {
      this.toast.error('Failed to load egg grading data.');
    } finally {
      this.loading = false;
    }
  }

  private applyDefaults(): void {
    const ungraded = this.grades.find((g) => g.isSystem || g.name.toLowerCase() === 'ungraded');
    if (!this.gradingForm.godownId && this.godowns.length) {
      this.gradingForm.godownId = this.godowns[0].id;
    }
    if (!this.gradingForm.sourceGradeId && ungraded) {
      this.gradingForm.sourceGradeId = ungraded.id;
    }
    if (!this.transferForm.fromGodownId && this.godowns.length) {
      this.transferForm.fromGodownId = this.godowns[0].id;
      this.transferForm.toGodownId = this.godowns[1]?.id ?? this.godowns[0].id;
    }
    if (!this.transferForm.eggGradeId && this.grades.length) {
      this.transferForm.eggGradeId = (this.grades.find((g) => !g.isSystem) ?? this.grades[0]).id;
    }
  }

  async saveGrading(): Promise<void> {
    const lines = this.targetGrades
      .map((g) => ({ eggGradeId: g.id, qty: Number(this.gradeQtyMap[g.id] ?? 0) }))
      .filter((l) => l.qty > 0);
    if (!lines.length) {
      this.toast.error('Enter positive quantity in at least one egg grade.');
      return;
    }
    this.saving = true;
    try {
      await this.api.recordEggGrading({
        gradingDate: this.gradingForm.gradingDate,
        godownId: this.gradingForm.godownId,
        sourceGradeId: this.gradingForm.sourceGradeId,
        lines,
        notes: this.gradingForm.notes
      });
      this.toast.success('Egg grading saved and grade-wise stock updated.');
      this.gradeQtyMap = {};
      this.gradingForm.notes = '';
      await this.loadAll();
    } catch (e: unknown) {
      this.toast.error(this.extractError(e, 'Could not save egg grading.'));
    } finally {
      this.saving = false;
    }
  }

  async reverseGrading(id: number): Promise<void> {
    try {
      await this.api.deleteEggGrading(id);
      this.toast.success('Egg grading reversed.');
      await this.loadAll();
    } catch (e: unknown) {
      this.toast.error(this.extractError(e, 'Could not reverse egg grading.'));
    }
  }

  async saveTransfer(): Promise<void> {
    this.saving = true;
    try {
      await this.api.recordEggTransfer(this.transferForm);
      this.toast.success('Egg stock transferred between godowns.');
      this.transferForm.qty = 0;
      this.transferForm.notes = '';
      await this.loadAll();
    } catch (e: unknown) {
      this.toast.error(this.extractError(e, 'Could not save godown transfer.'));
    } finally {
      this.saving = false;
    }
  }

  async reverseTransfer(id: number): Promise<void> {
    try {
      await this.api.deleteEggTransfer(id);
      this.toast.success('Godown transfer reversed.');
      await this.loadAll();
    } catch (e: unknown) {
      this.toast.error(this.extractError(e, 'Could not reverse godown transfer.'));
    }
  }

  private extractError(e: unknown, fallback: string): string {
    const err = e as { error?: { message?: string }; message?: string };
    return err?.error?.message || err?.message || fallback;
  }
}
