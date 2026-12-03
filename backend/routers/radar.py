"""Public, approximate neighborhood activity visible to the signed-in viewer."""
from datetime import datetime, timedelta, timezone
import math

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import distinct, func, or_
from sqlalchemy.orm import Session

from database import get_db
from models import City, CommunityEntry, Post, User
from routers.auth import get_current_user
from routers.deals import nearby_deals, pack_deal
from services.geo import EARTH_RADIUS_KM, distance_fraction, within_km
from services.policy import basic_post_clause, visible_posts

router = APIRouter(prefix='/hotspots', tags=['Hotspots'])


def km(fraction):
    return round(2 * EARTH_RADIUS_KM * math.asin(math.sqrt(max(0, min(1, fraction)))), 1)


@router.get('/radar')
def radar(lat: float | None = Query(None, ge=-90, le=90), lng: float | None = Query(None, ge=-180, le=180),
          radius_km: float = Query(5, gt=0, le=50), db: Session = Depends(get_db),
          user: User = Depends(get_current_user)):
    if (lat is None) != (lng is None):
        raise HTTPException(422, 'Provide both coordinates')
    city = None
    if lat is None:
        city = db.get(City, user.city_id) if user.city_id else None
        if city:
            lat, lng = city.center_lat, city.center_lng
    else:
        city = db.query(City).filter(within_km(City.center_lat, City.center_lng, lat, lng, 50)).order_by(
            distance_fraction(City.center_lat, City.center_lng, lat, lng), City.id).first()
    expanding = not city or not city.is_active
    now = datetime.now(timezone.utc)
    posts = visible_posts(db, user, public_only=True).filter(Post.created_at >= now - timedelta(hours=1))
    offers = db.query(CommunityEntry).filter(CommunityEntry.kind == 'offer', CommunityEntry.status == 'open',
        or_(CommunityEntry.starts_at == None, CommunityEntry.starts_at <= now),
        or_(CommunityEntry.expires_at == None, CommunityEntry.expires_at > now),
        basic_post_clause(CommunityEntry, user.id, public_only=True))
    clusters = []
    flash_deals = []
    active_count = 0

    def within(query, model):
        return query.filter(within_km(model.latitude, model.longitude, lat, lng, radius_km))

    def distance_sorted(query, model):
        return query.order_by(distance_fraction(model.latitude, model.longitude, lat, lng), model.id.desc())

    def distance(row):
        return km(distance_fraction(row.latitude, row.longitude, lat, lng, math))

    if expanding:
        rows = posts.order_by(Post.id.desc()).limit(20).all()
        deals = offers.order_by(CommunityEntry.id.desc()).limit(12).all()
    else:
        local_posts = within(posts, Post)
        authors = func.count(distinct(Post.user_id))
        active_count = local_posts.with_entities(authors).scalar()
        # Approximate neighborhood cells. Suppress cells containing a single author.
        cell_lat = func.floor(Post.latitude * 100)
        cell_lng = func.floor(Post.longitude * 100)
        groups = local_posts.with_entities(cell_lat, cell_lng, authors).group_by(cell_lat, cell_lng).having(
            authors >= 2).order_by(authors.desc(), cell_lat, cell_lng).limit(30)
        clusters = [{'id': f'{int(a)}:{int(b)}', 'lat': (a + .5) / 100, 'lng': (b + .5) / 100,
                     'active_count': count} for a, b, count in groups]
        rows = distance_sorted(local_posts, Post).limit(20).all()
        if len(rows) < 20:
            # Free-form posts have city context without requiring a shared location.
            rows.extend(posts.filter(Post.city_id == city.id,
                or_(Post.latitude.is_(None), Post.longitude.is_(None))
            ).order_by(Post.id.desc()).limit(20 - len(rows)).all())
        deals = distance_sorted(within(offers, CommunityEntry), CommunityEntry).limit(12).all()
        flash_deals = [{**pack_deal(deal), 'distance_km': distance(deal),
                        'latitude': deal.latitude, 'longitude': deal.longitude}
                       for deal in nearby_deals(db, user, lat, lng, radius_km, now).limit(12)]

    return {
        'city': {'id': city.id, 'name': city.name, 'is_active': city.is_active} if city else None,
        'expanding': expanding, 'active_count': active_count,
        'center': {'lat': round(lat, 2), 'lng': round(lng, 2)} if lat is not None else None,
        'clusters': clusters,
        'flash_deals': flash_deals,
        'posts': [{'id': row.id, 'content': row.content, 'category': row.category,
                   'area': row.location_name, 'distance_km': None if expanding or row.latitude is None or row.longitude is None else distance(row)} for row in rows],
        'deals': [{'id': row.id, 'title': row.title, 'expires_at': row.expires_at,
                   'distance_km': None if expanding else distance(row)} for row in deals],
    }
