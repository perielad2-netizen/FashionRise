import uuid
from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import BigInteger, Boolean, DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base

if TYPE_CHECKING:
    from app.models.ai_job import AIJob
    from app.models.body_measurement_profile import BodyMeasurementProfile
    from app.models.design_export import DesignExport
    from app.models.design_revision import DesignRevision
    from app.models.email_verification_token import EmailVerificationToken
    from app.models.password_reset_token import PasswordResetToken
    from app.models.fabric_asset import FabricAsset
    from app.models.gallery_comment import GalleryComment
    from app.models.gallery_comment_like import GalleryCommentLike
    from app.models.gallery_item import GalleryItem
    from app.models.gallery_like import GalleryLike
    from app.models.garment_design import GarmentDesign
    from app.models.personal_croquis import PersonalCroquis, PersonalCroquisVersion
    from app.models.private_media_asset import PrivateMediaAsset
    from app.models.rating import Rating
    from app.models.refresh_token import RefreshToken
    from app.models.user_consent_event import UserConsentEvent
    from app.models.user_profile import UserProfile


class User(Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    email: Mapped[str] = mapped_column(String(320), unique=True, index=True, nullable=False)
    username: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    hashed_password: Mapped[str] = mapped_column(String(255), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_admin: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    # Admin 2.0 customer classification — independent of is_admin / permissions.
    # New accounts default to CUSTOMER. Operators can still reclassify
    # (including UNCLASSIFIED) via Admin.
    account_classification: Mapped[str] = mapped_column(
        String(32), default="CUSTOMER", nullable=False, server_default="CUSTOMER"
    )
    account_classification_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    account_classification_updated_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    account_classification_updated_by_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    # Public email registration sets False until ownership is verified.
    # Invite + Google paths set True. ORM default True keeps legacy test/script
    # User() constructors and existing accounts (migration 028 backfill) working.
    # DB server_default false only applies to raw SQL inserts that omit the column.
    email_verified: Mapped[bool] = mapped_column(
        Boolean, default=True, nullable=False, server_default="false"
    )
    # Persistent resend throttle for public email verification (UTC).
    email_verification_last_sent_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    # Soft throttle for forgot-password emails (UTC).
    password_reset_last_sent_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    # AI Stars wallet — spend gate for Magic / future AI features.
    ai_stars: Mapped[int] = mapped_column(Integer, default=10, nullable=False, server_default="10")
    # Outstanding Apple IAP refund liability (Stars already spent that Apple refunded).
    # Balance never goes negative; future credits settle debt first. Default 0.
    ai_stars_iap_debt: Mapped[int] = mapped_column(
        Integer, default=0, nullable=False, server_default="0"
    )
    ai_stars_unlimited: Mapped[bool] = mapped_column(
        Boolean, default=False, nullable=False, server_default="false"
    )
    # Monotonic wallet revision — bumped on every authoritative Stars mutation (P4).
    ai_stars_wallet_revision: Mapped[int] = mapped_column(
        BigInteger, default=0, nullable=False, server_default="0"
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    profile: Mapped["UserProfile"] = relationship(back_populates="user", uselist=False)
    refresh_tokens: Mapped[list["RefreshToken"]] = relationship(back_populates="user")
    email_verification_tokens: Mapped[list["EmailVerificationToken"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    password_reset_tokens: Mapped[list["PasswordResetToken"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    designs: Mapped[list["GarmentDesign"]] = relationship(back_populates="user")
    gallery_items: Mapped[list["GalleryItem"]] = relationship(back_populates="user")
    ratings: Mapped[list["Rating"]] = relationship(back_populates="user")
    exports: Mapped[list["DesignExport"]] = relationship(back_populates="user")
    ai_jobs: Mapped[list["AIJob"]] = relationship(back_populates="user")
    revisions: Mapped[list["DesignRevision"]] = relationship(back_populates="user")
    gallery_likes: Mapped[list["GalleryLike"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    gallery_comment_likes: Mapped[list["GalleryCommentLike"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    gallery_comments: Mapped[list["GalleryComment"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    fabric_assets: Mapped[list["FabricAsset"]] = relationship(back_populates="owner")
    body_measurement_profiles: Mapped[list["BodyMeasurementProfile"]] = relationship(
        back_populates="owner"
    )
    private_media_assets: Mapped[list["PrivateMediaAsset"]] = relationship(back_populates="owner")
    consent_events: Mapped[list["UserConsentEvent"]] = relationship(back_populates="owner")
    personal_croquis: Mapped[list["PersonalCroquis"]] = relationship(back_populates="owner")
    personal_croquis_versions: Mapped[list["PersonalCroquisVersion"]] = relationship(
        back_populates="owner"
    )
