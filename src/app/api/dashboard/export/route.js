import { NextResponse } from 'next/server';
import { connection } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import { getDashboardAnalytics } from '@/services/dashboardService';

function csvCell(value) {
  const s = String(value ?? '').replace(/"/g, '""');
  return `"${s}"`;
}

export async function GET(request) {
  await connection();
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (me.role !== 'admin') {
    return NextResponse.json({ error: 'Admin access required to export analytics CSV.' }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const range = searchParams.get('range') || '30d';
  const search = searchParams.get('q') || '';

  const data = await getDashboardAnalytics({
    user: me,
    range,
    search,
    page: 1,
    limit: 25,
  });

  const rows = [
    ['Section', 'Metric / Timestamp', 'Value / Sender', 'Details'],
    ['Summary', 'Range', data.range, `Scope: ${data.scope}`],
    ['Summary', 'Total Users', data.stats.totalUsers, `Online: ${data.stats.onlineUsers}`],
    ['Summary', 'Conversations', data.stats.totalConversations, `Groups: ${data.stats.totalGroups}`],
    ['Summary', 'Total Messages', data.stats.totalMessages, `Shared Files: ${data.stats.sharedFiles}`],
    ['Summary', 'Audio Calls', data.stats.audioCalls, `Video Calls: ${data.stats.videoCalls}`],
    ['Storage', 'Total Bytes', data.storageAnalytics.totalBytes, `Files: ${data.storageAnalytics.totalFiles}`],
    ['System', 'MongoDB', data.systemStatus.mongodb.connected ? 'Connected' : 'Disconnected', `Ping: ${data.systemStatus.mongodb.pingMs ?? 'n/a'} ms`],
    ['System', 'Socket.IO', data.systemStatus.socketIo.active ? 'Active' : 'REST Fallback', `Connections: ${data.systemStatus.socketIo.connections}`],
    ...data.recentActivity.map((act) => [
      'Activity',
      new Date(act.createdAt).toISOString(),
      act.sender?.name || 'User',
      `${act.conversationName} (${act.type}): ${act.content}`,
    ]),
  ];

  const csv = rows.map((r) => r.map(csvCell).join(',')).join('\r\n');

  return new NextResponse(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="chatwave-analytics-${data.range}.csv"`,
    },
  });
}
