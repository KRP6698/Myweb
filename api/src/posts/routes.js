
import express from 'express';
import { query } from '../db.js';
import { requireAuth } from '../auth/middleware.js';

const router = express.Router();

// ดึงรายการโพสต์สาธารณะ (รองรับ q & period)
router.get('/', async (req, res) => {
  const { q, period, limit = 20, offset = 0 } = req.query;
  const filterPeriod = ['PAST','PRESENT','FUTURE'].includes(period) ? period : null;
  const params = [];
  let sql = `
    SELECT p.id, p.title, p.content, p.period, p.cover_image_url, p.created_at, u.username
    FROM posts p JOIN users u ON u.id = p.author_id
    WHERE p.is_public = TRUE
  `;
  if(filterPeriod){ params.push(filterPeriod); sql += ` AND p.period = $${params.length}`; }
  if(q){ params.push(`%${q}%`); params.push(`%${q}%`); sql += ` AND (LOWER(p.title) LIKE LOWER($${params.length-1}) OR LOWER(p.content) LIKE LOWER($${params.length}))`; }
  params.push(limit); params.push(offset);
  sql += ` ORDER BY p.created_at DESC LIMIT $${params.length-1} OFFSET $${params.length}`;
  const { rows } = await query(sql, params);
  res.json(rows);
});

// รายละเอียดโพสต์ (รวมรูปและแท็ก)
router.get('/:id', async (req, res) => {
  const { id } = req.params;
  const { rows } = await query(
    `SELECT p.*, u.username FROM posts p JOIN users u ON u.id=p.author_id WHERE p.id=$1`, [id]
  );
  if(!rows.length) return res.status(404).json({ error: 'not_found' });
  const post = rows[0];
  const imgs = await query(`SELECT id, image_url, alt_text, sort_order FROM post_images WHERE post_id=$1 ORDER BY sort_order ASC`, [id]);
  const tags = await query(`SELECT t.id, t.slug, t.display_name FROM post_tags pt JOIN tags t ON t.id=pt.tag_id WHERE pt.post_id=$1`, [id]);
  post.images = imgs.rows;
  post.tags = tags.rows;
  res.json(post);
});

// สร้างโพสต์ (ต้องล็อกอิน)
router.post('/', requireAuth, async (req, res) => {
  const { title, content, period, cover_image_url, tags = [], images = [] } = req.body;
  if(!title || !content || !['PAST','PRESENT','FUTURE'].includes(period)){
    return res.status(400).json({ error: 'invalid_fields' });
  }
  const ins = await query(
    `INSERT INTO posts (author_id, title, content, period, cover_image_url)
     VALUES ($1,$2,$3,$4,$5) RETURNING id`, [req.user.id, title, content, period, cover_image_url || null]
  );
  const postId = ins.rows[0].id;

  // แท็ก
  if(Array.isArray(tags) && tags.length){
    for(const t of tags){
      const slug = String(t).toLowerCase().trim().replace(/\s+/g,'-');
      const tag = await query(
        `INSERT INTO tags (slug, display_name)
         VALUES ($1,$2) ON CONFLICT (slug) DO UPDATE SET display_name=EXCLUDED.display_name
         RETURNING id`, [slug, t]
      );
      await query(`INSERT INTO post_tags (post_id, tag_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [postId, tag.rows[0].id]);
    }
  }

  // ภาพประกอบ (เก็บ data URL/URL)
  if(Array.isArray(images) && images.length){
    let order = 0;
    for(const img of images){
      await query(
        `INSERT INTO post_images (post_id, image_url, sort_order) VALUES ($1,$2,$3)`,
        [postId, img, order++]
      );
    }
  }

  res.status(201).json({ id: postId });
});

export default router;
