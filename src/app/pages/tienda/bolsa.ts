import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { BagLine, BagService, MAX_PER_LINE, variantLabel } from '../../core/bag.service';
import { SessionService, bs } from '../../core/session.service';
import { IconComponent } from '../../shared/icon.component';
import { ProductArtComponent } from './product-art.component';

/** Bolsa de compras: cantidades, quitar y subtotal. Revisa el stock al abrirse; el envío se elige en el siguiente paso. */
@Component({
  selector: 'app-bolsa',
  imports: [IconComponent, ProductArtComponent, RouterLink],
  styleUrls: ['../entradas.css', './tienda.css'],
  template: `
    <section class="section merch-page">
      <div class="container">
        <a class="merch-back" routerLink="/tienda/"><app-icon name="arrow-left" /> Seguir comprando</a>
        <h1 class="merch-title">Mi bolsa</h1>

        @if (!bag.lines().length) {
          <div class="merch-empty">
            <app-icon name="bag" />
            <p>Tu bolsa está vacía.</p>
            <a class="button button-primary" routerLink="/tienda/">Ver la tienda <app-icon name="arrow-right" /></a>
          </div>
        } @else {
          <div class="merch-bag">
            <ul class="merch-lines">
              @for (l of bag.lines(); track l.variantId) {
                @let max = maxFor(l);
                <li class="merch-line">
                  <app-product-art [color]="l.color" [image]="images()[l.variantId] ?? null" />
                  <div class="merch-line-info">
                    <a [routerLink]="'/tienda/' + l.slug + '/'">{{ l.name }}</a>
                    @if (label(l)) { <small>{{ label(l) }}</small> }
                    <span class="merch-price">{{ bs(l.priceCents * l.quantity) }}</span>
                    @if (max === 0) { <small class="merch-stock is-low">Ya no hay stock de esta opción. Quítala para continuar.</small> }
                    @else if (l.quantity > max) { <small class="merch-stock is-low">Solo quedan {{ max }}.</small> }
                  </div>
                  <div class="merch-line-actions">
                    <div class="shop-stepper" role="group" [attr.aria-label]="'Cantidad de ' + l.name">
                      <button type="button" (click)="bag.setQuantity(l.variantId, l.quantity - 1)" [disabled]="l.quantity <= 1" [attr.aria-label]="'Quitar una unidad de ' + l.name"><app-icon name="minus" /></button>
                      <output aria-live="polite">{{ l.quantity }}</output>
                      <button type="button" (click)="bag.setQuantity(l.variantId, l.quantity + 1)" [disabled]="l.quantity >= max" [attr.aria-label]="'Agregar una unidad de ' + l.name"><app-icon name="plus" /></button>
                    </div>
                    <button class="merch-remove" type="button" (click)="bag.remove(l.variantId)"><app-icon name="trash" /> Quitar</button>
                  </div>
                </li>
              }
            </ul>

            <aside class="merch-summary" aria-labelledby="sum-title">
              <h2 id="sum-title">Resumen</h2>
              <p class="merch-row"><span>Productos ({{ bag.count() }})</span><span>{{ bs(bag.subtotal()) }}</span></p>
              <p class="merch-row"><span>Envío</span><span>Se elige al pagar</span></p>
              <p class="merch-row is-total"><span>Subtotal</span><strong>{{ bs(bag.subtotal()) }}</strong></p>
              <button class="button button-primary" type="button" (click)="checkout()" [disabled]="blocked()">
                {{ session.user() ? 'Continuar con la compra' : 'Ingresar para comprar' }} <app-icon name="arrow-right" />
              </button>
              @if (!session.user()) {
                <p class="merch-note">Para comprar necesitas una cuenta de fraterno. Tu bolsa se guarda mientras ingresas. <a class="merch-back" routerLink="/registro/" [queryParams]="{ volver: '/tienda/checkout/' }">Crear cuenta</a></p>
              } @else {
                <p class="merch-note">Elige recojo sin costo o envío a domicilio en el siguiente paso.</p>
              }
            </aside>
          </div>
        }
      </div>
    </section>
  `,
  styles: `
    .merch-page { padding-top: clamp(7rem, 12vw, 8.5rem); }
    .merch-title { margin: .5rem 0 clamp(1.5rem, 3vw, 2.25rem); font-size: clamp(2.4rem, 5vw, 3.8rem); line-height: .92; text-transform: uppercase; }
  `,
})
export class BolsaPage implements OnInit {
  readonly bag = inject(BagService);
  readonly session = inject(SessionService);
  private readonly router = inject(Router);
  readonly bs = bs;
  readonly label = variantLabel;
  /** Stock actual por variante (null = aún sin revisar). */
  readonly stock = signal<Record<string, number> | null>(null);
  readonly images = signal<Record<string, string | null>>({});
  readonly blocked = computed(() => !this.bag.lines().length || this.bag.lines().some((l) => l.quantity > this.maxFor(l)));

  async ngOnInit(): Promise<void> {
    if (!this.session.enabled || !this.bag.lines().length) return;
    try {
      const { products } = await this.session.storeProducts();
      const stock: Record<string, number> = {};
      const images: Record<string, string | null> = {};
      for (const p of products) for (const v of p.variants) {
        stock[v.id] = v.available;
        images[v.id] = p.image;
      }
      // Lo que ya no existe en la tienda cuenta como sin stock.
      for (const l of this.bag.lines()) stock[l.variantId] ??= 0;
      this.stock.set(stock);
      this.images.set(images);
    } catch {
      /* sin conexión: el servidor valida el stock al pedir */
    }
  }

  maxFor(l: BagLine): number {
    const s = this.stock();
    return Math.min(MAX_PER_LINE, s ? (s[l.variantId] ?? 0) : MAX_PER_LINE);
  }

  checkout(): void {
    if (this.session.user()) void this.router.navigateByUrl('/tienda/checkout/');
    else void this.router.navigate(['/ingresar/'], { queryParams: { volver: '/tienda/checkout/' } });
  }
}
