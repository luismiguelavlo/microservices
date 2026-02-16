import { Controller, Logger } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';

export interface SaludoPayload {
  nombre: string;
}

@Controller()
export class AppController {
  private readonly logger = new Logger(AppController.name);

  /**
   * Escucha el patrón 'saludo' vía NATS.
   * Este servicio NO expone HTTP, solo responde a mensajes NATS.
   */
  @MessagePattern('saludo')
  handleSaludo(@Payload() data: SaludoPayload): { mensaje: string } {
    this.logger.log(`Patrón 'saludo' recibido: nombre=${data?.nombre ?? '?'}`);
    const nombre = data?.nombre ?? 'Invitado';
    return { mensaje: `Hola ${nombre}` };
  }
}
