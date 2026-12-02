"""Create ready-made demo accounts for a pitch: one school, one class, one teacher, one child.

It only uses the app's own admin API (the same calls the admin screens make), so every rule the
app enforces still applies. It never talks to the database directly and deletes nothing.

Usage (PowerShell), against the live site:

    $env:ADMIN_EMAIL = "<the admin login>"
    $env:ADMIN_PASSWORD = "<the admin password>"
    $env:DEMO_PASSWORD = "<a password of 8+ characters for the demo teacher and child>"
    python scripts/create_demo_accounts.py --base-url https://smartkids-beta.vercel.app `
        --teacher-email demo.teacher@your-domain --principal-email demo.principal@your-domain

Passwords are read from the environment (or asked for), never written in this file.
Run it once: if the demo school already exists the script stops without changing anything.
"""
import argparse
import getpass
import os
import sys

import requests

SCHOOL_NAME = "AI Tutor Demo School"
CLASS_NAME = "Demo KG1"
CLASS_LEVEL = "kg1"
CHILD_FIRST, CHILD_LAST = "Ali", "Demo"
# Lesson items the demo child has already finished, so dashboards are not empty.
# The names are exactly the ones the Colours and Fruits lessons save.
SAMPLE_PROGRESS = {
    "colors": ["Red", "Orange", "Yellow", "Green", "Blue"],
    "fruits": ["Apple", "Banana", "Orange"],
}
TIMEOUT = 30


class Stop(Exception):
    """A step failed; the message says which one and why."""


def secret(name, prompt):
    value = os.getenv(name) or getpass.getpass(prompt + ": ")
    if not value:
        raise Stop(f"{name} is required.")
    return value


def call(method, base, path, token=None, **kwargs):
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    try:
        res = requests.request(method, base + path, headers=headers, timeout=TIMEOUT, **kwargs)
    except requests.RequestException as exc:
        raise Stop(f"Could not reach {base}{path}: {type(exc).__name__}") from exc
    try:
        body = res.json()
    except ValueError:
        body = {}
    if res.status_code >= 400:
        message = body.get("message") or body.get("error") if isinstance(body, dict) else None
        raise Stop(f"{method} {path} failed ({res.status_code}): {message or 'no message'}")
    return body


def create_demo(base, admin_email, admin_password, demo_password, teacher_email, principal_email):
    """Runs every step and returns the logins. Raises Stop with a clear message on any problem."""
    if len(demo_password) < 8:
        raise Stop("DEMO_PASSWORD must be at least 8 characters.")
    token = call("POST", base, "/api/login", json={"username": admin_email, "password": admin_password}).get("token")
    if not token:
        raise Stop("Admin login did not return a token.")

    schools = call("GET", base, "/api/admin/schools", token)
    if any(s.get("name") == SCHOOL_NAME for s in schools):
        raise Stop(f'"{SCHOOL_NAME}" already exists. Nothing was changed. '
                   "Use its existing logins, or reset passwords from the school screen.")

    school = call("POST", base, "/api/admin/schools", token, json={
        "name": SCHOOL_NAME, "city": "Kotli", "country": "Pakistan",
        "principal_first_name": "Demo", "principal_last_name": "Principal",
        "principal_email": principal_email, "principal_password": demo_password,
    })
    school_id = school["school_id"]

    teacher = call("POST", base, "/api/school/teachers", token, json={
        "school_id": school_id, "email": teacher_email,
        "first_name": "Demo", "last_name": "Teacher", "password": demo_password,
    })
    teacher_id = teacher["_id"]

    cls = call("POST", base, "/api/school/classes", token, json={
        "school_id": school_id, "name": CLASS_NAME, "level": CLASS_LEVEL, "teacher_ids": [teacher_id],
    })

    student = call("POST", base, "/api/school/students", token, json={
        "class_id": cls["_id"], "first_name": CHILD_FIRST, "last_name": CHILD_LAST, "password": demo_password,
    })
    child_id, child_login = student["_id"], student["login"]

    saved = 0
    for category, items in SAMPLE_PROGRESS.items():
        for item in items:
            call("PUT", base, "/api/progress/mark_item_complete", token,
                 json={"user_id": child_id, "category": category, "item": item})
            saved += 1

    return {
        "school": SCHOOL_NAME, "class": CLASS_NAME, "class_code": cls.get("code"),
        "principal": principal_email, "teacher": teacher_email,
        "child": child_login["username"], "sample_items": saved,
    }


def main():
    parser = argparse.ArgumentParser(description="Create demo school, class, teacher and child accounts.")
    parser.add_argument("--base-url", default="http://127.0.0.1:5000", help="Site address (no trailing slash)")
    parser.add_argument("--teacher-email", required=True)
    parser.add_argument("--principal-email", required=True)
    args = parser.parse_args()
    try:
        result = create_demo(
            args.base_url.rstrip("/"),
            secret("ADMIN_EMAIL", "Admin email"), secret("ADMIN_PASSWORD", "Admin password"),
            secret("DEMO_PASSWORD", "Password for the demo accounts (8+ characters)"),
            args.teacher_email.strip().lower(), args.principal_email.strip().lower(),
        )
    except Stop as problem:
        print(f"Stopped: {problem}")
        return 1
    print("Demo accounts created.")
    print(f"  School:    {result['school']}  (class {result['class']}, code {result['class_code']})")
    print(f"  Principal: {result['principal']}")
    print(f"  Teacher:   {result['teacher']}")
    print(f"  Child:     {result['child']}")
    print(f"  Sample lesson items saved for the child: {result['sample_items']}")
    print("  All three use the DEMO_PASSWORD you gave. Log in once with each before the pitch.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
