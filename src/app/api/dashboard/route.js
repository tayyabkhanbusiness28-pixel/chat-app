import { NextResponse } from 'next/server';
import { connection } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import { getDashboardAnalytics } from '@/services/dashboardService';

export async function GET(request) {
  await connection();
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const { searchParams } = new URL(request.url);
    const range = searchParams.get('range') || '30d';
    const search = searchParams.get('q') || '';
    const page = Number(searchParams.get('page') || 1);
    const limit = Number(searchParams.get('limit') || 8);

    const payload = await getDashboardAnalytics({
      user: me,
      range,
      search,
      page,
      limit,
    });

    return NextResponse.json(payload);
  } catch (err) {
    console.error('[GET /api/dashboard]', err);
    return NextResponse.json({ error: 'Failed to load dashboard analytics' }, { status: 500 });
  }
}
