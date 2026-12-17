import type { NextRequest } from 'next/server';
import { storeUrlFor } from '@/lib/storeLink';

/**
 * papershipstudio.com/get — the one link for posts, bios, flyers and the
 * QR code. Sends each phone to its own store (lib/storeLink.ts).
 *
 * 302, not 301: a browser must not remember the answer, because the same
 * person may open the link on a phone today and a computer tomorrow.
 */
export function GET(request: NextRequest) {
  const target = storeUrlFor(request.headers.get('user-agent'), request.nextUrl.origin);
  return new Response(null, {
    status: 302,
    headers: { Location: target, 'Cache-Control': 'no-store' },
  });
}
