"""The About page: the site owner's bio (anyone reads it, only an admin edits it)."""

from fastapi import APIRouter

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
    row = db.get(SiteText, "bio") or SiteText(key="bio")
    row.text = body.bio
    db.add(row)
    db.commit()
    return BioOut(bio=row.text)
