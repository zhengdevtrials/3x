import { NextResponse } from 'next/server';
import { ObjectId } from 'mongodb';
import { getCollection, COLLECTIONS } from '@/lib/mongodb';

/**
 * POST /api/run/[id]/cancel - Cancel a running council run
 */
export async function POST(request, { params }) {
  try {
    const { id: runId } = await params;

    const runs = await getCollection(COLLECTIONS.RUNS);
    const run = await runs.findOne({ _id: new ObjectId(runId) });

    if (!run) {
      return NextResponse.json({ error: 'Run not found' }, { status: 404 });
    }

    // Only cancel pending or running runs
    if (run.status !== 'pending' && run.status !== 'running') {
      return NextResponse.json({ 
        error: `Cannot cancel run with status: ${run.status}` 
      }, { status: 400 });
    }

    // Mark as cancelled
    await runs.updateOne(
      { _id: new ObjectId(runId) },
      { 
        $set: { 
          status: 'cancelled', 
          error: 'Cancelled by user',
          cancelledAt: new Date() 
        } 
      }
    );

    return NextResponse.json({ 
      success: true, 
      runId, 
      status: 'cancelled' 
    });
  } catch (error) {
    console.error('Failed to cancel run:', error);
    return NextResponse.json({ error: 'Failed to cancel run' }, { status: 500 });
  }
}

