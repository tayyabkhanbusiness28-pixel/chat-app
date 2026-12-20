import mongoose from 'mongoose';

const cached = globalThis.__mongooseCache || { conn: null, promise: null };
globalThis.__mongooseCache = cached;

export function isDatabaseError(err) {
  const msg = String(err?.message || '').toLowerCase();
  const name = String(err?.name || '');
  return (
    name === 'MongooseServerSelectionError' ||
    name === 'MongoNetworkError' ||
    name === 'MongoServerSelectionError' ||
    msg.includes('econnrefused') ||
    msg.includes('enotfound') ||
    msg.includes('mongodb_uri') ||
    msg.includes('authentication failed') ||
    msg.includes('timed out')
  );
}

export async function connectDB() {
  if (cached.conn && mongoose.connection.readyState === 1) {
    return cached.conn;
  }

  const uri = process.env.MONGODB_URI || (process.env.NODE_ENV !== 'production' ? 'mongodb://127.0.0.1:27017/chatwave' : '');
  if (!uri) {
    throw new Error('MONGODB_URI environment variable is not configured.');
  }

  if (!cached.promise || mongoose.connection.readyState === 0) {
    cached.promise = mongoose
      .connect(uri, {
        bufferCommands: false,
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 6000,
        connectTimeoutMS: 6000,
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
