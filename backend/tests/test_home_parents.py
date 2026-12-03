"""Parents who sign up with no class code, their home children, linking, and the privacy rules around them."""
from conftest import PASSWORD, auth
from test_schools import school_a  # noqa: F401  (fixture)

import app as backend


def signup(client, email="home@test.local", **changes):
    return client.post("/api/parent/signup", json={"first_name": "Hina", "last_name": "Ali", "email": email,
                                                   "password": "Parent-123", "consent": True, **changes})


def token_of(client, email="home@test.local"):
    r = signup(client, email)
    assert r.status_code == 201, r.get_json()
    return r.get_json()["token"]


def add_home_child(client, token, first="Zoya", **changes):
    return client.post("/api/parent/children", headers=auth(token),
                       json={"child_first_name": first, "consent": True, **changes})


def link(client, token, username, password=PASSWORD):
    return client.post("/api/parent/children/link", headers=auth(token), json={"username": username, "password": password})


def my_children(client, token):
    return client.get("/api/parent/children", headers=auth(token)).get_json()["children"]


def test_parent_signs_up_adds_child_and_sees_progress(client, db):
    token = token_of(client, "Home@Test.local")
    r = add_home_child(client, token)
    assert r.status_code == 201, r.get_json()
    login = r.get_json()["child_login"]
    child = client.post("/api/login", json=login).get_json()
    assert child["user_type"] == "child"
    done = client.put("/api/progress/mark_item_complete", headers=auth(child["token"]),
                      json={"user_id": child["user_id"], "category": "abc", "item": "A"})
    assert done.status_code == 200
    seen = my_children(client, token)
    assert [c["first_name"] for c in seen] == ["Zoya"] and seen[0]["by_category"]["abc"] == 1
    assert seen[0]["school_name"] == "" and seen[0]["class_name"] == ""
    again = client.post("/api/login", json={"username": "home@test.local", "password": "Parent-123"})
    assert again.status_code == 200 and again.get_json()["user_type"] == "parent"
    assert db.users.find_one({"username": "home@test.local"})["weekly_email"] is False


def test_signup_validation(client):
    assert signup(client, consent=False).status_code == 400
    assert signup(client, password="short").status_code == 400
    assert signup(client, email="not-an-email").status_code == 400
    assert signup(client, first_name="").status_code == 400
    assert signup(client, email={"$ne": ""}).status_code == 400
    assert signup(client).status_code == 201
    assert signup(client).status_code == 409


def test_email_used_by_a_child_is_explained(client, make_user):
    make_user("family@test.local", "child")
    r = signup(client, "family@test.local")
    assert r.status_code == 409 and "another email" in r.get_json()["message"].lower()


def test_home_child_needs_consent_and_a_bad_code_is_refused(client, db):
    token = token_of(client)
    assert add_home_child(client, token, consent=False).status_code == 400
    assert add_home_child(client, token, code="NOPE-0000").status_code == 404
    assert add_home_child(client, token, first="").status_code == 400
    assert db.users.count_documents({"user_type": "child"}) == 0


def test_only_the_right_people_can_use_these(client, make_user):
    child = make_user("kid@test.local", "child")
    for token in (child["token"], "nonsense"):
        assert add_home_child(client, token).status_code == 401
        assert link(client, token, "kid@test.local").status_code == 401
        assert client.get("/api/admin/families", headers=auth(token)).status_code == 401
    parent = token_of(client)
    pair = {"parent_email": "home@test.local", "child_username": "kid@test.local"}
    assert client.get("/api/admin/families", headers=auth(parent)).status_code == 401
    assert client.post("/api/admin/families/link", headers=auth(parent), json=pair).status_code == 401
    assert client.post("/api/admin/families/unlink", headers=auth(parent), json=pair).status_code == 401


def test_one_family_can_never_see_or_change_another(client):
    one, two = token_of(client, "one@test.local"), token_of(client, "two@test.local")
    mine = add_home_child(client, one).get_json()
    assert my_children(client, two) == []
    cid = mine["_id"]
    assert client.get(f"/api/parent/children/{cid}/export", headers=auth(two)).status_code == 404
    assert client.post(f"/api/parent/children/{cid}/reset-password", headers=auth(two)).status_code == 404
    assert client.delete(f"/api/parent/children/{cid}", headers=auth(two), json={"confirm": "Zoya"}).status_code == 404
    assert client.get(f"/api/progress/summary/{cid}", headers=auth(two)).status_code == 403
    # Knowing the password is not enough once the child has a parent.
    assert link(client, two, mine["child_login"]["username"], mine["child_login"]["password"]).status_code == 403
    assert my_children(client, two) == []


