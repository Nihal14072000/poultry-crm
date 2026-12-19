import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { BehaviorSubject, firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { SessionAuthService } from './session-auth.service';

@Injectable({ providedIn: 'root' })
export class TenantConfigService {
  private readonly flagsSubject = new BehaviorSubject<Record<string, boolean>>({});
  readonly flags$ = this.flagsSubject.asObservable();
  private loadedForEmail: string | null = null;
  private inflight: Promise<Record<string, boolean>> | null = null;

  constructor(
    private readonly http: HttpClient,
    private readonly auth: SessionAuthService
  ) {
    this.auth.session$.subscribe((session) => {
      if (!session) {
        this.loadedForEmail = null;
        this.inflight = null;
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

  async ensureLoaded(force = false): Promise<Record<string, boolean>> {
    const user = this.auth.currentUser;
    if (!user) return {};
    if (!force && this.loadedForEmail === user.email) {
      return this.flagsSubject.value;
    }
    if (this.inflight && !force) {
      return this.inflight;
    }
    const email = user.email;
    this.inflight = firstValueFrom(
      this.http.get<Record<string, boolean>>(`${environment.apiUrl}/tenants/current/config`)
    )
      .then((flags) => {
        this.loadedForEmail = email;
        this.flagsSubject.next(flags ?? {});
        return flags ?? {};
      })
      .catch(() => {
        this.loadedForEmail = email;
        return this.flagsSubject.value;
      })
      .finally(() => {
        this.inflight = null;
      });
    return this.inflight;
  }
}
