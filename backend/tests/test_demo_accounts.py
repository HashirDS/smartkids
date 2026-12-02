"""scripts/create_demo_accounts.py: creates a demo school, class, teacher and child through the admin API."""
import importlib.util
import os
from types import SimpleNamespace

import pytest

from conftest import auth

SCRIPT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "scripts", "create_demo_accounts.py"))
spec = importlib.util.spec_from_file_location("create_demo_accounts", SCRIPT)
demo = importlib.util.module_from_spec(spec)
spec.loader.exec_module(demo)

BASE = "http://test.local"
ADMIN = ("admin@test.local", "AdminPass123")
DEMO_PASSWORD = "demo-pass-2026"
TEACHER, PRINCIPAL = "demo.teacher@test.local", "demo.principal@test.local"


@pytest.fixture
def through_app(client, monkeypatch):
    """Send the script's HTTP calls to the Flask test app instead of the network."""
    def fake_request(method, url, headers=None, timeout=None, json=None):
        assert url.startswith(BASE)
        res = client.open(url[len(BASE):], method=method, headers=headers or {}, json=json)
        return SimpleNamespace(status_code=res.status_code, json=lambda: res.get_json())
    monkeypatch.setattr(demo.requests, "request", fake_request)


def run():
    return demo.create_demo(BASE, *ADMIN, DEMO_PASSWORD, TEACHER, PRINCIPAL)


def login(client, username, password=DEMO_PASSWORD):
    return client.post("/api/login", json={"username": username, "password": password})


def test_creates_school_class_teacher_and_child(client, db, through_app):
    result = run()
    assert result["teacher"] == TEACHER and result["principal"] == PRINCIPAL
    assert result["sample_items"] == 8 and result["class_code"]

    school = db.schools.find_one({"name": demo.SCHOOL_NAME})
    cls = db.classes.find_one({"school_id": str(school["_id"])})
    teacher = db.users.find_one({"username": TEACHER})
    child = db.users.find_one({"username": result["child"]})
    assert cls["name"] == "Demo KG1" and cls["level"] == "kg1"
    assert cls["teacher_ids"] == [str(teacher["_id"])] and str(cls["_id"]) in teacher["class_ids"]
    assert child["user_type"] == "child" and child["class_ids"] == [str(cls["_id"])]
    assert child["consent_source"] == "school"


def test_everyone_can_log_in_and_the_teacher_sees_the_child(client, through_app):
    result = run()
    for username, role in ((TEACHER, "teacher"), (PRINCIPAL, "principal"), (result["child"], "child")):
        r = login(client, username)
        assert r.status_code == 200 and r.get_json()["user_type"] == role

    teacher_token = login(client, TEACHER).get_json()["token"]
    children = client.get("/api/progress/all_children", headers=auth(teacher_token))
    assert children.status_code == 200
    assert "Ali Demo" in str(children.get_json())

    child = login(client, result["child"]).get_json()
    progress = client.get("/api/progress/me", headers=auth(child["token"])).get_json()
    assert set(demo.SAMPLE_PROGRESS["colors"]) <= set(progress["completed_items"]["colors"])
    assert set(demo.SAMPLE_PROGRESS["fruits"]) <= set(progress["completed_items"]["fruits"])


def test_running_twice_changes_nothing(db, through_app):
    run()
    counts = (db.schools.count_documents({}), db.users.count_documents({}), db.classes.count_documents({}))
    with pytest.raises(demo.Stop, match="already exists"):
        run()
    assert counts == (db.schools.count_documents({}), db.users.count_documents({}), db.classes.count_documents({}))


def test_bad_admin_login_or_short_password_stops_before_creating_anything(db, through_app):
    with pytest.raises(demo.Stop):
        demo.create_demo(BASE, ADMIN[0], "wrong-password", DEMO_PASSWORD, TEACHER, PRINCIPAL)
    with pytest.raises(demo.Stop, match="at least 8"):
        demo.create_demo(BASE, *ADMIN, "short", TEACHER, PRINCIPAL)
    assert db.schools.count_documents({"name": demo.SCHOOL_NAME}) == 0
    assert db.users.count_documents({"username": TEACHER}) == 0


def test_no_passwords_in_the_script():
    source = open(SCRIPT, encoding="utf-8").read()
    assert "getpass" in source and 'secret("ADMIN_PASSWORD"' in source
    assert "AdminPass" not in source and DEMO_PASSWORD not in source
