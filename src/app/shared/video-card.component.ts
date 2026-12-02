import { Component, computed, inject, input } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { RevealDirective } from './reveal.directive';

/** Video de YouTube (modo sin cookies) con título. */
@Component({
  selector: 'app-video-card',
  imports: [RevealDirective],
  template: `
    <article class="card video-card" reveal>
      <div class="video-frame">
        <iframe [src]="embed()" [title]="title()" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe>
      </div>
      <div class="card-body"><p class="kicker">{{ kicker() }}</p><h3>{{ title() }}</h3></div>
    </article>
  `,
})
export class VideoCardComponent {
  private readonly sanitizer = inject(DomSanitizer);
  readonly videoId = input.required<string>();
  readonly title = input.required<string>();
  readonly kicker = input('');
  /** Solo se confía en IDs de YouTube válidos antes de saltarse la protección de URLs. */
  readonly embed = computed(() => {
    const id = /^[\w-]{6,20}$/.test(this.videoId()) ? this.videoId() : '';
    return this.sanitizer.bypassSecurityTrustResourceUrl(`https://www.youtube-nocookie.com/embed/${id}?rel=0`);
  });
}