def test_school_staff_and_new_teachers_do_not_see_home_children(client, db, school_a):
    token = token_of(client)
    cid = add_home_child(client, token).get_json()["_id"]
    r = client.post("/api/register", json={"first_name": "New", "last_name": "Teacher", "username": "new.t@test.local",
                                           "password": PASSWORD, "user_type": "teacher"})
    assert r.status_code == 202
    db.users.update_one({"username": "new.t@test.local"}, {"$set": {"restricted": False}, "$unset": {"pending_approval": ""}})
    teacher = client.post("/api/login", json={"username": "new.t@test.local", "password": PASSWORD}).get_json()["token"]
    for staff in (teacher, school_a["t1"], school_a["principal"]):
        ids = [p["_id"] for p in client.get("/api/progress/all_children", headers=auth(staff)).get_json()]
        assert cid not in ids
        assert client.get(f"/api/progress/summary/{cid}", headers=auth(staff)).status_code == 403
    # The one-time move into the default school leaves home children alone.
    from schools import migrate_existing_users
    migrate_existing_users(backend.db)
    assert db.users.find_one({"user_type": "child", "consent_source": "parent_home"})["school_id"] == ""


def test_link_an_existing_child(client, make_user):
    child = make_user("old.kid@test.local", "child")
    token = token_of(client)
    assert link(client, token, "old.kid@test.local", "wrong-pass").status_code == 400
    assert link(client, token, "nobody@test.local").status_code == 400
    assert link(client, token, "OLD.kid@test.local").status_code == 201
    assert link(client, token, "old.kid@test.local").status_code == 200
    assert [c["_id"] for c in my_children(client, token)] == [child["user_id"]]


def test_school_children_cannot_be_linked_with_a_password(client, school_a):
    token = token_of(client)
    login = school_a["kid1"]["login"]
    assert link(client, token, login["username"], login["password"]).status_code == 403
    assert my_children(client, token) == []


def test_linking_guesses_are_limited(client, make_user):
    make_user("old.kid@test.local", "child")
    token = token_of(client)
    codes = [link(client, token, "old.kid@test.local", "bad-guess").status_code for _ in range(12)]
    assert codes[-1] == 429


def test_school_child_is_not_given_to_an_unverified_self_signup(client, school_a):
    stranger = token_of(client, "someone@test.local")
    r = client.post("/api/school/students", headers=auth(school_a["principal"]), json={
        "class_id": school_a["class1"], "first_name": "Omar", "last_name": "K",
        "parent": {"name": "P", "email": "someone@test.local", "phone": "+92 300 1234567"}})
    assert r.status_code == 201, r.get_json()
    assert "admin" in (r.get_json().get("parent_note") or "")
    assert my_children(client, stranger) == []


def test_admin_sees_families_links_and_unlinks(client, db, school_a, admin_token):
    token = token_of(client)
    add_home_child(client, token)
    login = school_a["kid1"]["login"]
    pair = {"parent_email": "home@test.local", "child_username": login["username"]}
    data = client.get("/api/admin/families", headers=auth(admin_token)).get_json()
    home = next(p for p in data["parents"] if p["email"] == "home@test.local")
    assert home["self_signup"] and [c["name"] for c in home["children"]] == ["Zoya"]
    assert "password" not in str(data)
    assert client.post("/api/admin/families/link", headers=auth(admin_token), json=pair).status_code == 200
    assert len(my_children(client, token)) == 2
    users = db.users.count_documents({})
    assert client.post("/api/admin/families/unlink", headers=auth(admin_token), json=pair).status_code == 200
    assert len(my_children(client, token)) == 1 and db.users.count_documents({}) == users
    assert client.post("/api/admin/families/link", headers=auth(admin_token),
                       json={**pair, "parent_email": "nobody@test.local"}).status_code == 404


def test_deleting_parent_removes_home_children_but_keeps_linked_ones(client, db, make_user):
    make_user("old.kid@test.local", "child")
    token = token_of(client)
    add_home_child(client, token)
    assert link(client, token, "old.kid@test.local").status_code == 201
    r = client.delete("/api/parent/account", headers=auth(token), json={"confirm": "DELETE"})
    assert r.status_code == 200
    assert [u["username"] for u in db.users.find({"user_type": "child"})] == ["old.kid@test.local"]
    assert db.progress.count_documents({}) == 1
