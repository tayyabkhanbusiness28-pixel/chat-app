import { NextResponse } from 'next/server';
import { connection } from 'next/server';
import { connectDB, describeDatabaseError, getConfiguredMongoUri } from '@/lib/db';
import { resolveIceServersConfig } from '@/lib/connectors/turnServers';

export async function GET() {
  await connection();
  let dbConnected = false;
  let dbError = null;

  try {
    await connectDB();
    dbConnected = true;
  } catch (err) {
    dbError = describeDatabaseError(err);
  }

  const socketAvailable = Boolean(globalThis.__chatwaveIO);
  const { hasTurn: turnConfigured } = dbConnected
    ? await resolveIceServersConfig().catch(() => ({ hasTurn: false }))
    : { hasTurn: Boolean(process.env.TURN_URL) };

  return NextResponse.json(
    {
      ok: dbConnected,
      dbConnected,
      socketAvailable,
      realtimeMode: socketAvailable ? 'socketio' : 'rest-polling',
      turnConfigured,
      envConfigured: {
        mongodbUri: Boolean(getConfiguredMongoUri()),
        jwtSecret: Boolean(process.env.JWT_SECRET),
        cloudinary: Boolean(
          process.env.CLOUDINARY_CLOUD_NAME &&
            process.env.CLOUDINARY_API_KEY &&
            process.env.CLOUDINARY_API_SECRET
        ),
        turn: turnConfigured,
      },
      ...(dbError ? { dbError } : {}),
      timestamp: new Date().toISOString(),
    },
    { status: dbConnected ? 200 : 503 }
  );
}
