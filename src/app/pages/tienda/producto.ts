import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BagService, MAX_PER_LINE } from '../../core/bag.service';
import { Product, SessionService, bs } from '../../core/session.service';
import { IconComponent } from '../../shared/icon.component';
import { MessagePage } from '../mensaje';
import { ProductArtComponent, tone } from './product-art.component';

/** Ficha de un producto: color, talla, cantidad y «Agregar a la bolsa». Las tallas sin stock del color elegido se ven tachadas. */
@Component({
  selector: 'app-producto',
  imports: [IconComponent, MessagePage, ProductArtComponent, RouterLink],
  styleUrls: ['../ingresar.css', '../entradas.css', './tienda.css'],
  template: `
    @if (product(); as p) {
      <section class="container merch-product">
        <div class="merch-art">
          <app-product-art [image]="p.image" [color]="color()" [alt]="p.name + (color() ? ', color ' + color() : '')" />
        </div>

        <div class="merch-detail">
          <a class="merch-back" routerLink="/tienda/" [queryParams]="{ categoria: p.category }"><app-icon name="arrow-left" /> {{ p.category === 'ropa' ? 'Ropa' : 'Accesorios' }}</a>
          <h1>{{ p.name }}</h1>
          <p class="merch-price">{{ bs(p.priceCents) }}</p>
          @if (p.description) { <p class="merch-desc">{{ p.description }}</p> }

          @if (colors().length > 1 || colors()[0]) {
            <fieldset class="merch-option">
              <legend>Color: <strong>{{ color() || 'elige uno' }}</strong></legend>
              <div class="merch-choices">
                @for (c of colors(); track c) {
                  <label class="merch-choice">
                    <input type="radio" name="color" [value]="c" [checked]="color() === c" (change)="pickColor(c)" [disabled]="!stockOf(c)" />
                    <span><i [style.--dot]="tone(c) || null" aria-hidden="true"></i>{{ c }}</span>
                  </label>
                }
              </div>
            </fieldset>
          }

          @if (sizes().length > 1 || sizes()[0]) {
            <fieldset class="merch-option">
              <legend>Talla: <strong>{{ size() || 'elige una' }}</strong></legend>
              <div class="merch-choices">
                @for (s of sizes(); track s) {
                  @let v = find(color(), s);
                  <label class="merch-choice">
                    <input type="radio" name="size" [value]="s" [checked]="size() === s" (change)="pickSize(s)" [disabled]="!v || !v.available" />
                    <span>{{ s }}@if (v && !v.available) { <span class="sr-only"> (agotada)</span> }</span>
                  </label>
                }
              </div>
            </fieldset>
          }

          @if (variant(); as v) {
            <div class="merch-buy">
              <div class="shop-stepper" role="group" aria-label="Cantidad">
                <button type="button" (click)="qty.set(qty() - 1)" [disabled]="qty() <= 1" aria-label="Quitar una unidad"><app-icon name="minus" /></button>
                <output aria-live="polite" [attr.aria-label]="qty() + ' unidades'">{{ qty() }}</output>
                <button type="button" (click)="qty.set(qty() + 1)" [disabled]="qty() >= room()" aria-label="Agregar una unidad"><app-icon name="plus" /></button>
              </div>
              <button class="button button-primary" type="button" (click)="add()" [disabled]="room() < 1"><app-icon name="bag" /> Agregar a la bolsa</button>
            </div>
            <p class="merch-stock" [class.is-low]="v.available <= 3">
              @if (room() < 1) { Ya tienes en tu bolsa todo lo disponible de esta opción. }
              @else if (v.available <= 3) { ¡Quedan {{ v.available }}! }
              @else { Disponible }
            </p>
          } @else if (!p.available) {
            <p class="login-notice" role="status">Este producto está agotado por ahora.</p>
          } @else {
            <p class="merch-stock">Elige {{ !color() && colors()[0] ? 'el color' : 'la talla' }} para agregarlo a tu bolsa.</p>
          }

          @if (added()) {
            <p class="merch-added" role="status">Agregado a tu bolsa ({{ added() }}). <a routerLink="/tienda/bolsa/">Ver mi bolsa</a></p>
          }

          <ul class="merch-perks">
            <li><app-icon name="pin" /> Recojo sin costo o envío a domicilio a toda Bolivia.</li>
            <li><app-icon name="shield" /> Pago en línea con tu cuenta de fraterno.</li>
          </ul>
        </div>
      </section>
    } @else if (missing()) {
      <app-message code="404" kicker="Tienda" title="No encontramos este producto" text="Puede que ya no esté a la venta. Mira lo que hay en la tienda." />
    } @else {
      <section class="container merch-product"><p class="sr-only" role="status">Cargando producto…</p></section>
    }
  `,
})
export class ProductoPage implements OnInit {
  readonly slug = input('');
  readonly session = inject(SessionService);
  private readonly bag = inject(BagService);
  readonly bs = bs;
  readonly tone = tone;
  readonly product = signal<Product | null>(null);
  readonly missing = signal(false);
  readonly color = signal('');
  readonly size = signal('');
  readonly qty = signal(1);
  readonly added = signal('');

