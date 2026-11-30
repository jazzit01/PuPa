from fastapi import HTTPException
from sqlalchemy.dialects.postgresql import insert as postgres_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert

from models import ProjectSquad, SquadMember
from services.policy import require_post


def insert_once(db, model, rows, key):
    insert = postgres_insert if db.get_bind().dialect.name == 'postgresql' else sqlite_insert
    return db.execute(insert(model).values(rows).on_conflict_do_nothing(index_elements=key))


def join_squad(db, post, user_id):
    insert_once(db, ProjectSquad, {'post_id': post.id}, ['post_id'])
    members = [{'post_id': post.id, 'user_id': member} for member in sorted({post.user_id, user_id})]
    insert_once(db, SquadMember, members, ['post_id', 'user_id'])
    db.commit()


def require_squad(db, user, post_id):
    if not db.get(SquadMember, (post_id, user.id)):
        raise HTTPException(404, 'Squad not found')
    return require_post(db, user, post_id)
