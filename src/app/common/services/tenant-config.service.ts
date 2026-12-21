import { HttpClient } from '@angular/common/http';
import { Injectable, NgZone } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { environment } from '../../../environments/environment';
import { SessionAuthService } from './session-auth.service';

@Injectable({ providedIn: 'root' })
export class TenantConfigService {
  private readonly flagsSubject = new BehaviorSubject<Record<string, boolean>>({});
  readonly flags$ = this.flagsSubject.asObservable();
  private loadedForEmail: string | null = null;
  private inflight: Promise<Record<string, boolean>> | null = null;
  private inflightEmail: string | null = null;

  constructor(
    private readonly http: HttpClient,
    private readonly auth: SessionAuthService,
    private readonly ngZone: NgZone
  ) {
    this.auth.session$.subscribe((session) => {
      if (!session) {
        this.loadedForEmail = null;
        this.inflight = null;
        this.inflightEmail = null;
        this.flagsSubject.next({});
        return;
      }
      if (this.loadedForEmail !== session.email) {
        void this.ensureLoaded(true);
      }
    });
  }

  isFeatureEnabled(key: string): boolean {
    const flags = this.flagsSubject.value;
    if (key in flags) {
      return !!flags[key];
    }
    return key === 'logistics_trips_enabled';
  }

  ensureLoaded(force = false): Promise<Record<string, boolean>> {
    const user = this.auth.currentUser;
    if (!user) return Promise.resolve({});
    const email = user.email;
    if (!force && this.loadedForEmail === email) {
      return Promise.resolve(this.flagsSubject.value);
    }
    if (this.inflight && this.inflightEmail === email) {
      return this.inflight;
    }
    this.inflightEmail = email;
    this.inflight = new Promise<Record<string, boolean>>((resolve) => {
      this.http.get<Record<string, boolean>>(`${environment.apiUrl}/tenants/current/config`).subscribe({
        next: (flags) => {
          this.ngZone.run(() => {
            this.inflight = null;
            this.inflightEmail = null;
            if (this.auth.currentUser?.email !== email) {
              resolve({});
              return;
            }
            const normalized = flags ?? {};
            this.loadedForEmail = email;
            this.flagsSubject.next(normalized);
            resolve(normalized);
          });
        },
        error: () => {
          this.ngZone.run(() => {
            this.inflight = null;
            this.inflightEmail = null;
            this.loadedForEmail = null;
            resolve(this.flagsSubject.value);
          });
        }
      });
    });
    return this.inflight;
  }
}
