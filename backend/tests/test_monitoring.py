import sentry_sdk
from conftest import auth

import monitoring


def test_health_reports_database_and_version(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    body = r.get_json()
    assert body["status"] == "ok" and body["database"] is True
    assert body["version"] and body["time"].endswith("Z")
    assert client.head("/api/health").status_code == 200


def test_system_status_is_admin_only_and_has_no_secrets(client, admin_token, make_user, monkeypatch):
    monkeypatch.setenv("SENTRY_DSN", "https://secret-key@o1.ingest.sentry.io/1")
    monkeypatch.delenv("RESEND_API_KEY", raising=False)
    kid = make_user("kid@test.local")
    assert client.get("/api/admin/system-status", headers=auth(kid["token"])).status_code == 401
    r = client.get("/api/admin/system-status", headers=auth(admin_token))
    assert r.status_code == 200
    body = r.get_json()
    assert body["error_monitoring"] is True and body["weekly_email"] is False and body["database"] is True
    assert "secret-key" not in r.get_data(as_text=True)


def test_sentry_stays_off_without_dsn(monkeypatch):
    monkeypatch.delenv("SENTRY_DSN", raising=False)
    assert monitoring.init_sentry() is False


def test_sentry_starts_with_privacy_settings(monkeypatch):
    seen = {}
    monkeypatch.setenv("SENTRY_DSN", "https://key@o1.ingest.sentry.io/1")
    monkeypatch.setattr(sentry_sdk, "init", lambda **kw: seen.update(kw))
    assert monitoring.init_sentry() is True
    assert seen["send_default_pii"] is False and seen["include_local_variables"] is False
    assert seen["traces_sample_rate"] == 0 and seen["before_send"] is monitoring.scrub_event


def test_scrubber_removes_children_data():
    event = {
        "user": {"id": "abc", "email": "kid@x.com"},
        "request": {"url": "https://site/api/join?code=KG1-AAAA", "data": {"password": "p"},
                    "cookies": {"a": "b"}, "headers": {"Authorization": "Bearer t"}, "query_string": "code=1"},
        "exception": {"values": [{"stacktrace": {"frames": [{"function": "login", "vars": {"password": "p"}}]}}]},
        "breadcrumbs": {"values": [{"message": "login for kid@x.com with token abc", "data": {"x": 1}},
                                   {"message": "clicked tile"}]},
    }
    out = monitoring.scrub_event(event)
    assert "user" not in out
    assert out["request"] == {"url": "https://site/api/join"}
    assert "vars" not in out["exception"]["values"][0]["stacktrace"]["frames"][0]
    assert out["breadcrumbs"]["values"][0]["message"] == "[removed]"
    assert out["breadcrumbs"]["values"][1]["message"] == "clicked tile"


# ----- report_error(): nothing fails silently ---------------------------------------

class _Capture(sentry_sdk.transport.Transport):
    """Stands in for Sentry's network transport and keeps what would have been sent."""
    sent = []

    def capture_envelope(self, envelope):
        for item in envelope.items:
            if item.type == "event":
                _Capture.sent.append(item.get_event())


def _sentry_on(monkeypatch):
    _Capture.sent = []
    monkeypatch.setenv("SENTRY_DSN", "https://public@o0.ingest.sentry.io/0")
    real_init = sentry_sdk.init
    monkeypatch.setattr(sentry_sdk, "init", lambda **kw: real_init(transport=_Capture, **kw))
    assert monitoring.init_sentry() is True


def _sentry_off():
    sentry_sdk.flush()
    sentry_sdk.init(dsn=None)


def test_report_error_logs_and_reaches_sentry_scrubbed(monkeypatch, capsys):
    _sentry_on(monkeypatch)
    try:
        try:
            raise ValueError("duplicate key: { username: 'mum@example.com' }")
        except ValueError as e:
            monitoring.report_error("MongoDB insert error", e)
        sentry_sdk.flush()
    finally:
        _sentry_off()
    assert len(_Capture.sent) == 1                      # once, not doubled by the log line
    event = _Capture.sent[0]
    value = event["exception"]["values"][0]["value"]
    assert "mum@example.com" not in value and "[email]" in value
    assert event["exception"]["values"][0]["type"] == "ValueError"
    assert "user" not in event


def test_report_error_without_exception_sends_a_message(monkeypatch):
    _sentry_on(monkeypatch)
    try:
        monitoring.report_error("Azure TTS REST error 401")
        sentry_sdk.flush()
    finally:
        _sentry_off()
    assert len(_Capture.sent) == 1 and "Azure TTS REST error 401" in str(_Capture.sent[0])


def test_report_error_never_raises_and_writes_to_the_log(monkeypatch, caplog):
    monkeypatch.setattr(sentry_sdk, "capture_exception", lambda *a, **k: (_ for _ in ()).throw(RuntimeError("sentry down")))
    with caplog.at_level("ERROR", logger="smartkids"):
        monitoring.report_error("Something broke", KeyError("x"))      # must not raise
    assert any("Something broke" in r.getMessage() and "KeyError" in r.getMessage() for r in caplog.records)


def test_route_errors_are_reported_not_swallowed(client, make_user, monkeypatch):
    import app as backend
    seen = []
    monkeypatch.setattr(backend, "report_error", lambda message, exc=None: seen.append((message, exc)))
    kid = make_user("errkid@test.local")

    def boom(*a, **k):
        raise RuntimeError("database is down")

    monkeypatch.setattr(backend.db.progress, "find_one", boom)
    r = client.get("/api/progress/me", headers=auth(kid["token"]))
    assert r.status_code >= 500
    assert seen and isinstance(seen[-1][1], RuntimeError) and "database is down" in str(seen[-1][1])


def test_sentry_test_endpoint_is_admin_only(client, admin_token, make_user, monkeypatch):
    import app as backend
    seen = []
    monkeypatch.setattr(backend, "report_error", lambda message, exc=None: seen.append(message))
    kid = make_user("kid2@test.local")
    assert client.post("/api/admin/sentry-test", headers=auth(kid["token"])).status_code == 401
    assert seen == []
    r = client.post("/api/admin/sentry-test", headers=auth(admin_token))
    assert r.status_code == 200 and r.get_json()["environment"] == "local"
    assert len(seen) == 1 and "Sentry test" in seen[0]


def test_no_print_only_except_blocks_left():
    import pathlib
    import re
    backend_dir = pathlib.Path(monitoring.__file__).parent
    for name in ("app.py", "parents.py", "rewards.py", "schools.py"):
        source = (backend_dir / name).read_text(encoding="utf-8")
        assert not re.search(r"except[^\n]*:\s*\n\s*print\(", source), name
        assert not re.search(r"^\s*except\s*:", source, re.M), name


def test_sentry_really_starts_with_the_installed_sdk(monkeypatch):
    # Guards against an SDK upgrade that rejects our options (sentry-sdk 3.x did, silently).
    monkeypatch.setenv("SENTRY_DSN", "https://public@o0.ingest.sentry.io/0")
    try:
        assert monitoring.init_sentry() is True
        assert monitoring.system_status()["error_monitoring_running"] is True
    finally:
        _sentry_off()
        monitoring.SENTRY_RUNNING = False
