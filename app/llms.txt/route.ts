import { NextResponse } from 'next/server';
import { config } from '@/lib/config';
import { getCachedLlmsTxt } from '@/lib/ai-discovery';

/**
 * llms.txt for AI crawlers: the store's published file, unchanged, so the live
 * check in admin matches it. 404 until the store publishes one.
 *
 * Cache: 1 hour (data cache + response header)
 */
export async function GET(): Promise<NextResponse> {
  if (!config.coreApiUrl || !config.storeId) {
    return new NextResponse('Configuration error', { status: 500 });
  }

  try {
    const content = await getCachedLlmsTxt();
    if (content === null) {
      return new NextResponse('Not found', { status: 404 });
    }

    return new NextResponse(content, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=3600',
      },
    });
  } catch (error) {
    console.error('[llms.txt] failed to load from Core API:', error);
    return new NextResponse('Service unavailable', { status: 503 });
  }
}
