import { NextResponse } from 'next/server';
import { getCloudflareContext } from '@opennextjs/cloudflare';

/**
 * Contact-form lead pipeline.
 *
 * 1. Validates the payload (name, phone, email, message required; company /
 *    location optional).
 * 2. Sends it to the Tyashin Contact Form & Lead Capture plugin with the
 *    server-side API key and waits for the answer: the visitor is told "sent"
 *    only when the lead is stored.
 * 3. Logs the lead's id or the error status, never what the visitor typed.
 */

type LeadPayload = {
  name?: unknown;
  company?: unknown;
  email?: unknown;
  phone?: unknown;
  location?: unknown;
  message?: unknown;
  /** 'estimator' when sent from the /scaffolding-on-rent material estimator. */
  source?: unknown;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function str(v: unknown, max: number): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

const SEND_FAILED = 'We could not send your message. Please try again.';

function platform(): { apiKey?: string; apiUrl: string } {
  let env: Record<string, unknown> = {};
  try {
    env = getCloudflareContext().env as Record<string, unknown>;
  } catch {
    // No Cloudflare context (plain next dev): process.env only.
  }
  const pick = (k: string) => (env[k] ?? process.env[k]) as string | undefined;
  return {
    apiKey: pick('TYASHIN_API_KEY') || undefined,
    apiUrl: pick('TYASHIN_API_URL') || 'https://website-api.tyashin.com',
  };
}

export async function POST(request: Request) {
  let body: LeadPayload;
  try {
    body = (await request.json()) as LeadPayload;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON body' }, { status: 400 });
  }

  const name = str(body.name, 100);
  const company = str(body.company, 200);
  const email = str(body.email, 200);
  const phone = str(body.phone, 30);
  const location = str(body.location, 200);
  const message = str(body.message, 5000);
  const fromEstimator = body.source === 'estimator';

  if (!name) {
    return NextResponse.json({ ok: false, error: 'Name is required' }, { status: 400 });
  }
  if (!email || !EMAIL_RE.test(email)) {
    return NextResponse.json({ ok: false, error: 'A valid email is required' }, { status: 400 });
  }
  if (!phone) {
    return NextResponse.json({ ok: false, error: 'Phone is required' }, { status: 400 });
  }
  if (!message) {
    return NextResponse.json({ ok: false, error: 'Requirement is required' }, { status: 400 });
  }

  const { apiKey, apiUrl } = platform();
  if (!apiKey) {
    console.error('LEAD: no TYASHIN_API_KEY binding, nothing was sent');
    return NextResponse.json({ ok: false, error: SEND_FAILED }, { status: 503 });
  }

  try {
    const res = await fetch(`${apiUrl}/api/v1/contact/public/submit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': apiKey,
        // Signed by dispatch; lets the platform see the visitor, not this Worker.
        'X-Tyashin-Visitor': request.headers.get('x-tyashin-visitor') ?? '',
      },
      body: JSON.stringify({
        name,
        email,
        phone,
        subject: `${fromEstimator ? 'Estimator list (indicative)' : 'Scaffolding enquiry'}${company ? ` — ${company}` : ''}${location ? ` (${location})` : ''}`.slice(0, 200),
        message,
        source: fromEstimator
          ? 'bharat-scaffolding-website-estimator'
          : 'bharat-scaffolding-website-contact',
        pageUrl: request.headers.get('referer')?.slice(0, 500) || undefined,
        metadata: { company, location },
      }),
    });
    const data = (await res.json().catch(() => null)) as { data?: { id?: number } } | null;
    if (!res.ok) {
      console.error(`LEAD: the platform answered ${res.status}`);
      return NextResponse.json({ ok: false, error: SEND_FAILED }, { status: 502 });
    }
    console.log(`LEAD: stored, id ${data?.data?.id ?? 'unknown'}`);
  } catch (err) {
    console.error(`LEAD: the platform could not be reached (${String(err)})`);
    return NextResponse.json({ ok: false, error: SEND_FAILED }, { status: 502 });
  }

  return NextResponse.json({ ok: true });
}
