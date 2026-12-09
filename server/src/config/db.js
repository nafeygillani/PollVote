import mongoose from 'mongoose';
import env from './env.js';

mongoose.set('strictQuery', true);

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let stopping = false;

async function connectOnce() {
  await mongoose.connect(env.mongoUri, { serverSelectionTimeoutMS: 10000 });
  console.log(`[db] connected to ${mongoose.connection.host}/${mongoose.connection.name}`);
}

/**
 * Connects to MongoDB. If the first attempt fails (Atlas busy, IP not allowed yet,
 * network blip during a deploy) it keeps retrying in the background with a growing
 * delay instead of leaving the API without a database until the next restart.
 * Resolves after the first attempt either way so the server can start listening.
 */
export async function connectDB() {
  if (!env.mongoUri) {
    console.warn('[db] MONGODB_URI is not set – API will start without a database connection.');
    return false;
  }
  try {
    await connectOnce();
    return true;
  } catch (err) {
    console.error('[db] connection failed:', err.message);
    retryInBackground();
    return false;
  }
}

async function retryInBackground() {
  for (let attempt = 1; !stopping; attempt += 1) {
    const delay = Math.min(60_000, 5_000 * attempt);
    console.log(`[db] retrying in ${delay / 1000}s (attempt ${attempt})`);
    await wait(delay);
    if (stopping) return;
    try {
      await connectOnce();
      return;
    } catch (err) {
      console.error('[db] connection failed:', err.message);
    }
  }
}

export function isDBConnected() {
  return mongoose.connection.readyState === 1;
}

export async function disconnectDB() {
  stopping = true;
  await mongoose.connection.close();
}
