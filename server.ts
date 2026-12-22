import 'dotenv/config';
import express, { Request, Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { calculateAuthoritativeQuote, QuoteItemInput } from './src/shared/pricing.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'rajusharma.cse201148@gmail.com').trim().toLowerCase();
let FIREBASE_WEB_API_KEY = '';
try {
  const fbConfig = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8')) as {
    apiKey?: string;
  };
  FIREBASE_WEB_API_KEY = fbConfig.apiKey || '';
} catch {
  FIREBASE_WEB_API_KEY = '';
}

async function verifyAdminBearerToken(authHeader: string | undefined): Promise<{ email: string } | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ') || !FIREBASE_WEB_API_KEY) return null;
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken || idToken.length > 4096) return null;
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_WEB_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      users?: { email?: string; emailVerified?: boolean }[];
    };
    const user = data.users?.[0];
    if (!user || !user.email || user.emailVerified !== true) return null;
    if (user.email.toLowerCase() !== ADMIN_EMAIL) return null;
    return { email: user.email };
  } catch {
    return null;
  }
}

const PORT = Number(process.env.PORT || 3000);
const RAZORPAY_KEY_ID = (process.env.RAZORPAY_KEY_ID || '').trim();
const RAZORPAY_KEY_SECRET = (process.env.RAZORPAY_KEY_SECRET || '').trim();
const RAZORPAY_WEBHOOK_SECRET = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
const QUOTE_SIGNING_SECRET =
  (process.env.PAYMENT_SIGNING_SECRET || '').trim() || crypto.randomBytes(32).toString('hex');

const IS_RAZORPAY_LIVE = Boolean(RAZORPAY_KEY_ID && RAZORPAY_KEY_SECRET);

