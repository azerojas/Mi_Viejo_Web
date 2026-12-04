import { Injectable, computed, signal } from '@angular/core';
import { API_URL } from './config';

export type Role = 'member' | 'guide' | 'admin' | 'fraterno';
export interface Member { id: string; email: string; fullName: string; phone: string | null; branch: string | null; row: string | null; role: Role; status: string }
/**
 * Inscripción propia. Con costo nace `pending` (cupo reservado hasta `expiresAt`) y pasa a `confirmed` al pagar.
 * `code` (el QR) solo llega cuando está confirmada.
 */
export interface MyEnrollment {
  id: string; ref: string; status: 'pending' | 'confirmed' | 'cancelled'; code: string | null; enrolledAt: string;
  amountCents: number | null; currency: string | null; expiresAt: string | null; paidAt: string | null;
  event: { slug: string; title: string; date: string | null; time: string | null; place: string; image: string | null };
}
export interface EventSummary { slug: string; title: string; date: string | null; time: string | null; place: string; address: string | null; image: string | null }
export interface TicketType { id: string; name: string; description: string | null; priceCents: number; currency: string; available: number; maxPerOrder: number; salesOpen: boolean }
export interface ShopEvent { event: EventSummary; onSale: boolean; fromCents: number; available: number; types: number }
export interface ProductVariant { id: string; size: string; color: string; available: number }
export interface Product { slug: string; name: string; description: string | null; category: 'ropa' | 'accesorios'; priceCents: number; currency: string; image: string | null; available: number; variants: ProductVariant[] }
export interface DeliveryOptions { pickup: { place: string; hours: string }; cities: { name: string; cents: number; days: string }[]; holdMinutes: number }
export interface StoreOrderData { items: { variantId: string; quantity: number }[]; fulfillment: 'pickup' | 'delivery'; recipient: string; phone: string; city?: string; address?: string; reference?: string }
export interface StoreOrder {
  id: string; code: string; status: 'pending' | 'paid' | 'cancelled' | 'expired'; subtotalCents: number; shippingCents: number; totalCents: number; currency: string;
  fulfillment: 'pickup' | 'delivery'; recipient: string; phone: string; city: string | null; address: string | null; reference: string | null;
  pickup: { place: string; hours: string } | null; expiresAt: string; paidAt: string | null; createdAt: string;
  items: { variantId: string; name: string; size: string; color: string; quantity: number; unitPriceCents: number; slug: string; image: string | null }[];
}
export interface Catalog { event: EventSummary; onSale: boolean; maxPerPerson: number; holdMinutes: number; types: TicketType[] }
export interface Ticket { id: string; code: string; status: 'valid' | 'used' | 'void'; usedAt: string | null; type: string; orderCode: string; event: EventSummary }
export interface Order {
  id: string; code: string; status: 'pending' | 'paid' | 'cancelled' | 'expired'; totalCents: number; currency: string;
  expiresAt: string; paidAt: string | null; createdAt: string; event: EventSummary;
  items: { ticketTypeId: string; name: string; quantity: number; unitPriceCents: number }[]; tickets: Ticket[];
}
export type PaymentAction = { type: 'simulated' | 'done' } | { type: 'redirect'; url: string } | { type: 'qr'; image: string; expiresAt: string };
export interface RegisterData { fullName: string; email: string; phone?: string; acceptTerms: true; returnTo?: string; website?: string }
export interface EnrollResult { id: string; status: 'pending' | 'confirmed'; code: string | null; created: boolean; event: { slug: string; title: string }; amountCents: number | null; currency: string | null; expiresAt: string | null }

/** Error de la API con su código estable (`invalid_credentials`, `event_full`, …) y un mensaje listo para mostrar. */
export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}

