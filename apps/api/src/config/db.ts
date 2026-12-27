import mongoose from 'mongoose';
import type { DependencyHealth } from '@codelens/shared-types';

export async function connectMongo(uri: string): Promise<void> {
  if (mongoose.connection.readyState === mongoose.ConnectionStates.connected) {
    return;
  }
  await mongoose.connect(uri);
}

export async function disconnectMongo(): Promise<void> {
  if (mongoose.connection.readyState !== mongoose.ConnectionStates.disconnected) {
    await mongoose.disconnect();
  }
}

export async function checkMongoHealth(): Promise<DependencyHealth> {
  const start = Date.now();
  try {
    if (
      mongoose.connection.readyState !== mongoose.ConnectionStates.connected ||
      !mongoose.connection.db
    ) {
      return { status: 'down', message: 'MongoDB not connected' };
    }
    await mongoose.connection.db.admin().ping();
    return { status: 'up', latencyMs: Date.now() - start };
  } catch (error) {
    return {
      status: 'down',
      message: error instanceof Error ? error.message : 'MongoDB ping failed',
    };
  }
}
