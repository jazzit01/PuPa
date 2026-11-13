from models import User, Report
from test_auth import signup
from test_security_foundation import pair, headers


def test_reactions_preserve_legacy_praise_counts_and_privacy(api):
    client, factory, alice, bob = pair(api)
    pid = client.post('/posts/', headers=alice, json={'content': 'React to this'}).json()['id']
    assert client.post(f'/posts/{pid}/praise', headers=alice).status_code == 200
    assert client.post(f'/posts/{pid}/reaction', headers=bob, json={'reaction': 'fire'}).status_code == 200
    post = client.get(f'/posts/{pid}', headers=bob).json()
    assert post['likes_count'] == 2 and post['reaction_counts'] == {'like': 1, 'fire': 1}
    assert post['my_reaction'] == 'fire'
    client.post(f'/posts/{pid}/reaction', headers=bob, json={'reaction': 'like'})
    assert client.get(f'/posts/{pid}', headers=bob).json()['reaction_counts'] == {'like': 2}
    client.post(f'/posts/{pid}/praise', headers=bob)
    assert client.get(f'/posts/{pid}', headers=bob).json()['reaction_counts'] == {'like': 1}
    assert client.post(f'/posts/{pid}/reaction', headers=bob, json={'reaction': 'admin'}).status_code == 422
    client.put('/users/me/settings', headers=alice, json={'is_private': True})
    assert client.post(f'/posts/{pid}/reaction', headers=bob, json={'reaction': 'fire'}).status_code == 404


def test_deletion_keeps_foreign_keys_valid_and_removes_reposts_media_and_comments(api):
    client, factory, alice, bob = pair(api)
    pid = client.post('/posts/', headers=alice, json={'content': 'Original'}).json()['id']
    cid = client.post(f'/posts/{pid}/comment', headers=bob, json={'content': 'Parent'}).json()['comment_id']
    client.post(f'/posts/{pid}/comment', headers=alice, json={'content': 'Reply', 'parent_id': cid})
    client.post(f'/posts/comments/{cid}/praise', headers=alice)
    assert client.delete(f'/posts/comments/{cid}', headers=bob).status_code == 200
    comments = client.get(f'/posts/{pid}/comments', headers=alice).json()
    assert len(comments) == 1 and comments[0]['content'] == 'Reply'
    assert client.post(f'/posts/comments/{cid}/praise', headers=alice).status_code == 404
    client.post(f'/posts/{pid}/save', headers=bob)
    client.post(f'/posts/{pid}/reaction', headers=bob, json={'reaction': 'celebrate'})
    client.post(f'/posts/{pid}/shoutout', headers=bob)
    assert client.delete(f'/posts/{pid}', headers=alice).status_code == 200
    assert client.get('/posts/feed', headers=bob).json() == []
    assert client.get('/posts/saved', headers=bob).json() == []
    assert client.get(f'/posts/{pid}', headers=alice).status_code == 404
    with factory() as db:
        db.get(User, 1).role = 'admin'; db.commit()
    assert client.patch(f'/admin/api/posts/{pid}/visibility', headers=alice, json={'hidden': False, 'reason': 'Cannot undo owner removal'}).status_code == 404


def test_business_profile_roundtrip_clear_and_private_address(api):
    client, factory, alice, bob = pair(api)
    with factory() as db:
        db.get(User, 1).user_type = 'partner'; db.commit()
    payload = {'partner_details': 'Cafe · Open weekdays', 'address': 'FC Road, Pune', 'bio': 'Student offers', 'contact_details': 'Public contact: cafe@example.invalid'}
    assert client.put('/users/me', headers=alice, json=payload).status_code == 200
    for key, value in payload.items():
        assert client.get('/users/me', headers=alice).json()[key] == value
        assert client.get('/users/1', headers=bob).json()[key] == value
    offer = client.post('/community/entries', headers=alice, json={'kind': 'offer', 'title': 'Student lunch', 'body': 'Introductory offer'}).json()
    assert client.get('/community/entries?kind=offer&author_id=1', headers=bob).json()[0]['id'] == offer['id']
    assert client.get('/community/entries?kind=offer&author_id=2', headers=bob).json() == []
    client.put('/users/me/settings', headers=alice, json={'is_private': True})
    assert client.get('/users/1', headers=bob).json()['address'] is None
    assert client.get('/users/1', headers=bob).json()['contact_details'] is None
    assert client.put('/users/me', headers=bob, json={'contact_details': 'Private contact'}).status_code == 403
    assert client.put('/users/me', headers=bob, json={'address': 'Not a business'}).status_code == 403
    client.put('/users/me', headers=alice, json={'bio': '', 'address': '', 'partner_details': '', 'contact_details': ''})
    assert client.get('/users/me', headers=alice).json()['bio'] is None


def test_topics_are_dynamic_and_match_exact_hashtags(api):
    client, factory, alice, bob = pair(api)
    first = client.post('/posts/', headers=bob, json={'content': '#customcampus update'}).json()['id']
    client.post('/posts/', headers=bob, json={'content': '#customcampuslong should not match'})
    assert client.post('/users/topics/customcampus/follow', headers=alice).status_code == 200
    assert any(topic['name'] == '#customcampus' and topic['is_following'] for topic in client.get('/users/topics', headers=alice).json())
    assert [p['id'] for p in client.get('/posts/topics/customcampus', headers=alice).json()['posts']] == [first]
    assert client.post('/users/topics/bad%20topic/follow', headers=alice).status_code == 422


def test_report_is_deduplicated_and_blocked_usernames_remain_reserved(api):
    client, factory, alice, bob = pair(api)
    payload = {'target_type': 'user', 'target_id': 2, 'reason': 'Spam account'}
    first = client.post('/safety/reports', headers=alice, json=payload)
    second = client.post('/safety/reports', headers=alice, json=payload)
    assert first.json()['id'] == second.json()['id']
    client.put('/safety/blocks/2', headers=alice)
    assert client.put('/users/me', headers=alice, json={'username': 'bob'}).status_code == 400
    with factory() as db: assert db.query(Report).count() == 1


def test_hotspots_use_post_clusters_and_hidden_colleges_do_not_affect_trends(api):
    client, factory, alice, bob = pair(api)
    signup(client, username='carol', email='carol@example.com')
    carol = headers(client, 'carol')
    for auth in (alice, bob, carol):
        client.put('/users/me', headers=auth, json={'college_name': 'Pune College'})
        assert client.post('/posts/', headers=auth, json={'content': 'At the cafe', 'location_name': 'Student Cafe', 'latitude': 18.523451, 'longitude': 73.853451}).status_code == 200
    hotspots = client.get('/posts/hotspots', headers=alice).json()
    assert len(hotspots) == 1 and hotspots[0]['post_count'] == 3
    assert hotspots[0]['latitude'] == 18.52 and hotspots[0]['longitude'] == 73.85
    assert client.get('/posts/trending', headers=alice).json()['college'] == 'Pune College'
    for auth in (alice, bob, carol): client.put('/users/me/settings', headers=auth, json={'show_college_public': False})
    assert client.get('/posts/trending', headers=alice).json()['college'] == 'All Colleges'
