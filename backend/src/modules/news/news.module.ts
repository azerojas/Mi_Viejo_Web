import { Body, Controller, Delete, Get, HttpCode, Injectable, Module, Param, Patch, Post, Query, Req, Res } from '@nestjs/common';
import { and, count, desc, eq, lte } from 'drizzle-orm';
import type { Response } from 'express';
import { z } from 'zod';
import { AuthedRequest, AuthUser, CurrentUser, Public, Roles } from '../../common/auth.decorators';
import { clientIp } from '../../common/client';
import { Conflict, NotFound } from '../../common/errors';
import { imageRef } from '../../common/media';
import { line, page, paged, slug, text, uuid, type Page } from '../../common/schemas';
import { ZodPipe } from '../../common/zod.pipe';
import { InjectDb, pgCode, type Db } from '../../db/database';
import { news } from '../../db/schema';
import { CacheService } from '../../infra/cache';
import { AuditService } from '../audit/audit.service';

const fields = {
  slug,
  title: line(2, 160),
  summary: line(2, 400),
  body: text(20_000).pipe(z.string().min(1)),
  category: line(2, 60),
  image: imageRef.nullable().optional(),
  caption: line(2, 300).nullable().optional(),
  publishedAt: z.iso.datetime({ offset: true }).transform((v) => new Date(v)).optional(),
  published: z.boolean().optional(),
};
const CreateNewsDto = z.strictObject(fields);
const UpdateNewsDto = z.strictObject(fields).partial().refine((v) => Object.keys(v).length > 0, 'Envía al menos un campo.');
type CreateNewsDto = z.infer<typeof CreateNewsDto>;
type UpdateNewsDto = z.infer<typeof UpdateNewsDto>;
type NewsRow = typeof news.$inferSelect;

const CACHE_SPACE = 'news';
const toPublic = (n: NewsRow) => ({ id: n.id, slug: n.slug, title: n.title, summary: n.summary, body: n.body, category: n.category, image: n.image, caption: n.caption, date: n.publishedAt });

@Injectable()
export class NewsService {
  constructor(@InjectDb() private readonly db: Db, private readonly cache: CacheService, private readonly audit: AuditService) {}

  /** Solo publicadas y con fecha ya cumplida (permite programar publicaciones). */
  list(p: Page) {
    return this.cache.wrap(CACHE_SPACE, `list:${p.page}:${p.limit}`, 60, async () => {
      const where = and(eq(news.published, true), lte(news.publishedAt, new Date()));
      const [rows, [{ total }]] = await Promise.all([
        this.db.select().from(news).where(where).orderBy(desc(news.publishedAt)).limit(p.limit).offset((p.page - 1) * p.limit),
        this.db.select({ total: count() }).from(news).where(where),
      ]);
      return paged(rows.map(toPublic), total, p);
    });
  }

  async bySlug(s: string) {
    const found = await this.cache.wrap(CACHE_SPACE, `slug:${s}`, 60, async () => {
      const [n] = await this.db.select().from(news).where(and(eq(news.slug, s), eq(news.published, true), lte(news.publishedAt, new Date())));
      return n ? toPublic(n) : null;
    });
    if (!found) throw NotFound('Noticia');
    return found;
  }

  async adminList(p: Page) {
    const [rows, [{ total }]] = await Promise.all([
      this.db.select().from(news).orderBy(desc(news.publishedAt)).limit(p.limit).offset((p.page - 1) * p.limit),
      this.db.select({ total: count() }).from(news),
    ]);
    return paged(rows, total, p);
  }

  async create(dto: CreateNewsDto, actorId: string, ip: string) {
    try {
      const [n] = await this.db.insert(news).values(dto).returning();
      await this.after('news.create', n.id, actorId, ip);
      return n;
    } catch (err) {
      if (pgCode(err) === '23505') throw Conflict('slug_taken', 'Ya existe una noticia con ese identificador.');
      throw err;
    }
  }

  async update(id: string, dto: UpdateNewsDto, actorId: string, ip: string) {
    try {
      const [n] = await this.db.update(news).set(dto).where(eq(news.id, id)).returning();
      if (!n) throw NotFound('Noticia');
      await this.after('news.update', id, actorId, ip);
      return n;
    } catch (err) {
      if (pgCode(err) === '23505') throw Conflict('slug_taken', 'Ya existe una noticia con ese identificador.');
      throw err;
    }
  }

  async remove(id: string, actorId: string, ip: string): Promise<void> {
    const [n] = await this.db.delete(news).where(eq(news.id, id)).returning({ id: news.id });
    if (!n) throw NotFound('Noticia');
    await this.after('news.delete', id, actorId, ip);
  }

  private async after(action: string, id: string, actorId: string, ip: string) {
    await this.audit.record({ actorId, action, entity: 'news', entityId: id, ip });
    await this.cache.invalidate(CACHE_SPACE);
  }
}

@Controller()
export class NewsController {
  constructor(private readonly newsService: NewsService) {}

  @Public()
  @Get('news')
  list(@Query(new ZodPipe(page)) p: Page, @Res({ passthrough: true }) res: Response) {
    res.setHeader('Cache-Control', 'public, max-age=60');
    return this.newsService.list(p);
  }

  @Public()
  @Get('news/:slug')
  get(@Param('slug', new ZodPipe(slug)) s: string, @Res({ passthrough: true }) res: Response) {
    res.setHeader('Cache-Control', 'public, max-age=60');
    return this.newsService.bySlug(s);
  }

  @Roles('admin')
  @Get('admin/news')
  adminList(@Query(new ZodPipe(page)) p: Page) {
    return this.newsService.adminList(p);
  }

  @Roles('admin')
  @Post('admin/news')
  create(@Body(new ZodPipe(CreateNewsDto)) dto: CreateNewsDto, @CurrentUser() u: AuthUser, @Req() req: AuthedRequest) {
    return this.newsService.create(dto, u.id, clientIp(req));
  }

  @Roles('admin')
  @Patch('admin/news/:id')
  update(@Param('id', new ZodPipe(uuid)) id: string, @Body(new ZodPipe(UpdateNewsDto)) dto: UpdateNewsDto, @CurrentUser() u: AuthUser, @Req() req: AuthedRequest) {
    return this.newsService.update(id, dto, u.id, clientIp(req));
  }

  @Roles('admin')
  @Delete('admin/news/:id')
  @HttpCode(204)
  remove(@Param('id', new ZodPipe(uuid)) id: string, @CurrentUser() u: AuthUser, @Req() req: AuthedRequest) {
    return this.newsService.remove(id, u.id, clientIp(req));
  }
}

@Module({ controllers: [NewsController], providers: [NewsService] })
export class NewsModule {}
