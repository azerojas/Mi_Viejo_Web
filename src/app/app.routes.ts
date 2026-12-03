import { ActivatedRouteSnapshot, Routes } from '@angular/router';
import { inject } from '@angular/core';
import { ContentService } from './core/content.service';

const t = (label: string) => `${label} | Caporales Mi Viejo`;

/** Título de las páginas de detalle según el contenido (patrón Factory). */
const detailTitle = (kind: 'event' | 'news', fallback: string) => (route: ActivatedRouteSnapshot) => {
  const site = inject(ContentService);
  const id = route.paramMap.get('id');
  return t((kind === 'event' ? site.event(id) : site.news(id))?.title ?? fallback);
};

/** Cada página se descarga solo cuando se visita (carga diferida). */
export const routes: Routes = [
  { path: '', loadComponent: () => import('./pages/home').then((m) => m.HomePage), title: 'Caporales Mi Viejo | Tradición que danza', data: { description: 'Caporales Mi Viejo: agrupación de folklore boliviano. Cuenta regresiva al Carnaval de Oruro, historia, próximos eventos y noticias.' } },
  { path: 'nosotros', loadComponent: () => import('./pages/nosotros').then((m) => m.NosotrosPage), title: t('Nosotros'), data: { description: 'Conoce al fundador, a los guías de bloque y a las filas Juchuy, Machos, Machas y Chinas de Caporales Mi Viejo.' } },
  { path: 'historia', loadComponent: () => import('./pages/historia').then((m) => m.HistoriaPage), title: t('Historia'), data: { description: 'La historia de Caporales Mi Viejo: desde los primeros pasos hasta hoy.' } },
  { path: 'galeria', loadComponent: () => import('./pages/galeria').then((m) => m.GaleriaPage), title: t('Galería'), data: { description: 'Fotos de las presentaciones y trajes de Caporales Mi Viejo.' } },
  { path: 'multimedia', loadComponent: () => import('./pages/multimedia').then((m) => m.MultimediaPage), title: t('Multimedia'), data: { description: 'Videos de Caporales Mi Viejo en el Carnaval de Oruro y otras entradas folclóricas.' } },
  { path: 'eventos', loadComponent: () => import('./pages/eventos').then((m) => m.EventosPage), title: t('Eventos'), data: { description: 'Agenda de presentaciones de Caporales Mi Viejo. Inscríbete en el próximo evento.' } },
  { path: 'eventos/:id', loadComponent: () => import('./pages/eventos').then((m) => m.EventoPage), title: detailTitle('event', 'Evento no encontrado') },
  { path: 'filiales', loadComponent: () => import('./pages/filiales').then((m) => m.FilialesPage), title: t('Filiales'), data: { description: 'Ciudades de Bolivia donde está presente Caporales Mi Viejo.' } },
  { path: 'indumentaria', loadComponent: () => import('./pages/indumentaria').then((m) => m.IndumentariaPage), title: t('Indumentaria'), data: { description: 'Los trajes de Machos y Cholitas de Caporales Mi Viejo.' } },
  { path: 'noticias', loadComponent: () => import('./pages/noticias').then((m) => m.NoticiasPage), title: t('Noticias'), data: { description: 'Noticias y novedades de Caporales Mi Viejo.' } },
  { path: 'noticias/:id', loadComponent: () => import('./pages/noticias').then((m) => m.NoticiaPage), title: detailTitle('news', 'Noticia no encontrada') },
  { path: 'unete', loadComponent: () => import('./pages/formulario').then((m) => m.FormularioPage), title: t('Únete'), data: { description: 'Inscríbete en Caporales Mi Viejo. No necesitas experiencia previa.' } },
  { path: 'contacto', redirectTo: 'unete' },
  { path: 'cuenta', loadComponent: () => import('./pages/cuenta').then((m) => m.CuentaPage), title: t('Mi cuenta'), data: { description: 'Tu cuenta de miembro de Caporales Mi Viejo.' } },
  { path: 'activar', loadComponent: () => import('./pages/clave').then((m) => m.ClavePage), title: t('Activa tu cuenta'), data: { mode: 'activar', description: 'Crea tu contraseña de miembro.' } },
  { path: 'restablecer', loadComponent: () => import('./pages/clave').then((m) => m.ClavePage), title: t('Nueva contraseña'), data: { mode: 'restablecer', description: 'Restablece tu contraseña.' } },
  { path: 'recuperar', loadComponent: () => import('./pages/clave').then((m) => m.RecuperarPage), title: t('Recuperar contraseña'), data: { description: 'Recupera el acceso a tu cuenta.' } },
  { path: 'ingresar', loadComponent: () => import('./pages/ingresar').then((m) => m.IngresarPage), title: t('Ingresar'), data: { description: 'Acceso de miembros de Caporales Mi Viejo.' } },
  {
    path: 'gracias', loadComponent: () => import('./pages/mensaje').then((m) => m.MessagePage), title: t('Gracias'),
    data: { code: '¡GRACIAS!', kicker: 'Mensaje recibido', title: '¡Gracias por escribirnos!', text: 'Recibimos tu información y te responderemos pronto.' },
  },
  {
    path: '**', loadComponent: () => import('./pages/mensaje').then((m) => m.MessagePage), title: t('Página no encontrada'),
    data: { code: '404', kicker: 'Error 404', title: 'No encontramos esta página', text: 'Es posible que el enlace haya cambiado. Te invitamos a seguir recorriendo el sitio.' },
  },
];
