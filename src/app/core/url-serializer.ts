import { Injectable } from '@angular/core';
import { DefaultUrlSerializer, UrlTree } from '@angular/router';

/**
 * El sitio escribe sus rutas con barra final (`/cuenta/`, como las publica el hosting estático). El enlace del
 * navegador y `routerLink` ya la toleran, pero `router.navigateByUrl('/cuenta/')` la interpretaba como un segmento
 * vacío extra y caía en la página 404. Este serializador la quita al interpretar cualquier URL.
 */
@Injectable()
export class TrailingSlashUrlSerializer extends DefaultUrlSerializer {
  override parse(url: string): UrlTree {
    return super.parse(url.replace(/(.)\/+(?=$|[?#])/, '$1'));
  }
}
