import { Component, OnInit, effect, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { img } from '../core/config';
import { eventDate } from '../core/dates';
import { ApiError, MyEnrollment, SessionService } from '../core/session.service';
import { IconComponent } from '../shared/icon.component';

/** Cuenta del miembro: sus datos, sus inscripciones (con opción de cancelar) y cerrar sesión. */
@Component({
  selector: 'app-cuenta',
  imports: [IconComponent, RouterLink],
  styleUrls: ['./ingresar.css', './cuenta.css'],
  template: `
    <section class="login account">
      <div class="login-glow" aria-hidden="true"></div>
      <div class="container account-layout">
        @if (session.user(); as u) {
          <header class="account-head">
            <p class="kicker"><span class="kicker-line" aria-hidden="true"></span>Mi cuenta</p>
            <h1>Hola, <em>{{ u.fullName.split(' ')[0] }}</em></h1>
            <ul class="account-facts">
              <li><app-icon name="mail" />{{ u.email }}</li>
              @if (u.branch) { <li><app-icon name="pin" />{{ u.branch }}</li> }
              @if (u.row) { <li><app-icon name="user" />Fila {{ u.row }}</li> }
            </ul>
            <button class="button button-ghost" type="button" (click)="logout()">Cerrar sesión</button>
          </header>

          <div class="login-card account-card">
            <div class="login-card-head"><h2>Mis inscripciones</h2></div>
            @if (error()) { <p class="login-notice is-error" role="alert">{{ error() }}</p> }
            @if (loading()) {
              <p class="account-empty">Cargando…</p>
            } @else if (!items().length) {
              <p class="account-empty">Todavía no te inscribiste en ningún evento.</p>
              <a class="button button-primary login-submit" routerLink="/eventos/">Ver eventos <app-icon name="arrow-right" /></a>
            } @else {
              <ul class="account-list">
                @for (it of items(); track it.id) {
                  <li>
                    @if (it.event.image) { <img [src]="img(it.event.image)" alt="" /> }
                    <div>
                      <a [routerLink]="'/eventos/' + it.event.slug + '/'"><strong>{{ it.event.title }}</strong></a>
                      <small>{{ label(it.event.date) }} · {{ it.event.place }}</small>
                    </div>
                    <button type="button" class="account-cancel" (click)="cancel(it)" [disabled]="busy() === it.id">{{ busy() === it.id ? 'Cancelando…' : 'Cancelar' }}</button>
                  </li>
                }
              </ul>
            }
          </div>
        }
      </div>
    </section>
  `,
})
export class CuentaPage implements OnInit {
  readonly session = inject(SessionService);
  private readonly router = inject(Router);
  readonly img = img;
  readonly items = signal<MyEnrollment[]>([]);
  readonly loading = signal(true);
  readonly busy = signal('');
  readonly error = signal('');

  constructor() {
    // Sin sesión (o sin API) no hay cuenta que mostrar: a ingresar.
    effect(() => {
      if (this.session.restored() && !this.session.user()) void this.router.navigateByUrl('/ingresar/');
    });
  }

  async ngOnInit(): Promise<void> {
    if (!this.session.enabled) return;
    try {
      this.items.set(await this.session.myEnrollments());
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 401)) this.error.set('No pudimos cargar tus inscripciones.');
    } finally {
      this.loading.set(false);
    }
  }

  label(date: string | null): string {
    return eventDate({ date: date ?? '' }).label;
  }

  async cancel(it: MyEnrollment): Promise<void> {
    if (!confirm(`¿Cancelar tu inscripción en «${it.event.title}»? Liberarás tu cupo.`)) return;
    this.busy.set(it.id);
    try {
      await this.session.cancelEnrollment(it.event.slug);
      this.items.update((list) => list.filter((x) => x.id !== it.id));
    } catch (err) {
      this.error.set(err instanceof ApiError ? err.message : 'No pudimos cancelar. Inténtalo de nuevo.');
    } finally {
      this.busy.set('');
    }
  }

  /** Primero se sale de la página (si no, al quedar sin sesión redirigiría a «Ingresar»). */
  async logout(): Promise<void> {
    await this.router.navigateByUrl('/');
    await this.session.logout();
  }
}
