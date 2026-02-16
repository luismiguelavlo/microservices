# Laboratorio: API Gateway + Microservicio NestJS con NATS

Este documento describe la arquitectura, configuración y pruebas del laboratorio de comunicación entre un **API Gateway** (HTTP) y un **Microservicio A** mediante **NATS** como broker de mensajes.

---

## 1. Arquitectura esperada

### Patrón request-response sobre NATS

Se utiliza el patrón **request-response** sobre NATS: el cliente (Gateway) envía un mensaje con un **patrón** (p. ej. `'saludo'`) y espera **una única respuesta** del microservicio. NestJS implementa esto con `client.send()` en el Gateway y `@MessagePattern()` en el microservicio.

### Flujo completo

1. **Cliente (Postman)** → Envía `POST /saludo` con body `{ "nombre": "Luis" }`.
2. **API Gateway (HTTP)** → Recibe la petición en el controlador.
3. **Publicación vía NATS** → El Gateway usa `ClientProxy.send('saludo', { nombre })` y queda esperando respuesta.
4. **Microservicio escucha patrón** → Microservice-A está suscrito al patrón `'saludo'` con `@MessagePattern('saludo')`.
5. **Respuesta vía NATS** → El microservicio devuelve `{ mensaje: "Hola Luis" }` por el mismo canal request-response.
6. **Gateway responde HTTP** → El Gateway devuelve esa respuesta al cliente (Postman).

### Diagrama conceptual (texto)

```
┌─────────────┐     HTTP POST /saludo      ┌──────────────────┐     NATS send('saludo', {nombre})      ┌─────────────────┐
│   Postman   │ ──────────────────────────►│   API Gateway    │ ──────────────────────────────────────►│     NATS        │
│  (Cliente)  │                            │  (NestJS :3000)  │                                        │   (broker)      │
└─────────────┘                            └──────────────────┘                                        └────────┬────────┘
       ▲                                            │                                                          │
       │                                            │ firstValueFrom( send() )                                 │ subscribe
       │         HTTP 200 { mensaje }                │ ◄───────────────────────────────────────────────────────┼──────────────┐
       └────────────────────────────────────────────┘                                                          │              │
                                                                                                                ▼              │
                                                                                                        ┌─────────────────┐   │
                                                                                                        │ Microservice-A  │   │
                                                                                                        │ @MessagePattern │   │
                                                                                                        │   ('saludo')   │───┘
                                                                                                        │ return {mensaje}│
                                                                                                        └─────────────────┘
```

---

## 2. Instalación y ejecución del servidor NATS (Docker)

### Comando para levantar NATS con Docker

```bash
docker run -d --name nats-server -p 4222:4222 nats
```

- **`-d`**: ejecución en segundo plano (detached).
- **`--name nats-server`**: nombre del contenedor.
- **`-p 4222:4222`**: mapeo del puerto **4222** (puerto por defecto del protocolo cliente NATS).
- **`nats`**: imagen oficial de NATS.

### Puerto 4222

El **puerto 4222** es el puerto por defecto del protocolo de **cliente NATS** (conexiones de aplicaciones). Las apps NestJS (Gateway y Microservice-A) se conectan a `nats://localhost:4222`.

### Verificar que NATS está corriendo

```bash
docker ps
```

Deberías ver el contenedor `nats-server` con el puerto `4222/tcp` mapeado.

Para ver logs:

```bash
docker logs nats-server
```

### Opcional: docker-compose

En la raíz del proyecto hay un `docker-compose.yml`:

```bash
docker compose up -d
```

Esto levanta el servicio `nats` en el puerto **4222** (y opcionalmente el puerto **8222** para monitoreo HTTP si se usa el comando con `--http_port`).

---

## 3. Configuración del Microservicio A (NestJS + NATS)

### Dependencias

En la carpeta `microservice-a`:

```bash
npm install @nestjs/microservices
```

### Rol del microservicio

Este servicio **no expone HTTP**. Solo se conecta a NATS y escucha mensajes por **patrón**. Cuando recibe un mensaje con el patrón `'saludo'`, responde con `{ mensaje: "Hola <nombre>" }`.

### Código completo

**`microservice-a/src/main.ts`**

```ts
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
```

**`microservice-a/src/app.controller.ts`**

```ts
import { Controller, Logger } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';

export interface SaludoPayload {
  nombre: string;
}

@Controller()
export class AppController {
  private readonly logger = new Logger(AppController.name);

  @MessagePattern('saludo')
  handleSaludo(@Payload() data: SaludoPayload): { mensaje: string } {
    this.logger.log(`Patrón 'saludo' recibido: nombre=${data?.nombre ?? '?'}`);
    const nombre = data?.nombre ?? 'Invitado';
    return { mensaje: `Hola ${nombre}` };
  }
}
```

**`microservice-a/src/app.module.ts`**

```ts
import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';

@Module({
  imports: [],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
```