  readonly colors = computed(() => [...new Set(this.product()?.variants.map((v) => v.color) ?? [])]);
  readonly sizes = computed(() => [...new Set(this.product()?.variants.map((v) => v.size) ?? [])]);
  readonly variant = computed(() => {
    const v = this.find(this.color(), this.size());
    return v && v.available > 0 ? v : null;
  });
  /** Cuántas más se pueden agregar: lo que queda menos lo que ya está en la bolsa, con el tope por producto. */
  readonly room = computed(() => {
    const v = this.variant();
    if (!v) return 0;
    const inBag = this.bag.lines().find((l) => l.variantId === v.id)?.quantity ?? 0;
    return Math.max(0, Math.min(v.available, MAX_PER_LINE) - inBag);
  });

  async ngOnInit(): Promise<void> {
    if (!this.session.enabled) return this.missing.set(true);
    try {
      const p = await this.session.storeProduct(this.slug());
      this.product.set(p);
      // Preselecciona el primer color con stock y, si hay una sola talla, esa talla.
      this.color.set(this.colors().find((c) => this.stockOf(c)) ?? this.colors()[0] ?? '');
      if (this.sizes().length === 1) this.size.set(this.sizes()[0]);
    } catch {
      // 404 o sin conexión: se muestra «no encontrado» en vez de una pantalla vacía.
      this.missing.set(true);
    }
  }

  find(color: string, size: string) {
    return this.product()?.variants.find((v) => v.color === color && v.size === size);
  }

  stockOf(color: string): number {
    return this.product()?.variants.filter((v) => v.color === color).reduce((n, v) => n + v.available, 0) ?? 0;
  }

  pickColor(c: string): void {
    this.color.set(c);
    // Si la talla elegida no tiene stock en el nuevo color, se suelta.
    if (this.size() && !this.find(c, this.size())?.available && this.sizes().length > 1) this.size.set('');
    this.reset();
  }

  pickSize(s: string): void {
    this.size.set(s);
    this.reset();
  }

  add(): void {
    const p = this.product();
    const v = this.variant();
    if (!p || !v) return;
    const n = Math.min(this.qty(), this.room());
    if (n < 1) return;
    this.bag.add({ variantId: v.id, slug: p.slug, name: p.name, size: v.size, color: v.color, priceCents: p.priceCents }, n, v.available);
    this.added.set([n === 1 ? '1 unidad' : `${n} unidades`, v.color, v.size].filter(Boolean).join(' · '));
    this.qty.set(1);
  }

  private reset(): void {
    this.qty.set(1);
    this.added.set('');
  }
}
