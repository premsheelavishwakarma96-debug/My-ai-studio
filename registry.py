from app.providers.base import BaseVideoProvider
from app.providers.fal_provider import FalVideoProvider

MODEL_CATALOG = [
    {
        "id": "kling-v3-pro",
        "name": "Kling 3.0 Turbo Pro",
        "provider": "fal",
        "description": "Cinematic 1080p motion, native audio & crisp character consistency (5s / 10s)",
        "max_duration": 10,
        "base_credits": 10,
    },
    {
        "id": "pixverse-c1",
        "name": "PixVerse C1 Cinema",
        "provider": "fal",
        "description": "Film-grade 1080p output supporting extended 15-second clips with audio",
        "max_duration": 15,
        "base_credits": 12,
    },
    {
        "id": "veo-3.1",
        "name": "Google Veo 3.1",
        "provider": "fal",
        "description": "State-of-the-art physics, lighting realism & synchronized sound",
        "max_duration": 10,
        "base_credits": 15,
    },
    {
        "id": "wan-3.0",
        "name": "Wan 3.0 Open-Grade",
        "provider": "fal",
        "description": "Fluid stylized & anime motion with strong scene coherence",
        "max_duration": 10,
        "base_credits": 8,
    },
]

_PROVIDERS: dict[str, BaseVideoProvider] = {
    "fal": FalVideoProvider(),
}


def get_provider(provider_name: str) -> BaseVideoProvider:
    if provider_name not in _PROVIDERS:
        raise ValueError(f"Unsupported provider: {provider_name}")
    return _PROVIDERS[provider_name]


def calculate_credit_cost(model_id: str, duration: int, resolution: str) -> int:
    model = next((m for m in MODEL_CATALOG if m["id"] == model_id), MODEL_CATALOG[0])
    cost = model["base_credits"]
    if duration == 10:
        cost = int(cost * 1.8)
    elif duration == 15:
        cost = int(cost * 2.5)
    if resolution == "1080p":
        cost += 2
    return cost
