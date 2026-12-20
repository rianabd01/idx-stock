from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import CORS_ORIGINS
from app.core.db import close_pool
from app.routers import analytics, auth, financials, network, news


@asynccontextmanager
async def _lifespan(_app: FastAPI):
    try:
        yield
    finally:
        close_pool()


app = FastAPI(
    title="IDX Stock Backend",
    docs_url="/swagger",
    redoc_url="/docs",
    lifespan=_lifespan,
)


app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
    expose_headers=["X-Payload-Bytes", "X-Content-Length", "Content-Length"],
)



@app.get("/health")
def health():
    return {"ok": True}


app.include_router(analytics.router)
app.include_router(auth.router)
app.include_router(financials.router)
app.include_router(news.router)
app.include_router(network.router)
