from app.models.ai_job import AIJob
from app.models.body_measurement_profile import BodyMeasurementProfile
from app.models.color_palette import ColorPalette
from app.models.content_report import ContentReport
from app.models.design_collaboration import (
    DesignCollaboration,
    DesignShareTransfer,
    SharedAssetGrant,
)
from app.models.design_export import DesignExport
from app.models.design_revision import DesignRevision
from app.models.fabric_asset import FabricAsset
from app.models.fitting_room_model_compare import FittingRoomModelCompareOperation
from app.models.gallery_comment import GalleryComment
from app.models.gallery_comment_like import GalleryCommentLike
from app.models.gallery_impression import GalleryImpression
from app.models.gallery_item import GalleryItem
from app.models.gallery_like import GalleryLike
from app.models.garment_design import GarmentDesign
from app.models.garment_template import GarmentTemplate
from app.models.magic_look_meta import MagicLookMeta
from app.models.material_definition import MaterialDefinition
from app.models.personal_croquis import PersonalCroquis, PersonalCroquisVersion
from app.models import personal_croquis_ddl as _personal_croquis_ddl  # noqa: F401 — register DDL
from app.models.personal_croquis_ai_consent import PersonalCroquisAiConsentBinding
from app.models.personal_croquis_spend import PersonalCroquisSpendReservation
from app.models.private_media_asset import PrivateMediaAsset
from app.models.private_media_cleanup import PrivateMediaCleanupQueue
from app.models.public_media_cleanup import PublicMediaCleanupQueue
from app.models.iap_apple_notification import IapAppleNotification
from app.models.iap_google_notification import IapGoogleNotification
from app.models.iap_purchase import IapPurchase
from app.models.iap_stars_adjustment import IapStarsAdjustment
from app.models.native_push_device import NativePushDevice
from app.models.push_subscription import PushSubscription
from app.models.rating import Rating
from app.models.email_verification_token import EmailVerificationToken
from app.models.password_reset_token import PasswordResetToken
from app.models.refresh_token import RefreshToken
from app.models.registration_invitation import RegistrationInvitation
from app.models.star_cart import StarCart, StarCartItem
from app.models.stars_wallet import StarsWalletReservation, StarsWalletTransaction
from app.models.techpack_ai_artifact import TechpackAIArtifact
from app.models.techpack_ai_run import TechpackAIRun
from app.models.techpack_draft import TechpackDraft, TechpackExport
from app.models.competition import (
    CompetitionAward,
    CompetitionGroup,
    CompetitionGroupMember,
    CompetitionWeek,
    LoginStreak,
    RewardConfirmation,
    StarPayout,
)
from app.models.account_classification_event import AccountClassificationEvent
from app.models.admin_stars_grant import AdminStarsGrant
from app.models.ai_cost_accounting import (
    AiProviderOperation,
    FashnCreditSnapshot,
    FashnPredictionCost,
    OpenAiCostDaily,
    OperatorExpenseRecord,
    ProviderPricingVersion,
    ProviderSyncRun,
)
from app.models.google_play_reconcile import (
    GooglePlayReconcileCursor,
    GooglePlayReconcileFinding,
    GooglePlayReconcileRun,
)
from app.models.user import User
from app.models.user_consent_event import UserConsentEvent
from app.models.user_follow import UserFollow
from app.models.user_friendship import UserFriendship
from app.models.user_profile import UserProfile

__all__ = [
    "AIJob",
    "AdminStarsGrant",
    "AiProviderOperation",
    "BodyMeasurementProfile",
    "FashnCreditSnapshot",
    "FashnPredictionCost",
    "OpenAiCostDaily",
    "OperatorExpenseRecord",
    "ProviderPricingVersion",
    "ProviderSyncRun",
    "ColorPalette",
    "CompetitionAward",
    "CompetitionGroup",
    "CompetitionGroupMember",
    "CompetitionWeek",
    "ContentReport",
    "DesignCollaboration",
    "DesignExport",
    "DesignRevision",
    "DesignShareTransfer",
    "SharedAssetGrant",
    "FabricAsset",
    "FittingRoomModelCompareOperation",
    "GalleryComment",
    "GalleryCommentLike",
    "GalleryImpression",
    "GalleryItem",
    "GalleryLike",
    "GarmentDesign",
    "GooglePlayReconcileCursor",
    "GooglePlayReconcileFinding",
    "GooglePlayReconcileRun",
    "GarmentTemplate",
    "LoginStreak",
    "RewardConfirmation",
    "MagicLookMeta",
    "MaterialDefinition",
    "PersonalCroquis",
    "PersonalCroquisVersion",
    "PersonalCroquisAiConsentBinding",
    "PersonalCroquisSpendReservation",
    "PrivateMediaAsset",
    "PrivateMediaCleanupQueue",
    "PublicMediaCleanupQueue",
    "IapAppleNotification",
    "IapPurchase",
    "IapStarsAdjustment",
    "NativePushDevice",
    "PushSubscription",
    "Rating",
    "EmailVerificationToken",
    "PasswordResetToken",
    "RefreshToken",
    "RegistrationInvitation",
    "StarCart",
    "StarCartItem",
    "StarsWalletReservation",
    "StarsWalletTransaction",
    "StarPayout",
    "TechpackAIArtifact",
    "TechpackAIRun",
    "TechpackDraft",
    "TechpackExport",
    "User",
    "UserConsentEvent",
    "UserFollow",
    "UserFriendship",
    "UserProfile",
]
