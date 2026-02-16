import { NestFactory } from '@nestjs/core';
import { Transport } from '@nestjs/microservices';
import { AppModule } from './app.module';

async function bootstrap() {
  const natsHost = process.env.NATS_HOST ?? 'localhost';
  const natsPort = process.env.NATS_PORT ?? '4222';

  const app = await NestFactory.createMicroservice(AppModule, {
    transport: Transport.NATS,
    options: {
      servers: [`nats://${natsHost}:${natsPort}`],
    },
  });

  await app.listen();
  console.log(`[Microservice-A] Escuchando NATS en ${natsHost}:${natsPort}`);
}
bootstrap();