function signHmac(payload: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

function safeEqualHex(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

interface QuoteTokenPayload {
  orderRef: string;
  gateway: 'razorpay' | 'sandbox_hmac';
  gatewayOrderId: string;
  orderType: 'instant' | 'party';
  zoneId: string;
  total: number;
  payableAmount: number;
  amountPaise: number;
  exp: number;
}

function createQuoteToken(data: QuoteTokenPayload): string {
  const encoded = Buffer.from(JSON.stringify(data), 'utf8').toString('base64url');
  const sig = signHmac(encoded, QUOTE_SIGNING_SECRET);
  return `${encoded}.${sig}`;
}

function verifyQuoteToken(token: string): QuoteTokenPayload | null {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return null;
  const expected = signHmac(encoded, QUOTE_SIGNING_SECRET);
  if (!safeEqualHex(sig, expected)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as QuoteTokenPayload;
    if (typeof parsed.exp !== 'number' || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function createRazorpayOrder(amountPaise: number, receipt: string): Promise<{ id: string }> {
  const authHeader = Buffer.from(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`).toString('base64');
  const response = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${authHeader}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency: 'INR',
      receipt,
      payment_capture: 1,
    }),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`Payment gateway order creation failed (${response.status})${text ? `: ${text.slice(0, 120)}` : ''}`);
  }
  return (await response.json()) as { id: string };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Raw body webhook route for Razorpay signature verification
  app.post(
    '/api/payments/webhook',
    express.raw({ type: 'application/json', limit: '256kb' }),
    (req: Request, res: Response) => {
      const signature = String(req.headers['x-razorpay-signature'] || '');
      if (!RAZORPAY_WEBHOOK_SECRET) {
        res.status(503).json({ ok: false, error: 'Webhook secret is not configured.' });
        return;
      }
      const rawBody = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';
      const expected = signHmac(rawBody, RAZORPAY_WEBHOOK_SECRET);
      if (!safeEqualHex(signature, expected)) {
        res.status(401).json({ ok: false, error: 'Invalid webhook signature.' });
        return;
      }
      try {
        const event = JSON.parse(rawBody) as { event?: string };
        res.status(200).json({ ok: true, received: event.event || 'unknown' });
      } catch {
        res.status(400).json({ ok: false, error: 'Invalid webhook payload.' });
      }
    }
  );

  app.use(express.json({ limit: '64kb' }));

  // Public gateway configuration (never leaks secrets)
  app.get('/api/payments/config', (_req: Request, res: Response) => {
    res.json({
      mode: IS_RAZORPAY_LIVE ? 'razorpay' : 'sandbox_hmac',
      keyId: IS_RAZORPAY_LIVE ? RAZORPAY_KEY_ID : null,
      currency: 'INR',
      webhookEnabled: Boolean(RAZORPAY_WEBHOOK_SECRET),
    });
  });

  // Authoritative server-side order quote & payment order initialization
  app.post('/api/payments/create-order', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        orderType?: unknown;
        zoneId?: unknown;
        items?: unknown;
      };

      const orderType = body.orderType === 'party' ? 'party' : body.orderType === 'instant' ? 'instant' : null;
      if (!orderType || typeof body.zoneId !== 'string') {
        res.status(400).json({ error: 'Invalid orderType or zoneId.' });
        return;
      }

      const quote = calculateAuthoritativeQuote(orderType, body.zoneId, body.items as QuoteItemInput[]);
      const prefix = orderType === 'party' ? 'PTY' : 'AMD';
      const orderRef = `${prefix}-${crypto.randomInt(1000, 9999)}`;

      let gateway: 'razorpay' | 'sandbox_hmac' = 'sandbox_hmac';
      let gatewayOrderId = `ord_hmac_${crypto.randomBytes(8).toString('hex')}`;

      if (IS_RAZORPAY_LIVE) {
        const rzpOrder = await createRazorpayOrder(quote.amountPaise, orderRef);
        gateway = 'razorpay';
        gatewayOrderId = rzpOrder.id;
      }

      const quoteToken = createQuoteToken({
        orderRef,
        gateway,
        gatewayOrderId,
        orderType,
        zoneId: quote.zone.id,
        total: quote.total,
        payableAmount: quote.payableAmount,
        amountPaise: quote.amountPaise,
        exp: Date.now() + 15 * 60 * 1000,
      });

      const sandboxSignature =
        gateway === 'sandbox_hmac'
          ? signHmac(`${gatewayOrderId}|${quote.amountPaise}|${orderRef}`, QUOTE_SIGNING_SECRET)
          : null;

      res.json({
        orderRef,
        gateway,
        gatewayOrderId,
        keyId: gateway === 'razorpay' ? RAZORPAY_KEY_ID : null,
        currency: 'INR',
        quote,
        quoteToken,
        sandboxSignature,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to create payment order.';
      res.status(400).json({ error: message });
    }
  });

  // Server-side HMAC-SHA256 verification
  app.post('/api/payments/verify', (req: Request, res: Response) => {
    const body = req.body as {
      quoteToken?: unknown;
      method?: unknown;
      razorpayPaymentId?: unknown;
      razorpayOrderId?: unknown;
      razorpaySignature?: unknown;
      sandboxSignature?: unknown;
    };

    if (typeof body.quoteToken !== 'string') {
      res.status(400).json({ verified: false, error: 'Missing quote token.' });
      return;
    }

    const tokenData = verifyQuoteToken(body.quoteToken);
    if (!tokenData) {
      res.status(401).json({ verified: false, error: 'Payment session expired or invalid.' });
      return;
    }

    const allowedMethods = new Set(['upi', 'card', 'netbanking']);
    const method = typeof body.method === 'string' && allowedMethods.has(body.method) ? body.method : 'upi';

    if (tokenData.gateway === 'razorpay') {
      const paymentId = typeof body.razorpayPaymentId === 'string' ? body.razorpayPaymentId.trim() : '';
      const orderId = typeof body.razorpayOrderId === 'string' ? body.razorpayOrderId.trim() : '';
      const signature = typeof body.razorpaySignature === 'string' ? body.razorpaySignature.trim() : '';

      if (!paymentId || orderId !== tokenData.gatewayOrderId || !signature) {
        res.status(400).json({ verified: false, error: 'Incomplete gateway signature payload.' });
        return;
      }

      const expected = signHmac(`${orderId}|${paymentId}`, RAZORPAY_KEY_SECRET);
      if (!safeEqualHex(signature, expected)) {
        res.status(401).json({ verified: false, error: 'Payment signature verification failed.' });
        return;
      }

      res.json({
        verified: true,
        gateway: 'razorpay',
        orderRef: tokenData.orderRef,
        gatewayOrderId: tokenData.gatewayOrderId,
        gatewayPaymentId: paymentId,
        method,
        amount: tokenData.payableAmount,
        total: tokenData.total,
        currency: 'INR',
        status: tokenData.orderType === 'party' ? 'partially_paid' : 'captured',
        signatureVerified: true,
        receiptRef: `RCPT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        verifiedAt: new Date().toISOString(),
      });
      return;
    }

    // Verified sandbox HMAC-SHA256 flow
    const providedSig = typeof body.sandboxSignature === 'string' ? body.sandboxSignature.trim() : '';
    const expectedSig = signHmac(
      `${tokenData.gatewayOrderId}|${tokenData.amountPaise}|${tokenData.orderRef}`,
      QUOTE_SIGNING_SECRET
    );
    if (!safeEqualHex(providedSig, expectedSig)) {
      res.status(401).json({ verified: false, error: 'Sandbox payment signature mismatch.' });
      return;
    }

    const gatewayPaymentId = `pay_hmac_${crypto.randomBytes(8).toString('hex')}`;
    res.json({
      verified: true,
      gateway: 'sandbox_hmac',
      orderRef: tokenData.orderRef,
      gatewayOrderId: tokenData.gatewayOrderId,
      gatewayPaymentId,
      method,
      amount: tokenData.payableAmount,
      total: tokenData.total,
      currency: 'INR',
      status: tokenData.orderType === 'party' ? 'partially_paid' : 'captured',
      signatureVerified: true,
      receiptRef: `RCPT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      verifiedAt: new Date().toISOString(),
    });
  });

  // Refund endpoint (admin-only, verified via Firebase ID token)
  app.post('/api/payments/refund', async (req: Request, res: Response) => {
    const adminUser = await verifyAdminBearerToken(req.headers.authorization);
    if (!adminUser) {
      res.status(403).json({ ok: false, error: 'Verified admin sign-in is required to issue refunds.' });
      return;
    }

    const body = req.body as {
      gateway?: unknown;
      gatewayPaymentId?: unknown;
      amount?: unknown;
    };

    const paymentId = typeof body.gatewayPaymentId === 'string' ? body.gatewayPaymentId.trim() : '';
    const amount = typeof body.amount === 'number' && Number.isFinite(body.amount) ? body.amount : 0;
    if (!paymentId || amount <= 0 || amount > 500000) {
      res.status(400).json({ ok: false, error: 'Valid payment ID and refund amount are required.' });
      return;
    }

    if (body.gateway === 'razorpay' && IS_RAZORPAY_LIVE) {
      try {
        const authHeader = Buffer.from(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`).toString('base64');
        const response = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}/refund`, {
          method: 'POST',
          headers: {
            Authorization: `Basic ${authHeader}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ amount: Math.round(amount * 100) }),
        });
        if (!response.ok) {
          res.status(502).json({ ok: false, error: `Gateway refund failed (${response.status}).` });
          return;
        }
        const refundData = (await response.json()) as { id: string };
        res.json({ ok: true, refundId: refundData.id, mode: 'razorpay' });
        return;
      } catch {
        res.status(502).json({ ok: false, error: 'Unable to reach payment gateway.' });
        return;
      }
    }

    const refundId = `rfnd_hmac_${crypto.randomBytes(6).toString('hex')}`;
    res.json({ ok: true, refundId, mode: 'sandbox_hmac' });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Khaman & Co. server running on http://0.0.0.0:${PORT} (payments: ${IS_RAZORPAY_LIVE ? 'razorpay' : 'sandbox_hmac'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
