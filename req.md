# Prompt — Laboratorio API Gateway + Microservicio NestJS con NATS

Actúa como un arquitecto senior especializado en microservicios con NestJS y mensajería basada en eventos.

Necesito montes este laboratorio completo

* Tengo **dos aplicaciones NestJS ya creadas en blanco**:

  * `api-gateway`
  * `microservice-a`
* Deben comunicarse mediante **NATS como broker de mensajes**
* El API Gateway recibirá una petición HTTP desde Postman
* El API Gateway enviará un mensaje vía NATS al microservicio
* El microservicio responderá
* El API Gateway devolverá la respuesta al cliente HTTP

---

## 1️⃣ Arquitectura esperada

Explica claramente:

* Patrón request-response sobre NATS
* Flujo completo:

  1. Cliente (Postman)
  2. API Gateway (HTTP)
  3. Publicación vía NATS
  4. Microservicio escucha patrón
  5. Respuesta vía NATS
  6. Gateway responde HTTP

Incluye un pequeño diagrama conceptual en texto.

---

## 2️⃣ Instalación y ejecución del servidor NATS usando Docker

Debe incluir:

* Comando para levantar NATS con Docker
* Puerto expuesto
* Cómo verificar que está corriendo
* Opcional: docker-compose.yml

Ejemplo esperado:

```bash
docker run -d --name nats-server -p 4222:4222 nats
```

Explica qué significa el puerto 4222.

---

## 3️⃣ Configuración del Microservicio A (NestJS + NATS)

Debe incluir:

* Instalación de dependencias necesarias
* Configuración de microservicio usando `@nestjs/microservices`
* Uso de `Transport.NATS`
* Configuración del servidor NATS
* Ejemplo completo de:

  * main.ts
  * app.controller.ts (con `@MessagePattern`)
  * app.module.ts

Debe incluir:

```ts
@MessagePattern('saludo')
handleSaludo(data: any) {
  return { mensaje: `Hola ${data.nombre}` };
}
```

Explica claramente que este servicio NO expone HTTP, solo escucha NATS.

---

## 4️⃣ Configuración del API Gateway (NestJS + ClientProxy + NATS)

Debe incluir:

* Instalación de `@nestjs/microservices`
* Registro de `ClientProxy`
* Uso de `ClientsModule.register()`
* Uso de `Transport.NATS`
* Configuración del host y puerto
* Uso de `firstValueFrom()`

Debe incluir código completo de:

* main.ts
* app.module.ts
* app.controller.ts

El controlador debe tener un endpoint:

```ts
@Post('saludo')
```

Que envíe:

```ts
this.client.send('saludo', { nombre: 'Luis' })
```

Y retorne la respuesta al cliente HTTP.

---

## 5️⃣ Cómo probar con Postman

Debe explicar:

* URL
* Método
* Body JSON
* Respuesta esperada

---

## 6️⃣ Explicación técnica profunda

Debe explicar:

* Qué es NATS
* Qué es un patrón de mensaje
* Diferencia entre `send()` y `emit()`
* Qué es request-response sobre mensajería
* Por qué esto desacopla servicios
* Qué pasa si el microservicio no está activo

---

## 7️⃣ Comandos finales para correr todo

Debe incluir el orden correcto:

1. Levantar NATS
2. Levantar microservice-a
3. Levantar api-gateway
4. Probar con Postman

---

## 8️⃣ Opcional (bonus laboratorio avanzado)

Agregar:

* Manejo de timeout
* Manejo de errores
* Logs para ver el flujo
* Variables de entorno para host y puerto NATS

---

El resultado debe ser:

* Muy detallado
* Paso a paso
* Con código completo
* Con explicación arquitectónica
* Pensado como laboratorio para evaluación técnica

No omitir configuraciones importantes.
