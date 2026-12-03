import { Injectable, computed, signal } from '@angular/core';
import { API_URL } from './config';

export type Role = 'member' | 'guide' | 'admin';
export interface Member { id: string; email: string; fullName: string; phone: string | null; branch: string | null; row: string | null; role: Role; status: string }
export interface MyEnrollment { id: string; status: string; enrolledAt: string; event: { slug: string; title: string; date: string | null; time: string | null; place: string; image: string | null } }
export interface EnrollResult { id: string; status: string; created: boolean; event: { slug: string; title: string } }

/** Error de la API con su código estable (`invalid_credentials`, `event_full`, …) y un mensaje listo para mostrar. */
export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}

type Init = { method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'; body?: unknown; auth?: boolean };

/**
 * Sesión del miembro contra la API propia.
 * - El token de acceso vive solo en memoria (nunca en localStorage: un script inyectado no podría robarlo de ahí).
 * - El token de renovación lo guarda el navegador en una cookie httpOnly que JavaScript no puede leer.
 * - Si una petición responde 401, se renueva una sola vez (aunque fallen varias a la vez) y se reintenta.
 */
@Injectable({ providedIn: 'root' })
export class SessionService {
  readonly enabled = !!API_URL;
  readonly user = signal<Member | null>(null);
  /** Ya se intentó recuperar la sesión al abrir el sitio. */
  readonly restored = signal(!this.enabled);
  readonly loggedIn = computed(() => !!this.user());
  private token: string | null = null;
  private refreshing: Promise<boolean> | null = null;

  /**
   * Al abrir el sitio: si hay cookie de renovación válida, la sesión vuelve sin pedir la contraseña.
   * Solo se intenta si este navegador tuvo sesión (marca sin datos sensibles): los visitantes anónimos no llaman a la API.
   */
  async restore(): Promise<void> {
    if (!this.enabled) return;
    if (localStorage.getItem(HINT)) await this.refresh();
    this.restored.set(true);
  }

  async login(email: string, password: string): Promise<Member> {
    return this.start(await this.call<Session>('/auth/login', { method: 'POST', body: { email, password } }));
  }

  async acceptInvite(token: string, password: string): Promise<Member> {
    return this.start(await this.call<Session>('/auth/accept-invite', { method: 'POST', body: { token, password } }));
  }

  forgotPassword(email: string): Promise<unknown> {
    return this.call('/auth/forgot-password', { method: 'POST', body: { email } });
  }

  resetPassword(token: string, password: string): Promise<unknown> {
    return this.call('/auth/reset-password', { method: 'POST', body: { token, password } });
  }

  async logout(): Promise<void> {
    try {
      await this.call('/auth/logout', { method: 'POST' });
    } finally {
      this.clear();
    }
  }

  enroll(slug: string): Promise<EnrollResult> {
    return this.call(`/events/${encodeURIComponent(slug)}/enrollments`, { method: 'POST', auth: true });
  }

  cancelEnrollment(slug: string): Promise<unknown> {
    return this.call(`/events/${encodeURIComponent(slug)}/enrollments/me`, { method: 'DELETE', auth: true });
  }

  myEnrollments(): Promise<MyEnrollment[]> {
    return this.call('/me/enrollments', { auth: true });
  }

  /** Envío del formulario Únete a la API. */
  submitJoin(data: Record<string, unknown>): Promise<unknown> {
    return this.call('/join-requests', { method: 'POST', body: data });
  }

  private start(s: Session): Member {
    this.token = s.accessToken;
    this.user.set(s.user);
    localStorage.setItem(HINT, '1');
    return s.user;
  }

  private clear(): void {
    this.token = null;
    this.user.set(null);
    localStorage.removeItem(HINT);
  }

  /** Renovación de un solo vuelo: varias peticiones con 401 comparten la misma renovación. */
  private refresh(): Promise<boolean> {
    this.refreshing ??= this.call<Session>('/auth/refresh', { method: 'POST' })
      .then((s) => (this.start(s), true))
      .catch(() => (this.clear(), false))
      .finally(() => (this.refreshing = null));
    return this.refreshing;
  }

  private async call<T>(path: string, init: Init = {}, retried = false): Promise<T> {
    if (!this.enabled) throw new ApiError(0, 'disabled', 'El acceso de miembros todavía no está habilitado.');
    if (init.auth && !this.token && !retried && !(await this.refresh())) throw new ApiError(401, 'unauthorized', 'Necesitas iniciar sesión.');
    const headers: Record<string, string> = { 'X-Requested-With': 'mi-viejo' };
    if (init.body !== undefined) headers['Content-Type'] = 'application/json';
    if (init.auth && this.token) headers['Authorization'] = `Bearer ${this.token}`;
    let res: Response;
    try {
      res = await fetch(`${API_URL}${path}`, { method: init.method ?? 'GET', headers, credentials: 'include', body: init.body === undefined ? undefined : JSON.stringify(init.body) });
    } catch {
      throw new ApiError(0, 'network', 'No pudimos conectar. Revisa tu conexión e inténtalo de nuevo.');
    }
    if (res.status === 401 && init.auth && !retried && (await this.refresh())) return this.call<T>(path, init, true);
    if (res.status === 204) return undefined as T;
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiError(res.status, body.code ?? 'error', body.message ?? 'Ocurrió un error. Inténtalo de nuevo.');
    return body as T;
  }
}

interface Session { accessToken: string; expiresIn: number; user: Member }
/** Marca «hubo sesión en este navegador». No contiene tokens ni datos personales. */
const HINT = 'mv:session';
