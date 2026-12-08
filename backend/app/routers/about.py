"""The About page: the site owner's bio (anyone reads it, only an admin edits it)."""

from fastapi import APIRouter
from sqlalchemy import func
from sqlalchemy.dialects.postgresql import insert

from app.deps import DB, AdminUser
from app.models import SiteText
from app.schemas import BioIn, BioOut

router = APIRouter(tags=["about"])


@router.get("/about")
def get_about(db: DB) -> BioOut:
    row = db.get(SiteText, "bio")
    return BioOut(bio=row.text if row else "")


@router.put("/about")
def put_about(body: BioIn, db: DB, _admin: AdminUser) -> BioOut:
    # upsert: two first saves at once (double click, two tabs) cannot both insert the row
    db.execute(
        insert(SiteText)
        .values(key="bio", text=body.bio)
        .on_conflict_do_update(index_elements=[SiteText.key], set_={"text": body.bio, "updated_at": func.now()})
    )
    db.commit()
    return BioOut(bio=body.bio)
