import os
import fal_client
from app.config import settings
from app.schemas import GenerateVideoRequest
from app.providers.base import BaseVideoProvider, ProviderSubmission, ProviderJobStatus

# fal_client automatically reads FAL_KEY from the environment
os.environ["FAL_KEY"] = settings.fal_key

STYLE_DIRECTIVES = {
    "cinematic": "cinematic film still, 35mm anamorphic lens, dramatic volumetric lighting, realistic physics",
    "anime": "high-budget 2D modern anime film, crisp linework, sakuga fluid animation, vibrant lighting",
    "realistic": "photorealistic 4K raw footage, natural lighting, authentic textures, lifelike motion",
    "fantasy": "epic dark fantasy cinema, ethereal atmosphere, intricate details, magical particle effects",
    "action": "high-octane action cinematography, dynamic motion blur, crisp impact physics, intense framing",
    "3d-animation": "feature-film 3D CGI animation, subsurface scattering, global illumination, smooth rigging",
}


def build_director_prompt(req: GenerateVideoRequest) -> str:
    style_desc = STYLE_DIRECTIVES.get(req.style, "")
    motion_desc = (
        "subtle calm motion"
        if req.motion_intensity <= 3
        else "fluid dynamic motion"
        if req.motion_intensity <= 7
        else "high-energy intense fast motion"
    )
    parts = [
        req.prompt.strip(),
        f"Style: {style_desc}.",
        f"Camera: {req.camera_angle} angle, {req.camera_movement}, {motion_desc}.",
    ]
    if req.mode == "character-reference":
        parts.append(
            "Strictly preserve the reference character's exact facial features, hairstyle, and clothing across all frames."
        )
    return " ".join(parts)


class FalVideoProvider(BaseVideoProvider):
    """Unified adapter for Kling, PixVerse C1, Veo 3.1, and Wan 3.0 via fal.ai Queue API."""

    ENDPOINT_MAP = {
        "kling-v3-pro": {
            "text-to-video": "fal-ai/kling-video/v3/turbo/pro/text-to-video",
            "image-to-video": "fal-ai/kling-video/v3/turbo/pro/image-to-video",
            "character-reference": "fal-ai/kling-video/v3/turbo/pro/image-to-video",
        },
        "pixverse-c1": {
            "text-to-video": "fal-ai/pixverse/c1/text-to-video",
            "image-to-video": "fal-ai/pixverse/c1/image-to-video",
            "character-reference": "fal-ai/pixverse/c1/image-to-video",
        },
        "veo-3.1": {
            "text-to-video": "fal-ai/veo3.1",
            "image-to-video": "fal-ai/veo3.1/image-to-video",
            "character-reference": "fal-ai/veo3.1/image-to-video",
        },
        "wan-3.0": {
            "text-to-video": "alibaba/wan-3.0/text-to-video",
            "image-to-video": "alibaba/wan-3.0/image-to-video",
            "character-reference": "alibaba/wan-3.0/image-to-video",
        },
    }

    async def submit_job(self, req: GenerateVideoRequest) -> ProviderSubmission:
        model_endpoints = self.ENDPOINT_MAP.get(req.model_id, self.ENDPOINT_MAP["kling-v3-pro"])
        endpoint = model_endpoints[req.mode]

        # Enforce model duration capabilities cleanly
        duration_val = req.duration
        if req.model_id == "kling-v3-pro" and duration_val == 15:
            # PixVerse C1 natively supports 15s clips up to 1080p
            endpoint = self.ENDPOINT_MAP["pixverse-c1"][req.mode]

        final_prompt = build_director_prompt(req)

        arguments: dict = {
            "prompt": final_prompt,
            "aspect_ratio": req.aspect_ratio,
            "duration": str(duration_val),
        }

        if req.negative_prompt:
            arguments["negative_prompt"] = req.negative_prompt

        if "kling" in endpoint:
            arguments["cfg_scale"] = round(1.0 - req.creativity, 2)
            arguments["generate_audio"] = True

        if "pixverse" in endpoint:
            arguments["resolution"] = req.resolution

        # Attach start frame or character reference image
        source_image = req.character_ref_url if req.mode == "character-reference" else req.image_url
        if req.mode in ("image-to-video", "character-reference"):
            if not source_image:
                raise ValueError(f"{req.mode} mode requires an uploaded image URL.")
            if "kling" in endpoint:
                arguments["start_image_url"] = source_image
            else:
                arguments["image_url"] = source_image

        handle = await fal_client.submit_async(endpoint, arguments=arguments)
        return ProviderSubmission(
            provider_name="fal",
            endpoint=endpoint,
            request_id=handle.request_id,
        )

    async def check_status(self, endpoint: str, request_id: str) -> ProviderJobStatus:
        try:
            status_obj = await fal_client.status_async(endpoint, request_id, with_logs=False)

            if isinstance(status_obj, fal_client.Queued):
                return ProviderJobStatus(status="queued", progress=15)

            if isinstance(status_obj, fal_client.InProgress):
                return ProviderJobStatus(status="processing", progress=60)

            if isinstance(status_obj, fal_client.Completed):
                result = await fal_client.result_async(endpoint, request_id)
                video_obj = result.get("video") or {}
                video_url = video_obj.get("url") if isinstance(video_obj, dict) else None
                if not video_url:
                    return ProviderJobStatus(
                        status="failed",
                        progress=100,
                        error_message="Provider completed without returning a video URL.",
                    )
                return ProviderJobStatus(status="completed", progress=100, video_url=video_url)

            return ProviderJobStatus(status="processing", progress=40)
        except Exception as exc:
            return ProviderJobStatus(status="failed", progress=100, error_message=str(exc))
