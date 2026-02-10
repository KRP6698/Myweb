
import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';

import authRoutes from './auth/routes.js';
import postRoutes from './posts/routes.js';
import commentRoutes from './comments/routes.js';

const app = express();
app.use(helmet());
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());

// เปิดเฉพาะ origin ของ front-end
app.use(cors({
  origin: process.env.ALLOWED_ORIGIN,
  credentials: true
}));

// rate limit เบื้องต้น
app.use(rateLimit({ windowMs: 60 * 1000, max: 120 }));

app.get('/health', (_, res)=>res.json({ ok:true }));
app.use('/auth', authRoutes);
app.use('/posts', postRoutes);
app.use('/comments', commentRoutes);

const port = process.env.PORT || 8080;
app.listen(port, () => console.log(`API running on :${port}`));
