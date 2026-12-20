from fastapi import Header, HTTPException
from supabase import create_client, Client
from app.config import settings

supabase_admin: Client = create_client(
    settings.supabase_url,
    settings.supabase_service_role_key,
)


async def get_current_user(authorization: str = Header(None)) -> dict:
    """Validates the Supabase JWT sent from the Next.js frontend."""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing or invalid Authorization header")

    token = authorization.replace("Bearer ", "").strip()
    try:
        user_response = supabase_admin.auth.get_user(token)
        if not user_response or not user_response.user:
            raise HTTPException(status_code=401, detail="Invalid or expired session")
        return {"id": user_response.user.id, "email": user_response.user.email}
    except Exception as exc:
        raise HTTPException(status_code=401, detail=f"Authentication failed: {str(exc)}")


def deduct_user_credits(user_id: str, amount: int) -> int:
    try:
        res = supabase_admin.rpc(
            "deduct_credits", {"p_user_id": user_id, "p_amount": amount}
        ).execute()
        return res.data
    except Exception as exc:
        raise HTTPException(status_code=402, detail=f"Credit error: {str(exc)}")


def refund_user_credits(user_id: str, amount: int) -> None:
    try:
        supabase_admin.rpc(
            "refund_credits", {"p_user_id": user_id, "p_amount": amount}
        ).execute()
    except Exception:
        pass
