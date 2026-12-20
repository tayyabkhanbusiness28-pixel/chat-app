import { NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import { markConversationRead } from '@/services/chatService';

export async function POST(request) {
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await request.json();
  const conversationId = String(body.conversationId || '');
  const result = await markConversationRead(conversationId, me._id);
  if (!result) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  return NextResponse.json({ ok: true });
}
