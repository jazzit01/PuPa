"""Canonical synthetic account identities for test and staging seeding."""
PERSONAS = [('student', 'normal', None), ('cafe', 'partner', 'Cafe / Restaurant'),
    ('shop', 'partner', 'Shop / Store'), ('college', 'partner', 'College'),
    ('coaching', 'partner', 'Coaching Center'), ('business', 'partner', 'Other Business')]

TEST_USERNAMES = frozenset('test_' + suffix for suffix, _, _ in PERSONAS)
