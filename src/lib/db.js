import mongoose from 'mongoose';

const cached = globalThis.__mongooseCache || { conn: null, promise: null };
globalThis.__mongooseCache = cached;

function sanitizeMongoUri(raw) {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/^["']|["']$/g, '');
}

export function getConfiguredMongoUri() {
  const candidates = [
    process.env.MONGODB_URI,
    process.env.MONGO_URI,
    process.env.MONGODB_URL,
    process.env.MONGO_URL,
    process.env.DATABASE_URL,
  ];
  for (const item of candidates) {
    const cleaned = sanitizeMongoUri(item);
    if (cleaned) return cleaned;
  }
  return '';
}

export function isDatabaseError(err) {
  const msg = String(err?.message || '').toLowerCase();
  const name = String(err?.name || '');
  return (
    name === 'MongooseServerSelectionError' ||
    name === 'MongoNetworkError' ||
    name === 'MongoServerSelectionError' ||
    name === 'MongoParseError' ||
    msg.includes('econnrefused') ||
    msg.includes('enotfound') ||
    msg.includes('mongodb_uri') ||
    msg.includes('authentication failed') ||
    msg.includes('bad auth') ||
    msg.includes('invalid scheme') ||
    msg.includes('timed out')
  );
}

export function describeDatabaseError(err) {
  const msg = String(err?.message || '').toLowerCase();
  const name = String(err?.name || '');

  if (msg.includes('mongodb_uri environment variable is not configured')) {
    return 'MONGODB_URI is missing on this server. Add MONGODB_URI in your hosting Environment Variables and redeploy.';
  }
  if (name === 'MongoParseError' || msg.includes('invalid scheme')) {
    return 'MONGODB_URI format is invalid. Paste the mongodb+srv:// URI without quotes or extra spaces.';
  }
  if (msg.includes('authentication failed') || msg.includes('bad auth')) {
    return 'MongoDB authentication failed. Verify your Atlas username/password and URL-encode special characters.';
  }
  if (msg.includes('econnrefused') && msg.includes('127.0.0.1')) {
    return 'Cannot connect to local MongoDB (127.0.0.1). Set MONGODB_URI to a cloud MongoDB Atlas URI for online hosting.';
  }
  return 'Cannot reach MongoDB server. In MongoDB Atlas → Network Access, add 0.0.0.0/0 and verify your cluster URI.';
}

export async function connectDB() {
  if (cached.conn && mongoose.connection.readyState === 1) {
    return cached.conn;
  }

  const envUri = getConfiguredMongoUri();
  const uri = envUri || (process.env.NODE_ENV !== 'production' ? 'mongodb://127.0.0.1:27017/chatwave' : '');
  if (!uri) {
    throw new Error('MONGODB_URI environment variable is not configured.');
  }

  if (!cached.promise || mongoose.connection.readyState === 0) {
    cached.promise = mongoose
      .connect(uri, {
        bufferCommands: false,
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 8000,
        connectTimeoutMS: 8000,
      })
      .then((m) => m);
  }

  try {
    cached.conn = await cached.promise;
  } catch (err) {
    cached.promise = null;
    cached.conn = null;
    throw err;
  }

  return cached.conn;
}
