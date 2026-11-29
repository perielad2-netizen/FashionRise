import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr


class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: EmailStr
    username: str
    is_active: bool
    is_admin: bool
    ai_stars: int = 0
    ai_stars_unlimited: bool = False
    # Monotonic wallet revision (P4) — clients reject older snapshots /me.
    ai_stars_wallet_revision: int = 0
    created_at: datetime
