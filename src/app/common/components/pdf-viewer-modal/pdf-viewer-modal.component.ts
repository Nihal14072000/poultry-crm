import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnDestroy, Output } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';

@Component({
  selector: 'app-pdf-viewer-modal',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './pdf-viewer-modal.component.html',
  styleUrl: './pdf-viewer-modal.component.css'
})
export class PdfViewerModalComponent implements OnDestroy {
  @Input() open = false;
  @Input() title = 'PDF Preview';
  @Input() subtitle = '';
  @Input() filename = 'document.pdf';
  @Input() loading = false;
  @Input() loadingText = 'Loading PDF…';
  @Input() showRegenerate = false;
  @Input() regenerateLabel = 'Regenerate PDF';
  @Input() showShare = false;
  @Input() actionDisabled = false;

  @Input() set blob(value: Blob | null | undefined) {
    if (value === this.currentBlob) return;
    this.currentBlob = value ?? null;
    this.revokeObjectUrl();
    if (this.currentBlob) {
      this.objectUrl = URL.createObjectURL(this.currentBlob);
      this.safeUrl = this.sanitizer.bypassSecurityTrustResourceUrl(`${this.objectUrl}#view=FitH`);
    }
  }

  @Output() closed = new EventEmitter<void>();
  @Output() regenerate = new EventEmitter<void>();
  @Output() share = new EventEmitter<void>();

  safeUrl?: SafeResourceUrl;
  private objectUrl?: string;
  private currentBlob: Blob | null = null;

  constructor(private readonly sanitizer: DomSanitizer) {}

  ngOnDestroy(): void {
    this.revokeObjectUrl();
  }

  openInNewTab(): void {
    if (!this.objectUrl) return;
    window.open(this.objectUrl, '_blank', 'noopener');
  }

  download(): void {
    if (!this.objectUrl) return;
    const anchor = document.createElement('a');
    anchor.href = this.objectUrl;
    anchor.download = this.filename || 'document.pdf';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  }

  close(): void {
    this.closed.emit();
  }

  private revokeObjectUrl(): void {
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = undefined;
      this.safeUrl = undefined;
    }
  }
}
