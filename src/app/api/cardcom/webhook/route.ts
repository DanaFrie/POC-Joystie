import { NextRequest, NextResponse } from 'next/server';

/**
 * Public Cardcom webhook on the official host
 * (`https://joystie.com/api/cardcom/webhook` or intgr).
 * Forwards the raw POST to the Cloud Function. Verification stays there.
 */
function cardcomFunctionUrl(): string | null {
  const project = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() ?? '';
  if (!/^[a-z0-9-]+$/.test(project)) return null;
  return `https://us-central1-${project}.cloudfunctions.net/cardcomWebhook`;
}

async function forward(request: NextRequest): Promise<NextResponse> {
  if (request.method !== 'POST') {
    return new NextResponse('Method not allowed', { status: 405 });
  }

  const upstream = cardcomFunctionUrl();
  if (!upstream) {
    return new NextResponse('Webhook upstream is not configured', { status: 500 });
  }

  const body = await request.arrayBuffer();
  const contentType = request.headers.get('content-type') || 'application/json';
  const res = await fetch(upstream, {
    method: 'POST',
    headers: { 'content-type': contentType },
    body,
  });
  const text = await res.text();
  return new NextResponse(text, {
    status: res.status,
    headers: { 'content-type': res.headers.get('content-type') || 'text/plain' },
  });
}

export async function POST(request: NextRequest) {
  return forward(request);
}

export async function GET() {
  return new NextResponse('Method not allowed', { status: 405 });
}