- **`Transport.NATS`**: uso de NATS como transporte.
- **`@MessagePattern('saludo')`**: suscripción al patrón `'saludo'`. Cualquier mensaje enviado con `client.send('saludo', data)` será recibido aquí.
- El valor devuelto por `handleSaludo` es la **respuesta** que recibe el Gateway vía request-response.

---

## 4. Configuración del API Gateway (NestJS + ClientProxy + NATS)

### Dependencias

En la carpeta `api-gateway`:

```bash
npm install @nestjs/microservices
```

### Registro del ClientProxy

El Gateway es una app HTTP normal (`NestFactory.create`). Para hablar con NATS se registra un **ClientProxy** con `ClientsModule.register()` usando `Transport.NATS` y la URL del servidor NATS.

### Código completo

**`api-gateway/src/main.ts`**

```ts
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const port = process.env.PORT ?? 3000;
  await app.listen(port);
  console.log(`[API Gateway] HTTP escuchando en http://localhost:${port}`);
}
bootstrap();
```

**`api-gateway/src/app.module.ts`**

```ts
import { Module } from '@nestjs/common';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { AppController } from './app.controller';
import { AppService } from './app.service';

const natsHost = process.env.NATS_HOST ?? 'localhost';
const natsPort = process.env.NATS_PORT ?? '4222';

