import 'dotenv/config';
import app from './app';
import { connectRedis } from './lib/redis';
import { startWorkers } from './workers';

const PORT = process.env.PORT || 5001;

async function bootstrap() {
  try {
    await connectRedis();
    console.log('✅ Redis connected');

    await startWorkers();
    console.log('✅ BullMQ workers started');

    app.listen(PORT, () => {
      console.log(`🚀 KollectIQ API running on port ${PORT}`);
    });
  } catch (err) {
    console.error('❌ Bootstrap failed:', err);
    process.exit(1);
  }
}

bootstrap();
