import {
  Body,
  Controller,
  Get,
  Inject,
  Logger,
  Post,
  RequestTimeoutException,
} from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { firstValueFrom, timeout, catchError } from 'rxjs';
import { AppService } from './app.service';
import { SaludoDto } from './saludo.dto';

const NATS_TIMEOUT_MS = 5000;
const NATS_SERVICE = 'NATS_SERVICE';

@Controller()
export class AppController {
  private readonly logger = new Logger(AppController.name);

  constructor(
    @Inject(NATS_SERVICE)
    private readonly client: ClientProxy,
    private readonly appService: AppService,
  ) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  /**
   * Recibe HTTP POST, envía mensaje 'saludo' vía NATS al microservicio
   * y devuelve la respuesta al cliente.
   */
  @Post('saludo')
  async saludo(@Body() body: SaludoDto): Promise<{ mensaje: string }> {
    const payload = { nombre: body?.nombre ?? 'Luis' };
    this.logger.log(`Enviando patrón 'saludo' a NATS con payload: ${JSON.stringify(payload)}`);

    const result = await firstValueFrom(
      this.client.send<{ mensaje: string }>('saludo', payload).pipe(
        timeout(NATS_TIMEOUT_MS),
        catchError((err) => {
          this.logger.error(`Error NATS: ${err?.message ?? err}`);
          throw new RequestTimeoutException(
            'El microservicio no respondió a tiempo. ¿Está levantado y conectado a NATS?',
          );
        }),
      ),
    ).catch((err) => {
      if (err instanceof RequestTimeoutException) throw err;
      this.logger.error(`Error inesperado: ${err?.message ?? err}`);
      throw err;
    });

    this.logger.log(`Respuesta recibida: ${JSON.stringify(result)}`);
    return result;
  }

  /**
   * Recibe HTTP POST, envía mensaje 'saludo-python' vía NATS al microservicio
   * Python (FastAPI) y devuelve la respuesta al cliente.
   */
  @Post('saludo-python')
  async saludoPython(@Body() body: SaludoDto): Promise<{ mensaje: string }> {
    const payload = { nombre: body?.nombre ?? 'Luis' };
    this.logger.log(
      `Enviando patrón 'saludo-python' a NATS con payload: ${JSON.stringify(payload)}`,
    );

    const result = await firstValueFrom(
      this.client.send<{ mensaje: string }>('saludo-python', payload).pipe(
        timeout(NATS_TIMEOUT_MS),
        catchError((err) => {
          this.logger.error(`Error NATS: ${err?.message ?? err}`);
          throw new RequestTimeoutException(
            'El microservicio Python no respondió a tiempo. ¿Está levantado y conectado a NATS?',
          );
        }),
      ),
    ).catch((err) => {
      if (err instanceof RequestTimeoutException) throw err;
      this.logger.error(`Error inesperado: ${err?.message ?? err}`);
      throw err;
    });

    this.logger.log(`Respuesta recibida: ${JSON.stringify(result)}`);
    return result;
  }
}