type Init = { method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'; body?: unknown; auth?: boolean; headers?: Record<string, string> };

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

  /** Registro de fraterno: llega un correo para confirmar y crear la contraseña. */
  register(data: RegisterData): Promise<{ message: string }> {
    return this.call('/auth/register', { method: 'POST', body: data });
  }

  async verifyEmail(token: string, password: string): Promise<Member> {
    return this.start(await this.call<Session>('/auth/verify-email', { method: 'POST', body: { token, password } }));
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

  enrollment(id: string): Promise<MyEnrollment> {
    return this.call(`/me/enrollments/${encodeURIComponent(id)}`, { auth: true });
  }

  /** Inscripción con costo: abre el pago. */
  payEnrollment(id: string): Promise<{ action: PaymentAction; enrollment: MyEnrollment }> {
    return this.call(`/me/enrollments/${encodeURIComponent(id)}/pay`, { method: 'POST', auth: true });
  }

  /** Solo con la pasarela de prueba. */
  simulateEnrollmentPayment(id: string, outcome: 'approved' | 'rejected'): Promise<MyEnrollment> {
    return this.call(`/me/enrollments/${encodeURIComponent(id)}/simulated-confirm`, { method: 'POST', auth: true, body: { outcome } });
  }

  // ---- Entradas ----

  /** Tipos de entrada, precios y disponibilidad (público). */
  // ---- Tienda de ropa y accesorios ----

  storeProducts(): Promise<{ products: Product[] }> {
    return this.call('/store/products');
  }

  storeProduct(slug: string): Promise<Product> {
    return this.call(`/store/products/${encodeURIComponent(slug)}`);
  }

  storeDelivery(): Promise<DeliveryOptions> {
    return this.call('/store/delivery');
  }

  createStoreOrder(data: StoreOrderData, key: string): Promise<StoreOrder> {
    return this.call('/store/orders', { method: 'POST', auth: true, body: data, headers: { 'Idempotency-Key': key } });
  }

  storeOrder(id: string): Promise<StoreOrder> {
    return this.call(`/store/orders/${encodeURIComponent(id)}`, { auth: true });
  }

  myStoreOrders(): Promise<StoreOrder[]> {
    return this.call('/store/orders', { auth: true });
  }

  payStoreOrder(id: string): Promise<{ action: PaymentAction; order: StoreOrder }> {
    return this.call(`/store/orders/${encodeURIComponent(id)}/pay`, { method: 'POST', auth: true });
  }

  simulateStorePayment(orderId: string, outcome: 'approved' | 'rejected'): Promise<StoreOrder> {
    return this.call('/store/payments/simulated/confirm', { method: 'POST', auth: true, body: { orderId, outcome } });
  }

  cancelStoreOrder(id: string): Promise<void> {
    return this.call(`/store/orders/${encodeURIComponent(id)}`, { method: 'DELETE', auth: true });
  }

  // ---- Entradas ----

  /** Eventos con venta de entradas (página «Entradas»). */
  shopEvents(): Promise<{ events: ShopEvent[] }> {
    return this.call('/shop/events');
  }

  catalog(slug: string): Promise<Catalog> {
    return this.call(`/events/${encodeURIComponent(slug)}/tickets`);
  }

  /** Reserva. La clave de idempotencia hace que un reintento (doble clic, red lenta) no cree otra compra. */
  createOrder(event: string, items: { ticketTypeId: string; quantity: number }[], key: string): Promise<Order> {
    return this.call('/orders', { method: 'POST', auth: true, body: { event, items }, headers: { 'Idempotency-Key': key } });
  }

  order(id: string): Promise<Order> {
    return this.call(`/orders/${encodeURIComponent(id)}`, { auth: true });
  }

  pay(id: string): Promise<{ action: PaymentAction; order: Order }> {
    return this.call(`/orders/${encodeURIComponent(id)}/pay`, { method: 'POST', auth: true });
  }

  /** Solo con la pasarela de prueba. */
  simulatePayment(orderId: string, outcome: 'approved' | 'rejected'): Promise<Order> {
    return this.call('/payments/simulated/confirm', { method: 'POST', auth: true, body: { orderId, outcome } });
  }

  cancelOrder(id: string): Promise<unknown> {
    return this.call(`/orders/${encodeURIComponent(id)}`, { method: 'DELETE', auth: true });
  }

  /** Cambia el nombre y el celular de la cuenta; la sesión queda con los datos nuevos. */
  async updateProfile(data: { fullName?: string; phone?: string | null }): Promise<Member> {
    const user = await this.call<Member>('/auth/me', { method: 'PATCH', auth: true, body: data });
    this.user.set(user);
    return user;
  }

  /** Cambiar la contraseña cierra las otras sesiones; esta sigue con una sesión nueva. */
  async changePassword(currentPassword: string, newPassword: string): Promise<Member> {
    return this.start(await this.call<Session>('/auth/change-password', { method: 'POST', auth: true, body: { currentPassword, newPassword } }));
  }

  myTickets(): Promise<Ticket[]> {
    return this.call('/me/tickets', { auth: true });
  }

  myOrders(): Promise<Order[]> {
    return this.call('/me/orders', { auth: true });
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
    const headers: Record<string, string> = { 'X-Requested-With': 'mi-viejo', ...init.headers };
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

/** Ruta interna segura para volver tras ingresar (evita redirecciones a otros sitios: `//malicioso.com`, `https:`…). */
export const safeReturn = (path: string | null | undefined): string | null => (path && /^\/(?!\/)[a-z0-9/-]*$/.test(path) ? path : null);

/** Bolivianos con dos decimales: «Bs 80,00». */
export const bs = (cents: number): string => `Bs ${(cents / 100).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
/** Marca «hubo sesión en este navegador». No contiene tokens ni datos personales. */
const HINT = 'mv:session';
