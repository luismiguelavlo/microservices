"""
Microservice-B: FastAPI + NATS.
Escucha el patrón 'saludo-python' y responde para comunicación NestJS <-> Python.
"""
import json
import logging
import os

import nats
from fastapi import FastAPI
from fastapi.responses import JSONResponse
from pydantic import BaseModel

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("microservice-b")

app = FastAPI(title="Microservice-B", version="0.1.0")
nc: nats.NATS | None = None

NATS_HOST = os.getenv("NATS_HOST", "localhost")
NATS_PORT = os.getenv("NATS_PORT", "4222")
NATS_URL = f"nats://{NATS_HOST}:{NATS_PORT}"
SUBJECT = "saludo-python"


async def nats_handler(msg) -> None:
    """Responde a mensajes NestJS en el subject saludo-python (request-reply)."""
    req_id = None
    try:
        body = json.loads(msg.data.decode())
        req_id = body.get("id")
        data = body.get("data") or {}
        nombre = data.get("nombre", "Invitado")

        response = {
            "id": req_id,
            "mensaje": f"Hola desde Python, {nombre}",
        }
        await msg.respond(json.dumps(response).encode())
        logger.info("Patrón 'saludo-python' atendido: nombre=%s", nombre)
    except Exception as e:
        logger.exception("Error en saludo-python: %s", e)
        if msg.reply and req_id is not None:
            await msg.respond(
                json.dumps({"id": req_id, "err": str(e)}).encode()
            )


async def connect_nats() -> None:
    global nc
    nc = await nats.connect(NATS_URL)
    await nc.subscribe(SUBJECT, cb=nats_handler)
    logger.info("Escuchando NATS en %s, subject=%s", NATS_URL, SUBJECT)


@app.on_event("startup")
async def startup() -> None:
    await connect_nats()


@app.on_event("shutdown")
async def shutdown() -> None:
    if nc:
        await nc.drain()
        await nc.close()


@app.get("/health")
async def health() -> dict:
    return {"status": "ok", "service": "microservice-b"}


class SaludoBody(BaseModel):
    nombre: str = "Luis"


@app.post("/saludo-python")
async def saludo_http(body: SaludoBody | None = None) -> JSONResponse:
    """Ruta HTTP para probar el servicio sin NATS (opcional)."""
    nombre = (body.nombre if body else None) or "Luis"
    return JSONResponse(
        content={"mensaje": f"Hola desde Python, {nombre}"}
    )
