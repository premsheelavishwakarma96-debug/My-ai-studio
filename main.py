from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from app.config import settings
from app.schemas import (
    EnhancePromptRequest,
    EnhancePromptResponse,
    GenerateVideoRequest,
    VideoJobResponse,
)
from app.services.supabase_client import (
    supabase_admin,
    get_current_user,
    deduct_user_credits,
    refund_user_credits,
)
from app.services.gemini_service import enhance_video_prompt
from app.providers.registry import MODEL_CATALOG, get_provider, calculate_credit_cost

app = FastAPI(title="My AI Studio API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health():
    return {"status": "ok", "service": "My AI Studio API"}


@app.get("/api/v1/models")
async def list_models():
    return {"models": MODEL_CATALOG}


@app.get("/api/v1/me")
async def get_profile(user: dict = Depends(get_current_user)):
    res = supabase_admin.table("profiles").select("id, email, credits").eq("id", user["id"]).single().execute()
    return res.data


@app.post("/api/v1/prompt/enhance", response_model=EnhancePromptResponse)
async def enhance_prompt(
    req: EnhancePromptRequest, user: dict = Depends(get_current_user)
):
    try:
        enhanced = await enhance_video_prompt(
            prompt=req.prompt,
            style=req.style,
            camera_angle=req.camera_angle,
            camera_movement=req.camera_movement,
        )
        return EnhancePromptResponse(enhanced_prompt=enhanced)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Gemini enhancement failed: {str(exc)}")


@app.post("/api/v1/videos/generate", response_model=VideoJobResponse)
async def generate_video(
    req: GenerateVideoRequest, user: dict = Depends(get_current_user)
):
    cost = calculate_credit_cost(req.model_id, req.duration, req.resolution)

    # 1. Atomically deduct credits before calling paid GPU APIs
    deduct_user_credits(user["id"], cost)

    # 2. Submit to active provider
    try:
        model_info = next((m for m in MODEL_CATALOG if m["id"] == req.model_id), MODEL_CATALOG[0])
        provider = get_provider(model_info["provider"])
        submission = await provider.submit_job(req)
    except Exception as exc:
        refund_user_credits(user["id"], cost)
        raise HTTPException(status_code=400, detail=f"Generation failed to start: {str(exc)}")

    # 3. Record job in Supabase
    job_payload = {
        "user_id": user["id"],
        "mode": req.mode,
        "model_id": req.model_id,
        "provider": submission.provider_name,
        "provider_endpoint": submission.endpoint,
        "provider_request_id": submission.request_id,
        "prompt": req.prompt,
        "negative_prompt": req.negative_prompt,
        "settings": {
            "style": req.style,
            "duration": req.duration,
            "aspect_ratio": req.aspect_ratio,
            "resolution": req.resolution,
            "camera_angle": req.camera_angle,
            "camera_movement": req.camera_movement,
            "motion_intensity": req.motion_intensity,
            "creativity": req.creativity,
            "image_url": req.image_url,
            "character_ref_url": req.character_ref_url,
        },
        "status": "queued",
        "progress": 10,
        "credits_cost": cost,
    }
    res = supabase_admin.table("video_jobs").insert(job_payload).execute()
    return res.data[0]


@app.get("/api/v1/videos/jobs/{job_id}", response_model=VideoJobResponse)
async def get_video_job(job_id: str, user: dict = Depends(get_current_user)):
    res = (
        supabase_admin.table("video_jobs")
        .select("*")
        .eq("id", job_id)
        .eq("user_id", user["id"])
        .single()
        .execute()
    )
    job = res.data
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")

    # If still running, poll the real AI provider and update DB
    if job["status"] in ("queued", "processing"):
        provider = get_provider(job["provider"])
        live = await provider.check_status(job["provider_endpoint"], job["provider_request_id"])

        update_data = {"status": live.status, "progress": live.progress}
        if live.video_url:
            update_data["video_url"] = live.video_url
        if live.error_message:
            update_data["error_message"] = live.error_message

        # Refund credits automatically if provider fails
        if live.status == "failed" and job["status"] != "failed":
            refund_user_credits(user["id"], job["credits_cost"])

        updated = (
            supabase_admin.table("video_jobs")
            .update(update_data)
            .eq("id", job_id)
            .execute()
        )
        return updated.data[0]

    return job


@app.get("/api/v1/videos/history")
async def get_history(user: dict = Depends(get_current_user)):
    res = (
        supabase_admin.table("video_jobs")
        .select("*")
        .eq("user_id", user["id"])
        .order("created_at", desc=True)
        .limit(30)
        .execute()
    )
    return {"jobs": res.data}
