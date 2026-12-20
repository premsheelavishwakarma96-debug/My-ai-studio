from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Optional
from app.schemas import GenerateVideoRequest


@dataclass
class ProviderSubmission:
    provider_name: str
    endpoint: str
    request_id: str


@dataclass
class ProviderJobStatus:
    status: str  # "queued" | "processing" | "completed" | "failed"
    progress: int
    video_url: Optional[str] = None
    error_message: Optional[str] = None


class BaseVideoProvider(ABC):
    @abstractmethod
    async def submit_job(self, req: GenerateVideoRequest) -> ProviderSubmission:
        """Submit an async video generation job and return its tracking ID."""

    @abstractmethod
    async def check_status(self, endpoint: str, request_id: str) -> ProviderJobStatus:
        """Poll the provider for job status and retrieve the final video URL."""
