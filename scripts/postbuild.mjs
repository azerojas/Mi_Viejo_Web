// Se ejecuta después de `npm run build`: genera robots.txt y sitemap.xml y vuelve absoluta la imagen para compartir.
// El dominio se toma de SITE_URL, o automáticamente de Netlify (URL) o Vercel (VERCEL_PROJECT_PRODUCTION_URL).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const out = 'dist/browser';
if (!existsSync(`${out}/index.html`)) process.exit(0);

const env = process.env;
const site = (env.SITE_URL || env.URL || (env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : '')).replace(/\/+$/, '');
const content = JSON.parse(readFileSync('public/content/contenido.json', 'utf8'));

const pages = ['', 'nosotros', 'historia', 'galeria', 'multimedia', 'eventos', 'filiales', 'indumentaria', 'noticias', 'unete']
  .concat((content.eventos ?? []).map((e) => `eventos/${e.id}`))
  .concat((content.noticias ?? []).map((n) => `noticias/${n.id}`));

let robots = 'User-agent: *\nAllow: /\nDisallow: /admin/\n';
if (site) {
  const urls = pages.map((p) => `  <url><loc>${site}/${p ? p + '/' : ''}</loc></url>`).join('\n');
  writeFileSync(`${out}/sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
  robots += `\nSitemap: ${site}/sitemap.xml\n`;
  const index = readFileSync(`${out}/index.html`, 'utf8')
    .replace('content="/og-default.jpg"', `content="${site}/og-default.jpg"`);
  writeFileSync(`${out}/index.html`, index);
  console.log(`postbuild: sitemap.xml (${pages.length} páginas) para ${site}`);
} else {
  console.log('postbuild: sin dominio (SITE_URL/URL/VERCEL_PROJECT_PRODUCTION_URL); se omite sitemap.xml');
}
writeFileSync(`${out}/robots.txt`, robots);
