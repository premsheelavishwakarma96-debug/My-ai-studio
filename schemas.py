from typing import Literal, Optional
from pydantic import BaseModel, Field


VideoMode = Literal["text-to-video", "image-to-video", "character-reference"]
VideoStyle = Literal["cinematic", "anime", "realistic", "fantasy", "action", "3d-animation"]
AspectRatio = Literal["16:9", "9:16", "1:1"]
Resolution = Literal["720p", "1080p"]


class EnhancePromptRequest(BaseModel):
    prompt: str = Field(..., min_length=3, max_length=1500)
    style: VideoStyle = "cinematic"
    camera_angle: str = "eye-level"
    camera_movement: str = "smooth tracking"


class EnhancePromptResponse(BaseModel):
    enhanced_prompt: str


class GenerateVideoRequest(BaseModel):
    mode: VideoMode = "text-to-video"
    model_id: str = "kling-v3-pro"
    prompt: str = Field(..., min_length=3, max_length=2500)
    negative_prompt: str = "blur, distort, low quality, deformed face, flickering, watermark"
    style: VideoStyle = "cinematic"
    duration: Literal[5, 10, 15] = 5
    aspect_ratio: AspectRatio = "16:9"
    resolution: Resolution = "1080p"
    camera_angle: str = "eye-level"
    camera_movement: str = "cinematic pan"
    motion_intensity: int = Field(default=6, ge=1, le=10)
    creativity: float = Field(default=0.5, ge=0.0, le=1.0)
    image_url: Optional[str] = None
    character_ref_url: Optional[str] = None


class VideoJobResponse(BaseModel):
    id: str
    mode: str
    model_id: str
    prompt: str
    status: str
    progress: int
    video_url: Optional[str] = None
    error_message: Optional[str] = None
    credits_cost: int
    created_at: str
    settings: dict
