import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

interface IdempotencyEntry {
  orderNumber: string;
  subtotal: number;
  totalAmount: number;
  createdAt: number;
}

const recentIdempotency = new Map<string, IdempotencyEntry>();

function pruneIdempotencyCache() {
  const now = Date.now();
  for (const [key, entry] of recentIdempotency.entries()) {
    if (now - entry.createdAt > 15 * 60 * 1000) {
      recentIdempotency.delete(key);
    }
  }
}

function generateOrderNumber(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `CSP-${y}${m}${d}-${rand}`;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
      timestamp: new Date().toISOString(),
    });
  });

  app.post('/api/orders/validate', (req, res) => {
    try {
      pruneIdempotencyCache();
      const body = req.body as {
        idempotencyKey?: unknown;
        items?: Array<{ quantity?: unknown; unitPrice?: unknown; name?: unknown }>;
        designCost?: unknown;
        extraCost?: unknown;
        shippingCost?: unknown;
        discount?: unknown;
      };

      const idempotencyKey = typeof body.idempotencyKey === 'string' ? body.idempotencyKey.trim() : '';
      if (idempotencyKey && recentIdempotency.has(idempotencyKey)) {
        const cached = recentIdempotency.get(idempotencyKey)!;
        res.json({
          valid: true,
          duplicate: true,
          orderNumber: cached.orderNumber,
          subtotal: cached.subtotal,
          totalAmount: cached.totalAmount,
        });
        return;
      }

      if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 50) {
        res.status(400).json({ valid: false, error: 'Daftar item pesanan tidak valid.' });
        return;
      }

      let subtotal = 0;
      for (const item of body.items) {
        const qty = Number(item.quantity);
        const unitPrice = Number(item.unitPrice);
        if (!Number.isFinite(qty) || qty < 1 || qty > 10000 || !Number.isFinite(unitPrice) || unitPrice < 0) {
          res.status(400).json({ valid: false, error: 'Jumlah atau harga item tidak valid.' });
          return;
        }
        subtotal += Math.round(qty * unitPrice);
      }

      const designCost = Math.max(0, Math.round(Number(body.designCost || 0)));
      const extraCost = Math.max(0, Math.round(Number(body.extraCost || 0)));
      const shippingCost = Math.max(0, Math.round(Number(body.shippingCost || 0)));
      const discount = Math.max(0, Math.round(Number(body.discount || 0)));
      const totalAmount = Math.max(0, subtotal + designCost + extraCost + shippingCost - discount);

      const orderNumber = generateOrderNumber();
      if (idempotencyKey) {
        recentIdempotency.set(idempotencyKey, {
          orderNumber,
          subtotal,
          totalAmount,
          createdAt: Date.now(),
        });
      }

      res.json({
        valid: true,
        duplicate: false,
        orderNumber,
        subtotal,
        totalAmount,
      });
    } catch (err) {
      console.error('Order validation failed:', err);
      res.status(500).json({ valid: false, error: 'Gagal memvalidasi pesanan di server.' });
    }
  });

  app.post('/api/ai/design-brief', async (req, res) => {
    const body = req.body as { description?: unknown; quantity?: unknown; fabricColor?: unknown };
    const description = typeof body.description === 'string' ? body.description.trim().slice(0, 500) : '';
    const quantity = Math.max(1, Math.min(10000, Number(body.quantity || 1)));
    const fabricColor = typeof body.fabricColor === 'string' ? body.fabricColor.trim().slice(0, 60) : 'Hitam';

    const ruleBasedFallback = () => {
      const method =
        quantity < 12
          ? 'Sablon DTF Premium (Cocok untuk satuan/lusinan & desain full-color detail tinggi)'
          : quantity >= 24
            ? 'Sablon Manual Plastisol / Discharge (Ekonomis untuk produksi massal & daya tahan tinggi)'
            : 'Kombinasi Sablon Manual Rubber + DTF Premium';
      return {
        available: false,
        recommendation: {
          method,
          fabricSuggestion: 'Cotton Combed 24s (Standar distro tebal & adem)',
          estimatedLeadDays: quantity <= 12 ? 3 : quantity <= 50 ? 6 : 10,
          tips: `Warna kain ${fabricColor}: pastikan resolusi file minimal 300 DPI (PNG transparan/PDF vektor) agar hasil cetak tajam.`,
        },
      };
    };

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY' || !description) {
      res.json(ruleBasedFallback());
      return;
    }

    try {
      const ai = new GoogleGenAI({ apiKey });
      const prompt = `Kamu adalah konsultan teknis sablon kaos profesional untuk toko "SABLON KAOS CONSPIRACY" di Gorontalo.
Berikan rekomendasi singkat (maksimal 4 kalimat) dalam bahasa Indonesia untuk pesanan berikut:
- Deskripsi desain/kebutuhan: ${description}
- Jumlah pesanan: ${quantity} pcs
- Warna kaos: ${fabricColor}
Sebutkan: (1) Teknik sablon terbaik (Manual Plastisol, Rubber, Discharge, Polyflex, atau DTF Premium), (2) Rekomendasi bahan (mis. Combed 24s/30s/Fleece), dan (3) Tips kesiapan file desain.`;

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
      });

      const text = response.text?.trim();
      if (!text) {
        res.json(ruleBasedFallback());
        return;
      }

      res.json({
        available: true,
        summary: text,
      });
    } catch (err) {
      console.warn('Gemini AI unavailable or quota exceeded, using fallback:', err instanceof Error ? err.message : err);
      res.json(ruleBasedFallback());
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SABLON KAOS CONSPIRACY server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
