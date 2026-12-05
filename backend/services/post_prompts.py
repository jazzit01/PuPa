from sqlalchemy import case, func, select

from models import Follow, PostAnswer, PostRating, User
from services.policy import accepted_follow_clause, visible_user_clause


def prompt_state(db, prompt, user_id):
    result = {'kind': prompt.kind, 'question': prompt.question}
    if prompt.kind == 'rate':
        average, total = db.query(func.avg(PostRating.score), func.count()).join(User, User.id == PostRating.user_id).filter(
            PostRating.post_id == prompt.post_id, visible_user_clause(user_id)).one()
        my_rating = db.get(PostRating, (prompt.post_id, user_id))
        return {**result, 'average': round(float(average), 1) if my_rating and total else None,
                'total': total, 'my_rating': my_rating.score if my_rating else None}
    own = db.get(PostAnswer, (prompt.post_id, user_id))
    followed = select(Follow.followed_id).where(Follow.follower_id == user_id, accepted_follow_clause())
    answers = db.query(PostAnswer, User).join(User, User.id == PostAnswer.user_id).filter(
        PostAnswer.post_id == prompt.post_id, visible_user_clause(user_id)).order_by(
        case((User.id == user_id, 0), (User.id.in_(followed), 1), else_=2), PostAnswer.updated_at.desc(), PostAnswer.user_id).limit(12)
    return {**result, 'my_answer': own.content if own else None,
            'answers': [{'user_id': user.id, 'username': user.username, 'content': answer.content}
                        for answer, user in answers]}
