from fastapi import FastAPI

from auth import router as auth_router
from bins import router as bins_router
from db import supabase
from points import router as points_router
from recycle import router as recycle_router

app = FastAPI()
app.include_router(auth_router)
app.include_router(points_router)
app.include_router(bins_router)
app.include_router(recycle_router)
