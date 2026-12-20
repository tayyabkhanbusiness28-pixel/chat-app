import { NextResponse } from 'next/server';
import { connection } from 'next/server';
import { connectDB, describeDatabaseError, getConfiguredMongoUri } from '@/lib/db';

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

  return NextResponse.json(
    {
      ok: dbConnected,
      dbConnected,
      envConfigured: {
        mongodbUri: Boolean(getConfiguredMongoUri()),
        jwtSecret: Boolean(process.env.JWT_SECRET),
        cloudinary: Boolean(
          process.env.CLOUDINARY_CLOUD_NAME &&
            process.env.CLOUDINARY_API_KEY &&
            process.env.CLOUDINARY_API_SECRET
        ),
      },
      ...(dbError ? { dbError } : {}),
      timestamp: new Date().toISOString(),
    },
    { status: dbConnected ? 200 : 503 }
  );
}
