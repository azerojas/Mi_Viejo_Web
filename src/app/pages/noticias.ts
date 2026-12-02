import { Component, DOCUMENT, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { img } from '../core/config';
import { ContentService } from '../core/content.service';
import { capitalize, dateLabel, shortDate } from '../core/dates';
import { NewsItem } from '../core/models';
import { paragraphs, readingTime } from '../core/text';
import { IconComponent } from '../shared/icon.component';
import { RevealDirective } from '../shared/reveal.directive';
import { MessagePage } from './mensaje';

@Component({
  selector: 'app-noticias',
  styleUrl: './noticias.css',
  imports: [RouterLink, RevealDirective],
  template: `
    <div class="paper">
      <header class="paper-masthead">
        <div class="container">
          <div class="paper-topline">
            <span>{{ today }}</span>
            <span class="paper-edition">Edición digital</span>
          </div>
          <h1 class="paper-title">Noticias <em>Mi Viejo</em></h1>
          <p class="paper-tagline">La actualidad de la familia caporal · Folklore boliviano</p>
        </div>
      </header>

      <div class="paper-ticker" aria-label="Lo último">
        <span class="paper-ticker-label"><i class="pulse-dot" aria-hidden="true"></i>Lo último</span>
        <div class="paper-ticker-track">
          <div class="paper-ticker-move">
            @for (round of [0, 1, 2]; track round) {
              @for (n of all; track n.id) {
                <a [routerLink]="link(n)" [attr.tabindex]="round ? -1 : null" [attr.aria-hidden]="round ? 'true' : null">{{ n.title }}</a>
              }
            }
          </div>
        </div>
      </div>

      <div class="container paper-body">
        @let list = all;
        @if (list.length) {
          @let lead = list[0];
          <div class="paper-front">
            <article class="paper-lead" reveal>
              <a [routerLink]="link(lead)" class="paper-lead-media">
                <img [src]="img(lead.image)" [alt]="lead.caption ?? lead.title" fetchpriority="high" />
              </a>
              <div class="paper-lead-copy">
                <p class="paper-cat">{{ lead.category }}</p>
                <h2><a [routerLink]="link(lead)">{{ lead.title }}</a></h2>
                <p class="paper-dek">{{ lead.summary }}</p>
                <p class="paper-meta">Por Redacción Mi Viejo · <time [attr.datetime]="lead.date">{{ dateLabel(lead.date) }}</time> · {{ minutes(lead) }} min de lectura</p>
              </div>
            </article>

            <aside class="paper-latest" aria-labelledby="latest-title">
              <h2 id="latest-title" class="paper-rubric">Lo más reciente</h2>
              <ol>
                @for (n of all; track n.id; let i = $index) {
                  <li>
                    <span class="paper-num">{{ i + 1 }}</span>
                    <div>
                      <time [attr.datetime]="n.date">{{ short(n.date) }}</time>
                      <a [routerLink]="link(n)">{{ n.title }}</a>
                    </div>
                  </li>
                }
              </ol>
            </aside>
          </div>

          @if (list.length > 1) {
            <h2 class="paper-rubric">Más noticias</h2>
            <div class="paper-grid">
              @for (n of list.slice(1); track n.id) {
                <article class="paper-story" reveal>
                  <a [routerLink]="link(n)" class="paper-story-media"><img [src]="img(n.image)" [alt]="n.caption ?? n.title" loading="lazy" /></a>
                  <p class="paper-cat">{{ n.category }}</p>
                  <h3><a [routerLink]="link(n)">{{ n.title }}</a></h3>
                  <p class="paper-summary">{{ n.summary }}</p>
                  <p class="paper-meta"><time [attr.datetime]="n.date">{{ dateLabel(n.date) }}</time> · {{ minutes(n) }} min</p>
                </article>
              }
            </div>
          }
        } @else {
          <div class="empty"><p>Todavía no hay noticias publicadas.</p></div>
        }
      </div>
    </div>
  `,
})
export class NoticiasPage {
  readonly all = inject(ContentService).newsByDate();
  readonly today = capitalize(new Intl.DateTimeFormat('es-BO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date()));
  readonly img = img;
  readonly dateLabel = dateLabel;
  readonly minutes = readingTime;
  readonly short = shortDate;
  link(n: NewsItem): string { return `/noticias/${n.id}/`; }
}

/** Artículo con estructura de nota periodística. */
@Component({
  selector: 'app-noticia',
  styleUrl: './noticias.css',
  imports: [IconComponent, RouterLink, MessagePage],
  template: `
    @if (item(); as n) {
      <div class="paper paper-article-page">
        <div class="container paper-article-layout">
          <article class="paper-article">
            <nav class="paper-crumbs" aria-label="Ruta">
              <a routerLink="/noticias/">Noticias</a><span aria-hidden="true">›</span><span>{{ n.category }}</span>
            </nav>
            <p class="paper-cat">{{ n.category }}</p>
            <h1>{{ n.title }}</h1>
            <p class="paper-dek">{{ n.summary }}</p>
            <div class="paper-byline">
              <img src="/assets/images/logo-transparent.png" alt="" width="44" height="44" />
              <div>
                <strong>Redacción Mi Viejo</strong>
                <span><time [attr.datetime]="n.date">{{ dateLabel(n.date) }}</time> · {{ minutes(n) }} min de lectura</span>
              </div>
              <div class="paper-share" aria-label="Compartir">
                <a [href]="whatsapp()" target="_blank" rel="noopener" aria-label="Compartir en WhatsApp">WA</a>
                <a [href]="facebook()" target="_blank" rel="noopener" aria-label="Compartir en Facebook">f</a>
                <button type="button" (click)="copy()" [attr.aria-label]="copied() ? 'Enlace copiado' : 'Copiar enlace'"><app-icon [name]="copied() ? 'check' : 'link'" /></button>
              </div>
            </div>
            <figure class="paper-figure">
              <img [src]="img(n.image)" [alt]="n.caption ?? n.title" />
              @if (n.caption) { <figcaption>{{ n.caption }} <span>Foto: Mi Viejo</span></figcaption> }
            </figure>
            <div class="paper-text">
              @for (p of paragraphs(); track $index) { <p>{{ p }}</p> }
            </div>
            <a class="text-link back-link" routerLink="/noticias/"><app-icon name="arrow-left" /> Volver a noticias</a>
          </article>

          <aside class="paper-aside" aria-labelledby="aside-title">
            <h2 id="aside-title" class="paper-rubric">Más noticias</h2>
            @for (o of others(); track o.id) {
              <a class="paper-aside-item" [routerLink]="'/noticias/' + o.id + '/'">
                <img [src]="img(o.image)" alt="" loading="lazy" />
                <div><p class="paper-cat">{{ o.category }}</p><h3>{{ o.title }}</h3><time [attr.datetime]="o.date">{{ dateLabel(o.date) }}</time></div>
              </a>
            }
          </aside>
        </div>
      </div>
    } @else {
      <app-message code="404" title="Noticia no encontrada" text="Puede que la noticia haya sido retirada o el enlace sea incorrecto." />
    }
  `,
})
export class NoticiaPage {
  private readonly doc = inject(DOCUMENT);
  readonly id = input('');
  readonly img = img;
  readonly dateLabel = dateLabel;
  readonly minutes = readingTime;
  readonly copied = signal(false);
  private readonly site = inject(ContentService);
  readonly item = computed(() => this.site.news(this.id()));
  readonly paragraphs = computed(() => paragraphs(this.item()?.body ?? ''));
  readonly others = computed(() => this.site.newsByDate().filter((n) => n.id !== this.id()).slice(0, 4));
  readonly url = computed(() => `${this.doc.location.origin}/noticias/${this.id()}/`);
  readonly whatsapp = computed(() => `https://wa.me/?text=${encodeURIComponent(`${this.item()?.title ?? ''} ${this.url()}`)}`);
  readonly facebook = computed(() => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(this.url())}`);

  copy(): void {
    void navigator.clipboard?.writeText(this.url()).then(() => {
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    });
  }
}
