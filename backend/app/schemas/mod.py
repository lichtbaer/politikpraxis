from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field


class ModCreateRequest(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    description: str = Field(default="", max_length=5000)
    content: dict[str, Any]
    version: str = Field(default="1.0.0", max_length=50)


class ModResponse(BaseModel):
    id: str
    author_id: str
    title: str
    description: str
    version: str
    downloads: int
    created_at: datetime


class ModDetailResponse(ModResponse):
    content: dict[str, Any]
