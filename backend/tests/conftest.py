"""Isolated API tests: never connect to the configured application database."""
import os
import sys
from pathlib import Path

import pytest

os.environ['DATABASE_URL'] = 'sqlite://'
os.environ['SECRET_KEY'] = 'test-only-signing-key-not-for-deployment'
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from fastapi.testclient import TestClient
from database import Base, get_db
from main import app
from models import City


@pytest.fixture
def api():
    postgres_url = os.getenv('WSON_TEST_DATABASE_URL')
    schema = None
    if postgres_url:
        from uuid import uuid4
        from sqlalchemy import text
        schema = 'wson_test_' + uuid4().hex
        base_engine = create_engine(postgres_url)
        with base_engine.begin() as connection:
            connection.execute(text(f'CREATE SCHEMA {schema}'))
        engine = base_engine.execution_options(schema_translate_map={None: schema})
    else:
        base_engine = engine = create_engine('sqlite://', connect_args={'check_same_thread': False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    factory = sessionmaker(bind=engine)
    with factory.begin() as db:
        db.add(City(id="pune", name="Pune", center_lat=18.5204, center_lng=73.8567))
    def override_db():
        with factory() as db:
            yield db
    app.dependency_overrides[get_db] = override_db
    try:
        with TestClient(app) as client:
            yield client, factory
    finally:
        app.dependency_overrides.clear()
        if schema:
            with base_engine.begin() as connection:
                connection.execute(text(f'DROP SCHEMA {schema} CASCADE'))
        base_engine.dispose()
