import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BagService } from '../../core/bag.service';
import { Product, SessionService, bs } from '../../core/session.service';
import { IconComponent } from '../../shared/icon.component';
import { PageHeroComponent } from '../../shared/page-hero.component';
import { ProductArtComponent, tone } from './product-art.component';

const CATEGORIES = [
  { id: '', label: 'Todo' },
  { id: 'ropa', label: 'Ropa' },
  { id: 'accesorios', label: 'Accesorios' },
] as const;

/** Catálogo de la tienda de ropa y accesorios, con filtro por categoría (`?categoria=`). Ver es libre. */
@Component({
  selector: 'app-tienda',
  imports: [IconComponent, PageHeroComponent, ProductArtComponent, RouterLink],
  styleUrl: './tienda.css',
  template: `
    <app-page-hero kicker="Tienda oficial" title="Viste" accent="Mi Viejo" subtitle="Ropa y accesorios de la agrupación, con envío a toda Bolivia." />

    <section class="section" aria-labelledby="merch-title">
      <div class="container">
        <h2 id="merch-title" class="sr-only">Productos</h2>
        <div class="merch-bar">
          <nav class="merch-filters" aria-label="Categorías">
            @for (c of categories; track c.id) {
              <a class="merch-chip" [class.active]="category() === c.id" routerLink="/tienda/" [queryParams]="c.id ? { categoria: c.id } : {}" [attr.aria-current]="category() === c.id ? 'page' : null">{{ c.label }}</a>
            }
          </nav>
          <a class="merch-bag-link" routerLink="/tienda/bolsa/"><app-icon name="bag" /> Mi bolsa @if (bag.count()) { <span class="merch-count">{{ bag.count() }}</span> }</a>
        </div>

        @if (!session.enabled) {
          <p class="merch-empty" role="status">La tienda en línea todavía no está habilitada. Para pedidos, escríbenos con el botón de WhatsApp de la esquina.</p>
        } @else if (loading()) {
          <ul class="merch-grid" aria-hidden="true">
            @for (n of [1, 2, 3, 4]; track n) { <li class="merch-card is-skeleton"><div class="merch-sk-art"></div><div class="merch-body"><span></span><span></span></div></li> }
          </ul>
          <p class="sr-only" role="status">Cargando productos…</p>
        } @else if (error()) {
          <p class="merch-empty" role="alert">No pudimos cargar la tienda. <button class="merch-remove" type="button" (click)="load()">Reintentar</button></p>
        } @else if (!shown().length) {
          <p class="merch-empty" role="status">No hay productos en esta categoría por ahora.</p>
        } @else {
          <ul class="merch-grid">
            @for (p of shown(); track p.slug) {
              <li class="merch-card" [class.is-out]="!p.available">
                <a class="merch-link" [routerLink]="'/tienda/' + p.slug + '/'">
                  <div class="merch-art">
                    <app-product-art [image]="p.image" [color]="p.variants[0]?.color ?? ''" />
                    @if (!p.available) { <span class="merch-badge">Agotado</span> }
                    @else if (p.available <= 5) { <span class="merch-badge is-low">Últimas unidades</span> }
                  </div>
                  <div class="merch-body">
                    <span class="merch-cat">{{ p.category === 'ropa' ? 'Ropa' : 'Accesorios' }}</span>
                    <h3>{{ p.name }}</h3>
                    <div class="merch-foot">
                      <span class="merch-price">{{ bs(p.priceCents) }}</span>
                      @if (colors(p).length > 1) {
                        <span class="merch-dots" [attr.aria-label]="colors(p).length + ' colores: ' + colors(p).join(', ')" role="img">
                          @for (c of colors(p); track c) { <i [style.--dot]="tone(c) || null"></i> }
                        </span>
                      }
                    </div>
                  </div>
                </a>
              </li>
            }
          </ul>
        }
      </div>
    </section>
  `,
})
export class TiendaPage implements OnInit {
  /** Categoría elegida (de `?categoria=`). */
  readonly categoria = input('');
  readonly session = inject(SessionService);
  readonly bag = inject(BagService);
  readonly bs = bs;
  readonly tone = tone;
  readonly categories = CATEGORIES;
  readonly products = signal<Product[]>([]);
  readonly loading = signal(true);
  readonly error = signal(false);
  readonly category = computed(() => (CATEGORIES.some((c) => c.id === this.categoria()) ? this.categoria() : ''));
  readonly shown = computed(() => this.products().filter((p) => !this.category() || p.category === this.category()));

  ngOnInit(): void {
    void this.load();
  }

  colors(p: Product): string[] {
    return [...new Set(p.variants.map((v) => v.color).filter(Boolean))];
  }

  async load(): Promise<void> {
    if (!this.session.enabled) return this.loading.set(false);
    this.loading.set(true);
    this.error.set(false);
    try {
      this.products.set((await this.session.storeProducts()).products);
    } catch {
      this.error.set(true);
    } finally {
      this.loading.set(false);
    }
  }
}
