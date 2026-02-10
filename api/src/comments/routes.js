
import express from 'express';
import { query } from '../db.js';
import { requireAuth } from '../auth/middleware.js';

const router = express.Router();

router.get('/:postId', async (req, res)=>{
  const { rows } = await query(
    `SELECT c.id, c.content, c.created_at, u.username
     FROM comments c JOIN users u ON u.id = c.author_id
     WHERE c.post_id = $1 ORDER BY c.created_at DESC`, [req.params.postId]
  );
  res.json(rows);
});

router.post('/:postId', requireAuth, async (req, res)=>{
  const text = String(req.body.content||'').trim();
  if(!text) return res.status(400).json({ error: 'empty_comment' });
  const badWords = ['หยาบคาย1','หยาบคาย2'];
  const lower = text.toLowerCase();
  if(badWords.some(w=>lower.includes(w))) return res.status(400).json({ error: 'inappropriate' });
  await query(
    `INSERT INTO comments (post_id, author_id, content) VALUES ($1,$2,$3)`,
    [req.params.postId, req.user.id, text]
  );
  res.status(201).json({ ok:true });
});

export default router;
