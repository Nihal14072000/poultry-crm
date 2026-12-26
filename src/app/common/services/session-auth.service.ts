import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { BehaviorSubject, map, Observable } from 'rxjs';
import { UserSession } from '../models/auth.model';
import { environment } from '../../../environments/environment';

interface StoredAuthentication {
  authorization: string;
  session: UserSession;
}

interface AuthMeResponse {
  id?: string | number;
  _demoId?: string | number;
  name: string;
  username?: string;
  tenantName?: string;
  role: string;
  resources?: string[];
  actions?: Record<string, string[]>;
}

@Injectable({ providedIn: 'root' })
export class SessionAuthService {
  private static readonly storageKey = 'flockwise.auth.session';
  private authorizationHeader: string | null = null;
  private readonly sessionSubject: BehaviorSubject<UserSession | null>;
  readonly session$: Observable<UserSession | null>;

  constructor(
    private readonly http: HttpClient,
    private readonly router: Router
  ) {
    const storedAuthentication = this.restoreAuthentication();
    this.authorizationHeader = storedAuthentication?.authorization ?? null;
    this.sessionSubject = new BehaviorSubject<UserSession | null>(storedAuthentication?.session ?? null);
    this.session$ = this.sessionSubject.asObservable();
  }

  get currentUser(): UserSession | null {
    return this.sessionSubject.value;
  }

  get isAuthenticated(): boolean {
    return this.currentUser !== null;
  }

  get authorization(): string | null {
    return this.authorizationHeader;
  }

  signIn(username: string, password: string): Observable<UserSession> {
    const normalizedUsername = this.normalizeUsername(username);
    const header = `Basic ${this.encodeCredentials(normalizedUsername, password)}`;
    return this.http.get<AuthMeResponse>(`${environment.apiUrl}/auth/me`, {
      headers: { Authorization: header }
    }).pipe(map(account => {
      const session = this.toSession(account);
      this.persistAuthentication(header, session);
      this.authorizationHeader = header;
      this.sessionSubject.next(session);
      return session;
    }));
  }

  refreshSession(): void {
    const header = this.authorizationHeader;
    if (!header) return;
    this.http.get<AuthMeResponse>(`${environment.apiUrl}/auth/me`, {
      headers: { Authorization: header }
    }).subscribe({
      next: (account) => {
        const current = this.currentUser;
        if (!current || this.authorizationHeader !== header) return;
        const session = this.toSession(account, current);
        this.persistAuthentication(header, session);
        this.sessionSubject.next(session);
      },
      error: () => {
        // Keep the existing session if background refresh fails transiently.
      }
    });
  }

  private toSession(account: AuthMeResponse, existing?: UserSession): UserSession {
    return {
      id: account.id ?? account._demoId ?? existing?.id,
      name: account.name ?? existing?.name ?? '',
      email: account.username ?? existing?.email ?? account.name,
      tenantName: account.tenantName ?? existing?.tenantName,
      role: account.role ?? existing?.role ?? '',
      resources: account.resources,
      actions: account.actions,
      permissions: existing?.permissions ?? '',
      businessUnit: existing?.businessUnit ?? '',
      status: existing?.status ?? 'Active',
      authenticatedAt: existing?.authenticatedAt ?? new Date().toISOString()
    };
  }

  signOut(): void {
    this.clearAuthentication();
    void this.router.navigate(['/login']);
  }

  changePassword(currentPassword: string, newPassword: string): Observable<void> {
    return this.http.put<void>(`${environment.apiUrl}/auth/password`, {
      currentPassword,
      newPassword
    }).pipe(map(() => {
      const session = this.currentUser;
      if (session) {
        const updatedHeader = `Basic ${this.encodeCredentials(this.normalizeUsername(session.email), newPassword)}`;
        this.persistAuthentication(updatedHeader, session);
        this.authorizationHeader = updatedHeader;
      }
    }));
  }

  clearAuthentication(): void {
    if (typeof window !== 'undefined') {
      window.sessionStorage.removeItem(SessionAuthService.storageKey);
    }
    this.authorizationHeader = null;
    this.sessionSubject.next(null);
  }

  private persistAuthentication(authorization: string, session: UserSession): void {
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem(
        SessionAuthService.storageKey,
        JSON.stringify({ authorization, session })
      );
    }
  }

  private restoreAuthentication(): StoredAuthentication | null {
    if (typeof window === 'undefined') return null;

    const stored = window.sessionStorage.getItem(SessionAuthService.storageKey);
    if (!stored) return null;

    try {
      const value: unknown = JSON.parse(stored);
      if (this.isStoredAuthentication(value)) return value;
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
    }

    window.sessionStorage.removeItem(SessionAuthService.storageKey);
    return null;
  }

  private isStoredAuthentication(value: unknown): value is StoredAuthentication {
    if (typeof value !== 'object' || value === null ||
      !('authorization' in value) || typeof value.authorization !== 'string' ||
      !value.authorization.startsWith('Basic ') ||
      !('session' in value) || typeof value.session !== 'object' || value.session === null) {
      return false;
    }

    const session = value.session;
    return 'name' in session && typeof session.name === 'string' &&
      'email' in session && typeof session.email === 'string' &&
      'role' in session && typeof session.role === 'string' &&
      'permissions' in session && typeof session.permissions === 'string' &&
      'status' in session && typeof session.status === 'string' &&
      'authenticatedAt' in session && typeof session.authenticatedAt === 'string';
  }

  private normalizeUsername(value: string): string {
    return value.replace(/\s+/g, '').toLowerCase();
  }

  private encodeCredentials(username: string, password: string): string {
    const bytes = new TextEncoder().encode(`${username}:${password}`);
    const binary = Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
    return btoa(binary);
  }
}
