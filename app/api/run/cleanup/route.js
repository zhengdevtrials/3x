import { NextResponse } from 'next/server';
import { getCollection, COLLECTIONS } from '@/lib/mongodb';

/**
 * POST /api/run/cleanup - Mark all stale runs as failed
 * 
 * A run is considered stale if it's been pending/running for more than 5 minutes
 */
export async function POST() {
  try {
    const runs = await getCollection(COLLECTIONS.RUNS);
    
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
    
    // Find and update all stale runs
    const result = await runs.updateMany(
      {
        status: { $in: ['pending', 'running'] },
        createdAt: { $lt: fiveMinutesAgo },
      },
      {
        $set: {
          status: 'failed',
          error: 'Run timed out or was interrupted',
          failedAt: new Date(),
        },
      }
    );

    return NextResponse.json({
      success: true,
      cleanedUp: result.modifiedCount,
      message: `Marked ${result.modifiedCount} stale runs as failed`,
    });
  } catch (error) {
    console.error('Failed to cleanup stale runs:', error);
    return NextResponse.json({ error: 'Failed to cleanup runs' }, { status: 500 });
  }
}

/**
 * GET /api/run/cleanup - Get count of stale runs
 */
export async function GET() {
  try {
    const runs = await getCollection(COLLECTIONS.RUNS);
    
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
    
    const staleCount = await runs.countDocuments({
      status: { $in: ['pending', 'running'] },
      createdAt: { $lt: fiveMinutesAgo },
    });

    const activeCount = await runs.countDocuments({
      status: { $in: ['pending', 'running'] },
      createdAt: { $gte: fiveMinutesAgo },
    });

    return NextResponse.json({
      staleRuns: staleCount,
      activeRuns: activeCount,
    });
  } catch (error) {
    console.error('Failed to count stale runs:', error);
    return NextResponse.json({ error: 'Failed to count runs' }, { status: 500 });
  }
}