@Module({
  imports: [
    ClientsModule.register([
      {
        name: 'NATS_SERVICE',
        transport: Transport.NATS,
        options: {
          servers: [`nats://${natsHost}:${natsPort}`],
        },
      },
    ]),
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
```

**`api-gateway/src/app.controller.ts`** (resumen del endpoint)

El controlador inyecta el cliente con `@Inject('NATS_SERVICE')` y usa `this.client.send('saludo', { nombre })` para enviar el mensaje. La respuesta se obtiene con `firstValueFrom(...)` para convertir el Observable en Promise y poder devolverla al cliente HTTP:

```ts
@Post('saludo')
async saludo(@Body() body: SaludoDto): Promise<{ mensaje: string }> {
  const payload = { nombre: body?.nombre ?? 'Luis' };
  const result = await firstValueFrom(
    this.client.send<{ mensaje: string }>('saludo', payload).pipe(
      timeout(5000),
      catchError((err) => { /* manejo de timeout/error */ }),
    ),
  );
  return result;
}
```

- **`client.send('saludo', { nombre: 'Luis' })`**: envía un mensaje con patrón `'saludo'` y payload; el microservicio que tenga `@MessagePattern('saludo')` responderá.
- **`firstValueFrom(...)`**: espera la primera (y en este caso única) respuesta y la convierte en Promise para poder `await` y devolverla por HTTP.

---

## 5. Cómo probar con Postman

- **URL:** `http://localhost:3000/saludo`
- **Método:** `POST`
- **Headers:** `Content-Type: application/json`
- **Body (raw JSON):**

```json
{
  "nombre": "Luis"
}
```

**Respuesta esperada (200):**

```json
{
  "mensaje": "Hola Luis"
}
```

Si se omite `nombre`, el Gateway usa por defecto `"Luis"` (o "Invitado" en el microservicio según implementación).

---

## 6. Explicación técnica

### Qué es NATS

NATS es un **sistema de mensajería** ligero y de alto rendimiento. Actúa como **broker**: las aplicaciones se conectan al servidor NATS y se comunican mediante **temas/patrones** y **mensajes**, sin conocerse entre sí. Aquí se usa en modo **request-response** (enviar mensaje y esperar una respuesta).

### Patrón de mensaje

Un **patrón** (en NestJS, el string pasado a `send()` y a `@MessagePattern()`) identifica el “tipo” de mensaje. El microservicio que declara `@MessagePattern('saludo')` recibe todos los mensajes publicados con ese patrón y puede responder al emisor.

### Diferencia entre `send()` y `emit()`

- **`send(pattern, data)`**: patrón **request-response**. El emisor espera **una respuesta** (Observable que emite un valor). Se usa para “llamadas” al microservicio (como en este laboratorio).
- **`emit(pattern, data)`**: **fire-and-forget**. No se espera respuesta. Útil para eventos o notificaciones.

### Request-response sobre mensajería

El Gateway no llama por HTTP al Microservice-A. Envía un mensaje por NATS con un patrón; el microservicio lo recibe, procesa y devuelve un mensaje de respuesta. NATS (y el cliente de NestJS) asocian esa respuesta al request, de modo que `send()` recibe exactamente esa respuesta. Así se simula una “llamada remota” sobre mensajería.

### Desacoplamiento

- El Gateway solo necesita conocer el **patrón** y el formato del payload/respuesta.
- No necesita la URL ni el puerto del microservicio.
- El microservicio puede estar en otra máquina, escalarse o reiniciarse; mientras NATS esté disponible y haya un consumidor del patrón, el sistema puede seguir funcionando.

### Si el microservicio no está activo

- Si **NATS** no está levantado: la conexión del Gateway (y del microservicio) falla al arrancar o al intentar enviar.
- Si **NATS está activo pero ningún microservicio** tiene `@MessagePattern('saludo')`: el `send()` no recibe respuesta. Con un **timeout** (p. ej. `timeout(5000)` en el pipe), tras ese tiempo se dispara un error (p. ej. `RequestTimeoutException`) y se puede devolver un 408 o 503 al cliente HTTP. En este laboratorio se implementa timeout y manejo de errores para que el Gateway responda de forma controlada.

---

## 7. Comandos para correr todo

### Opción A: Todo con Docker Compose (recomendado)

Desde la raíz del proyecto:

```bash
docker compose up -d --build
```

Esto levanta **NATS**, **Microservice-A**, **Microservice-B** (Python/FastAPI) y **API Gateway** en contenedores.

- **API Gateway**: `http://localhost:3000`
- **Microservice-B** (FastAPI): `http://localhost:8000` (opcional, para probar solo Python)
- **NATS**: puerto `4222` (interno entre contenedores)

Probar con Postman:
- **Nest → Node (microservice-a):** **POST** `http://localhost:3000/saludo` con body `{ "nombre": "Luis" }`.
- **Nest → Python (microservice-b):** **POST** `http://localhost:3000/saludo-python` con body `{ "nombre": "Luis" }`.

Ver logs: `docker compose logs -f`. Parar: `docker compose down`.

**Si falla el pull de la imagen NATS** (error tipo `no such host` o `failed to copy`): suele ser un problema de DNS o conectividad con Docker Hub/Cloudflare. Prueba a:
- Comprobar conexión a internet y DNS.
- Volver a intentar más tarde o desde otra red (por ejemplo, otro WiFi o móvil en hotspot).
- Usar la **Opción B**: levantar solo NATS cuando tengas red (`docker run -d -p 4222:4222 nats:2-alpine`) y ejecutar `api-gateway` y `microservice-a` en local con `npm run start:dev`.

### Opción B: Solo NATS en Docker, apps en local

Orden recomendado:

1. **Levantar NATS**

   ```bash
   docker run -d --name nats-server -p 4222:4222 nats
   ```
   O desde la raíz del repo: `docker compose up -d nats`

2. **Levantar Microservice-A**

   ```bash
   cd microservice-a
   npm run start:dev
   ```
   Debe mostrar algo como: `[Microservice-A] Escuchando NATS en localhost:4222`

3. **Levantar API Gateway**

   En otra terminal:

   ```bash
   cd api-gateway
   npm run start:dev
   ```
   Debe mostrar: `[API Gateway] HTTP escuchando en http://localhost:3000`

4. **Probar con Postman**

   - POST `http://localhost:3000/saludo`
   - Body: `{ "nombre": "Luis" }`
   - Respuesta esperada: `{ "mensaje": "Hola Luis" }`

---

## 8. Opcional (bonus): timeout, errores, logs y variables de entorno

### Timeout

En el Gateway, sobre el Observable de `this.client.send(...)` se aplica un **timeout** (p. ej. 5 segundos). Si el microservicio no responde en ese tiempo, se lanza un error y se traduce en una respuesta HTTP (p. ej. 408 Request Timeout o mensaje claro al cliente).

### Manejo de errores

Se usa `catchError` en el pipe para capturar timeout o fallos de NATS y lanzar una excepción HTTP controlada (p. ej. `RequestTimeoutException`) en lugar de dejar la petición colgada.

### Logs

- En el **Gateway**: log al enviar el mensaje y al recibir la respuesta.
- En el **Microservicio**: log al recibir el patrón `'saludo'` con el nombre recibido.

Así se puede seguir el flujo en consola durante las pruebas.

### Variables de entorno

- **NATS_HOST**: host del servidor NATS (por defecto `localhost`).
- **NATS_PORT**: puerto NATS (por defecto `4222`).
- **PORT**: puerto HTTP del API Gateway (por defecto `3000`).

En la raíz del proyecto hay un `.env.example` con estas variables. Se pueden definir en `.env` (y cargarlas con un módulo o `dotenv` si se desea) o exportarlas en la shell antes de ejecutar cada aplicación.

---

## Resumen de archivos relevantes

| Componente      | Archivos principales |
|-----------------|----------------------|
| NATS            | `docker-compose.yml`, comando `docker run` en este doc |
| Microservice-A  | `microservice-a/Dockerfile`, `src/main.ts`, `app.controller.ts`, `app.module.ts` |
| Microservice-B (Python) | `microservice-b/Dockerfile`, `main.py` (FastAPI + NATS subject `saludo-python`) |
| API Gateway     | `api-gateway/Dockerfile`, `src/main.ts`, `app.module.ts`, `app.controller.ts`, `saludo.dto.ts` |
| Config / Env    | `.env.example` |

Con esto el laboratorio queda completo, listo para evaluación técnica y para extender con más patrones o microservicios.
