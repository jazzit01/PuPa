from test_security_foundation import pair


def test_rating_is_validated_updates_in_place_and_returns_average(api):
    client, _, alice, bob = pair(api)
    response = client.post('/posts', headers=alice, json={'prompt': {'kind': 'rate', 'question': 'Campus coffee?'}})
    assert response.status_code == 200, response.text
    post = response.json()
    assert post['prompt']['kind'] == 'rate'
    path = f"/posts/{post['id']}"
    assert client.post(path + '/rate', headers=bob, json={'score': 11}).status_code == 422
    assert client.post(path + '/rate', headers=bob, json={'score': 7.5}).status_code == 422
    assert client.post(path + '/rate', headers=bob, json={'score': 7}).json()['average'] == 7
    assert client.get(path, headers=alice).json()['prompt']['average'] is None
    state = client.post(path + '/rate', headers=alice, json={'score': 9}).json()
    assert (state['my_rating'], state['average'], state['total']) == (9, 8, 2)
    state = client.post(path + '/rate', headers=bob, json={'score': 5}).json()
    assert (state['average'], state['total']) == (7, 2)
    assert client.post(path + '/answers', headers=bob, json={'content': 'Wrong widget'}).status_code == 404
    client.delete(path, headers=alice)
    assert client.post(path + '/rate', headers=bob, json={'score': 5}).status_code == 404


def test_ask_persists_one_editable_answer_per_account(api):
    client, _, alice, bob = pair(api)
    response = client.post('/posts', headers=alice, json={'content': 'Lunch plans?', 'prompt': {'kind': 'ask', 'question': 'Where should we eat?'}})
    assert response.status_code == 200, response.text
    path = f"/posts/{response.json()['id']}"
    assert client.post(path + '/answers', headers=bob, json={'content': ' '}).status_code == 422
    answer = client.post(path + '/answers', headers=bob, json={'content': '  FC Road  '})
    assert answer.json()['my_answer'] == 'FC Road'
    assert client.post(path + '/answers', headers=bob, json={'content': 'JM Road'}).json()['my_answer'] == 'JM Road'
    feed = client.get('/feed?tab=for_you', headers=alice).json()
    assert feed[0]['prompt']['answers'] == [{'user_id': 2, 'username': 'bob', 'content': 'JM Road'}]
    assert feed[0]['prompt']['my_answer'] is None


def test_duel_requires_two_options_and_reuses_single_vote(api):
    client, _, alice, bob = pair(api)
    payload = {'poll': {'options': ['Tea', 'Coffee', 'Chai'], 'question': 'Pick one', 'is_duel': True}}
    assert client.post('/posts', headers=alice, json=payload).status_code == 422
    payload['poll']['options'].pop()
    payload['prompt'] = {'kind': 'ask', 'question': 'Why?'}
    assert client.post('/posts', headers=alice, json=payload).status_code == 422
    payload.pop('prompt')
    created = client.post('/posts', headers=alice, json=payload)
    assert created.status_code == 200, created.text
    post = created.json()
    assert post['poll']['is_duel'] is True
    vote = f"/posts/{post['id']}/vote"
    state = client.post(vote, headers=bob, json={'option_index': 1}).json()
    assert state['is_duel'] and state['counts'] == [0, 1]
    assert client.post(vote, headers=bob, json={'option_index': 0}).status_code == 409
