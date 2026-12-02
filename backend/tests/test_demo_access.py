"""The pitch link for judges: /try-classroom?demo=<code>, checked against DEMO_ACCESS_CODE."""
from conftest import backend

CODE = "kashmir-pitch-2026"


def check(client, code, ip):
    return client.post("/api/demo-access", json={"code": code}, headers={"X-Real-Ip": ip})


def test_correct_code_removes_the_time_limit(client, monkeypatch):
    monkeypatch.setenv("DEMO_ACCESS_CODE", CODE)
    r = check(client, CODE, "10.1.0.1")
    assert r.status_code == 200 and r.get_json() == {"unlimited": True}
    assert check(client, f"  {CODE}  ", "10.1.0.1").get_json() == {"unlimited": True}


def test_wrong_or_missing_code_is_refused(client, monkeypatch):
    monkeypatch.setenv("DEMO_ACCESS_CODE", CODE)
    for bad in ("", "wrong", CODE + "x", CODE.upper(), None, 12345, ["a"]):
        assert check(client, bad, "10.1.0.2").get_json() == {"unlimited": False}
    r = client.post("/api/demo-access", data="not json", headers={"X-Real-Ip": "10.1.0.2"})
    assert r.get_json() == {"unlimited": False}


def test_no_code_works_when_the_setting_is_missing_or_too_short(client, monkeypatch):
    monkeypatch.delenv("DEMO_ACCESS_CODE", raising=False)
    assert check(client, "", "10.1.0.3").get_json() == {"unlimited": False}
    assert check(client, CODE, "10.1.0.3").get_json() == {"unlimited": False}
    monkeypatch.setenv("DEMO_ACCESS_CODE", "abc")           # too easy to guess: never accepted
    assert check(client, "abc", "10.1.0.3").get_json() == {"unlimited": False}


def test_guessing_is_rate_limited(client, monkeypatch):
    monkeypatch.setenv("DEMO_ACCESS_CODE", CODE)
    codes = [check(client, f"guess-{i}", "10.1.0.4").status_code for i in range(12)]
    assert codes[:10] == [200] * 10 and codes[10:] == [429, 429]
    assert check(client, CODE, "10.1.0.4").status_code == 429      # even the right code, once limited
    assert check(client, CODE, "10.1.0.5").get_json() == {"unlimited": True}   # other visitors unaffected


def test_the_code_gives_no_account_and_ai_limits_still_apply(client, monkeypatch):
    monkeypatch.setenv("DEMO_ACCESS_CODE", CODE)
    monkeypatch.setattr(backend, "groq_client", None)
    r = check(client, CODE, "10.1.0.6")
    assert set(r.get_json()) == {"unlimited"} and "Set-Cookie" not in r.headers
    statuses = [client.get("/api/ai?question=hello", headers={"X-Real-Ip": "10.1.0.6"}).status_code for _ in range(42)]
    assert statuses[:40] == [200] * 40 and statuses[40:] == [429, 429]
