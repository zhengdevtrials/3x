import { NextResponse } from 'next/server';
import { getAvailableModels, DEFAULT_COUNCIL_MODELS } from '@/lib/models';
import { getSearchProviderInfo } from '@/lib/search';

/**
 * GET /api/models - List available models and configuration
 */
export async function GET() {
  return NextResponse.json({
    models: getAvailableModels(),
    defaultModels: DEFAULT_COUNCIL_MODELS,
    search: getSearchProviderInfo(),
  });
}
