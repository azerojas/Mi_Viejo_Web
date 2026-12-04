import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { whatsappLink } from './core/config';
import { BagService } from './core/bag.service';
import { SessionService } from './core/session.service';
import { IconComponent } from './shared/icon.component';

type NavItem = { label: string; href: string };

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterLinkActive, RouterOutlet, IconComponent],
  templateUrl: './app.html',
  styleUrl: './app.css',
  host: {
    '(window:scroll)': 'onScroll()',
    '(document:keydown.escape)': 'closeMenus()',
    '(document:click)': 'onDocumentClick($event)',
  },
})
export class AppComponent {
  readonly session = inject(SessionService);
  readonly bag = inject(BagService);
  readonly menuOpen = signal(false);
  readonly scrolled = signal(false);
  readonly currentYear = new Date().getFullYear();
  readonly whatsapp = whatsappLink('Hola, Mi Viejo. Tengo una consulta:');
  private readonly more = viewChild<ElementRef<HTMLDetailsElement>>('more');

  readonly featuredNavigation: NavItem[] = [
    { label: 'Inicio', href: '/' },
    { label: 'Nosotros', href: '/nosotros/' },
    { label: 'Galería', href: '/galeria/' },
    { label: 'Eventos', href: '/eventos/' },
    { label: 'Tienda', href: '/tienda/' },
  ];
  readonly moreNavigation: NavItem[] = [
    { label: 'Noticias', href: '/noticias/' },
    { label: 'Indumentaria', href: '/indumentaria/' },
    { label: 'Historia', href: '/historia/' },
    { label: 'Multimedia', href: '/multimedia/' },
    { label: 'Filiales', href: '/filiales/' },
  ];
  readonly navigation = [...this.featuredNavigation, ...this.moreNavigation];

  constructor() {
    inject(Router).events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => this.closeMenus());
  }

  onScroll(): void {
    this.scrolled.set(window.scrollY > 40);
  }

  closeMenus(): void {
    this.menuOpen.set(false);
    const more = this.more()?.nativeElement;
    if (more) more.open = false;
  }

  /** Si el foco sale del menú «Más» (por ejemplo con Tab), el menú se cierra en vez de quedar abierto encima de la página. */
  onMoreBlur(event: FocusEvent): void {
    const more = this.more()?.nativeElement;
    if (more?.open && !more.contains(event.relatedTarget as Node | null)) more.open = false;
  }

  onDocumentClick(event: MouseEvent): void {
    const more = this.more()?.nativeElement;
    if (more?.open && !more.contains(event.target as Node)) more.open = false;
  }
}
