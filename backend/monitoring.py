"""Error monitoring (Sentry) and the system status shown to the admin.

Sentry starts only when SENTRY_DSN is set. Events are scrubbed before they leave the server:
no request bodies, cookies, headers, query strings or user details, so children's data never
reaches Sentry.
"""
import logging
import os
import re
import sys

logging.basicConfig(level=logging.INFO, stream=sys.stdout, format="%(levelname)s %(name)s: %(message)s")
log = logging.getLogger("smartkids")

_EMAIL = re.compile(r"[\w.+-]+@[\w-]+(\.[\w-]+)+")

SECRET_WORDS = ("token", "password", "authorization", "cookie", "email", "username", "first_name", "last_name")


def scrub_event(event, hint=None):
    event.pop("user", None)
    request = event.get("request")
    if isinstance(request, dict):
        for key in ("data", "cookies", "headers", "query_string", "env"):
            request.pop(key, None)
        if isinstance(request.get("url"), str):
            request["url"] = request["url"].split("?")[0]
    # Local variables in stack frames can hold passwords or tokens.
    for exc in (event.get("exception") or {}).get("values") or []:
        # Error text can quote data (for example a database "duplicate key" error shows the login).
        if isinstance(exc.get("value"), str):
            exc["value"] = _EMAIL.sub("[email]", exc["value"])
        for frame in (exc.get("stacktrace") or {}).get("frames") or []:
            frame.pop("vars", None)
    for crumb in (event.get("breadcrumbs") or {}).get("values") or []:
        message = str(crumb.get("message") or "")
        if any(word in message.lower() for word in SECRET_WORDS):
            crumb["message"] = "[removed]"
        crumb.pop("data", None)
    for key in ("message", "logentry"):
        entry = event.get(key)
        if isinstance(entry, str):
            event[key] = _EMAIL.sub("[email]", entry)
        elif isinstance(entry, dict) and isinstance(entry.get("message"), str):
            entry["message"] = _EMAIL.sub("[email]", entry["message"])
            entry.pop("params", None)
    return event


SENTRY_RUNNING = False  # True only after sentry_sdk.init() really succeeded


def init_sentry():
    global SENTRY_RUNNING
    SENTRY_RUNNING = False
    dsn = os.getenv("SENTRY_DSN")
    if not dsn:
        return False
    try:
        import sentry_sdk
        from sentry_sdk.integrations.logging import ignore_logger
        # report_error() sends each problem to Sentry itself; without this the log line would send it twice.
        ignore_logger("smartkids")
        sentry_sdk.init(
            dsn=dsn,
            environment=os.getenv("VERCEL_ENV") or os.getenv("FLASK_ENV") or "development",
            release=(os.getenv("VERCEL_GIT_COMMIT_SHA") or "")[:12] or None,
            send_default_pii=False,
            include_local_variables=False,
            traces_sample_rate=0,
            before_send=scrub_event,
        )
        SENTRY_RUNNING = True
        return True
    except Exception as e:  # monitoring must never stop the app
        # Loud on purpose: a DSN is set but nothing will be sent (seen with sentry-sdk 3.x options).
        log.error("Sentry could not start, errors are NOT being sent: %s: %s", type(e).__name__, e)
        return False


def system_status():
    """What is switched on (no secret values, only yes/no)."""
    return {
        "error_monitoring": bool(os.getenv("SENTRY_DSN")),
        "error_monitoring_running": SENTRY_RUNNING,
        "error_monitoring_frontend": bool(os.getenv("VITE_SENTRY_DSN")),
        "weekly_email": bool(os.getenv("RESEND_API_KEY")),
        "weekly_email_schedule": bool(os.getenv("CRON_SECRET")),
        "azure_voice": bool(os.getenv("SPEECH_KEY") and os.getenv("SPEECH_REGION")),
        "environment": os.getenv("VERCEL_ENV") or "local",
        "database_name": os.getenv("MONGO_DB_NAME", "smart_tutor"),
        "version": (os.getenv("VERCEL_GIT_COMMIT_SHA") or "")[:7] or "local",
    }


def report_error(message, exc=None):
    """Log a problem to stdout (Vercel logs) and send it to Sentry when Sentry is on.

    Use this instead of print() in every `except` block, so no failure is silent.
    Never raises: error reporting must not break the request it is reporting on.
    """
    try:
        import sentry_sdk
        if exc is not None:
            log.error("%s: %s: %s", message, type(exc).__name__, exc, exc_info=exc)
            with sentry_sdk.new_scope() as scope:
                scope.set_extra("where", message)
                sentry_sdk.capture_exception(exc, scope=scope)
        else:
            log.error("%s", message)
            sentry_sdk.capture_message(message, level="error")
    except Exception:  # last line of defence
        print(f"report_error failed for: {message}")
