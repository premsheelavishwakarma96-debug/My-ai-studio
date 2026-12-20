from google.genai import Client, types
from app.config import settings

SYSTEM_INSTRUCTION = """You are an elite AI film director and cinematographer.
Rewrite the user's video idea into a vivid, cohesive single-paragraph prompt optimized for modern AI video models (Kling, Veo, Wan).
Include concrete visual details: subject appearance, clothing, lighting, atmosphere, realistic physics, camera lens/angle, and smooth motion.
Do NOT include explanations, labels, or markdown—return ONLY the enhanced prompt text."""


async def enhance_video_prompt(
    prompt: str, style: str, camera_angle: str, camera_movement: str
) -> str:
    user_input = (
        f"Base idea: {prompt}\n"
        f"Visual style: {style}\n"
        f"Camera angle: {camera_angle}\n"
        f"Camera movement: {camera_movement}\n"
        "Enhance this into a 2-4 sentence cinematic video generation prompt."
    )

    async with Client(api_key=settings.gemini_api_key).aio as aclient:
        response = await aclient.models.generate_content(
            model=settings.gemini_model,
            contents=user_input,
            config=types.GenerateContentConfig(
                system_instruction=SYSTEM_INSTRUCTION,
                temperature=0.7,
                max_output_tokens=300,
            ),
        )
        return (response.text or prompt).strip()
