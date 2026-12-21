import { NextResponse, connection } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import { connectDB } from '@/lib/db';
import { sanitizeText } from '@/lib/sanitize';
import TurnConfig from '@/models/TurnConfig';
import {
  cleanEnv,
  fetchDynamicTurnFromProvider,
  resolveIceServersConfig,
} from '@/lib/connectors/turnServers';

export async function GET(request) {
  await connection();
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { hasTurn, source } = await resolveIceServersConfig();
  await connectDB();
  const dbCfg = await TurnConfig.findOne({ key: 'global' }).lean();

  return NextResponse.json({
    ok: true,
    hasTurn,
    source,
    canEdit: me.role === 'admin',
    config:
      me.role === 'admin' && dbCfg
        ? {
            provider: dbCfg.provider || 'custom',
            turnUrl: dbCfg.turnUrl || '',
            turnUsername: dbCfg.turnUsername || '',
            hasTurnCredential: Boolean(dbCfg.turnCredential),
            meteredDomain: dbCfg.meteredDomain || '',
            hasMeteredKey: Boolean(dbCfg.meteredApiKey),
            cloudflareTokenId: dbCfg.cloudflareTokenId || '',
            hasCloudflareToken: Boolean(dbCfg.cloudflareApiToken),
            twilioSid: dbCfg.twilioSid || '',
            hasTwilioToken: Boolean(dbCfg.twilioAuthToken),
          }
        : null,
  });
}

export async function PUT(request) {
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (me.role !== 'admin') {
    return NextResponse.json({ error: 'Admin access required to update TURN settings.' }, { status: 403 });
  }

  try {
    const body = await request.json();
    const provider = ['custom', 'metered', 'cloudflare', 'twilio'].includes(body.provider)
      ? body.provider
      : 'custom';

    const update = {
      provider,
      updatedBy: me._id,
    };

    if (provider === 'custom') {
      const turnUrl = sanitizeText(body.turnUrl || '', 400);
      if (!turnUrl || !/^turns?:/i.test(turnUrl)) {
        return NextResponse.json(
          { error: 'Valid TURN URL starting with turn: or turns: is required.' },
          { status: 400 }
        );
      }
      update.turnUrl = turnUrl;
      update.turnUsername = sanitizeText(body.turnUsername || '', 160);
      if (cleanEnv(body.turnCredential)) update.turnCredential = cleanEnv(body.turnCredential);
    } else if (provider === 'metered') {
      const domain = sanitizeText(body.meteredDomain || '', 160);
      const key = cleanEnv(body.meteredApiKey);
      if (!domain || !key) {
        return NextResponse.json(
          { error: 'Metered Domain and API Key are required.' },
          { status: 400 }
        );
      }
      const verified = await fetchDynamicTurnFromProvider({
        meteredDomain: domain,
        meteredApiKey: key,
      });
      if (verified.length === 0) {
        return NextResponse.json(
          { error: 'Could not verify Metered credentials. Check Domain & API Key.' },
          { status: 400 }
        );
      }
      update.meteredDomain = domain;
      update.meteredApiKey = key;
    } else if (provider === 'cloudflare') {
      const id = sanitizeText(body.cloudflareTokenId || '', 160);
      const token = cleanEnv(body.cloudflareApiToken);
      if (!id || !token) {
        return NextResponse.json(
          { error: 'Cloudflare TURN Token ID and API Token are required.' },
          { status: 400 }
        );
      }
      const verified = await fetchDynamicTurnFromProvider({
        cloudflareTokenId: id,
        cloudflareApiToken: token,
      });
      if (verified.length === 0) {
        return NextResponse.json(
          { error: 'Could not verify Cloudflare TURN credentials.' },
          { status: 400 }
        );
      }
      update.cloudflareTokenId = id;
      update.cloudflareApiToken = token;
    } else if (provider === 'twilio') {
      const sid = sanitizeText(body.twilioSid || '', 160);
      const auth = cleanEnv(body.twilioAuthToken);
      if (!sid || !auth) {
        return NextResponse.json(
          { error: 'Twilio Account SID and Auth Token are required.' },
          { status: 400 }
        );
      }
      const verified = await fetchDynamicTurnFromProvider({
        twilioSid: sid,
        twilioAuthToken: auth,
      });
      if (verified.length === 0) {
        return NextResponse.json(
          { error: 'Could not verify Twilio TURN credentials.' },
          { status: 400 }
        );
      }
      update.twilioSid = sid;
      update.twilioAuthToken = auth;
    }

    await connectDB();
    await TurnConfig.findOneAndUpdate(
      { key: 'global' },
      { $set: update },
      { upsert: true, new: true }
    );

    const { hasTurn, source } = await resolveIceServersConfig();
    return NextResponse.json({ ok: true, hasTurn, source });
  } catch (err) {
    return NextResponse.json({ error: err?.message || 'Failed to save TURN config.' }, { status: 500 });
  }
}

export async function DELETE(request) {
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (me.role !== 'admin') {
    return NextResponse.json({ error: 'Admin access required.' }, { status: 403 });
  }

  await connectDB();
  await TurnConfig.deleteOne({ key: 'global' });
  return NextResponse.json({ ok: true });
}
