"""Indexed latitude bounds and a spherical distance predicate."""
import math
from typing import Annotated

from fastapi import HTTPException, Query
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import and_, func

from models import City

EARTH_RADIUS_KM = 6371.0088


def distance_fraction(latitude, longitude, center_lat: float, center_lng: float, trig=func):
    center_lat_rad = math.radians(center_lat)
    lat_rad = latitude * (math.pi / 180)
    lng_delta = (longitude - center_lng) * (math.pi / 180)
    # Haversine is periodic across the dateline and stable at short distances.
    dlat = trig.sin((lat_rad - center_lat_rad) / 2)
    dlng = trig.sin(lng_delta / 2)
    return dlat * dlat + math.cos(center_lat_rad) * trig.cos(lat_rad) * dlng * dlng


def within_km(latitude, longitude, center_lat: float, center_lng: float, radius_km: float):
    angular_radius = radius_km / EARTH_RADIUS_KM
    latitude_delta = math.degrees(angular_radius)
    haversine = distance_fraction(latitude, longitude, center_lat, center_lng)
    return and_(
        latitude.between(center_lat - latitude_delta, center_lat + latitude_delta),
        haversine <= math.sin(angular_radius / 2) ** 2,
    )


class GeoFields(BaseModel):
    city_id: str | None = Field(default=None, min_length=1, max_length=64)
    campus_id: int | None = Field(default=None, gt=0)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)


def active_city(db, city_id):
    if city_id is None:
        return
    city = db.get(City, city_id)
    if not city or not city.is_active:
        raise HTTPException(422, 'Choose an active city')


class GeoFilter(GeoFields):
    radius_km: float | None = Field(default=None, gt=0, le=20000)

    @model_validator(mode='after')
    def validate_radius(self):
        values = (self.latitude, self.longitude, self.radius_km)
        if any(value is not None for value in values) and any(value is None for value in values):
            raise ValueError('Provide latitude, longitude and radius_km together')
        return self

    def apply(self, query, model):
        if self.city_id is not None:
            query = query.filter(model.city_id == self.city_id)
        if self.campus_id is not None:
            query = query.filter(model.campus_id == self.campus_id)
        if self.radius_km is not None:
            query = query.filter(within_km(model.latitude, model.longitude, self.latitude, self.longitude, self.radius_km))
        return query


def geo_filter(
    city_id: Annotated[str | None, Query(min_length=1, max_length=64)] = None,
    campus_id: Annotated[int | None, Query(gt=0)] = None,
    latitude: Annotated[float | None, Query(ge=-90, le=90)] = None,
    longitude: Annotated[float | None, Query(ge=-180, le=180)] = None,
    radius_km: Annotated[float | None, Query(gt=0, le=20000)] = None,
):
    if sum(value is not None for value in (latitude, longitude, radius_km)) not in (0, 3):
        raise HTTPException(422, 'Provide latitude, longitude and radius_km together')
    return GeoFilter(city_id=city_id, campus_id=campus_id, latitude=latitude, longitude=longitude, radius_km=radius_km)
