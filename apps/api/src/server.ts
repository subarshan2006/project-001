import 'dotenv/config';
import http from 'node:http';
import { Server as SocketIOServer } from 'socket.io';
import { createApp } from './app.js';
import { connectMongo } from './config/db.js';
import { connectRedis } from './config/redis.js';
import { env } from './config/env.js';
import { startExecutionEventBridge } from './services/executionQueue.js';

async function bootstrap() {
  await connectMongo(env.MONGODB_URI);
  await connectRedis();

  const app = createApp();
  const server = http.createServer(app);

  const io = new SocketIOServer(server, {
    cors: {
      origin: env.FRONTEND_URL,
      credentials: true,
    },
  });

  await startExecutionEventBridge(io);

  io.on('connection', (socket) => {
    socket.emit('system:connected', { service: 'codelens-api', version: '0.1.0' });
    socket.on('execution:subscribe', (executionId: string) => {
      if (typeof executionId === 'string' && executionId.length > 0) {
        void socket.join(`execution:${executionId}`);
      }
    });
  });

  server.listen(env.PORT, () => {
    console.log(`CodeLens API listening on http://localhost:${env.PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start CodeLens API:', err);
  process.exit(1);
});
