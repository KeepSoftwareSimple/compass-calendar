"""Read-only production booking shell/profile evidence, run on staging."""

import datetime as dt
import json
from http.client import HTTPException
import os
import re
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import HTTPRedirectHandler, Request, build_opener

ROOT = "https://www.compasscalendar.com"
MAX_BODY_BYTES = 512 * 1024
RETENTION_DAYS = 32


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def request(url):
    # Fixed public HTTPS GETs, no cookies, redirects, /slots or credentials.
    req = Request(url, headers={"User-Agent": "Compass-Availability-Sampler/1"})
    try:
        with build_opener(NoRedirect()).open(req, timeout=5) as response:
            body = response.read(MAX_BODY_BYTES + 1)
            return response.status, body if len(body) <= MAX_BODY_BYTES else b""
    except HTTPError as error:
        return error.code, b""
    except (URLError, TimeoutError, OSError, HTTPException):
        return None, b""


def classify_shell(status, body):
    return "ok" if status == 200 and b"/meet/index.js" in body else "probe-failed"


def classify_profile(status, body):
    if status in (404, 409, 410):
        return "coverage-gap"
    if status != 200:
        return "probe-failed"
    try:
        profile = json.loads(body)
    except (ValueError, UnicodeError):
        return "probe-failed"
    if isinstance(profile, dict):
        if profile.get("enabled") is True:
            return "ok"
        if profile.get("enabled") is False:
            return "coverage-gap"
    return "probe-failed"


def timestamp():
    return dt.datetime.now(dt.timezone.utc).isoformat(timespec="milliseconds")


def observe(fixture, get=request):
    # Dedicated QA fixture only; no URL, query or path may be configured.
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]*", fixture):
        raise ValueError("invalid dedicated booking fixture slug")
    sample = {}
    for kind, url, classify in (
        ("shell", f"{ROOT}/meet/{fixture}", classify_shell),
        ("profile", f"{ROOT}/api/booking/pages/{fixture}", classify_profile),
    ):
        start = timestamp()
        status, body = get(url)
        sample[kind] = {
            "started_at": start,
            "finished_at": timestamp(),
            "http_status": status,
            "result": classify(status, body),
        }
    return sample


def write_sample(directory, sample, today):
    # Systemd creates a private StateDirectory; retain bounded daily JSONL
    # evidence, no raw request/response content or customer information.
    path = directory / f"samples-{today.isoformat()}.jsonl"
    with path.open("a", encoding="utf-8") as stream:
        stream.write(json.dumps(sample, separators=(",", ":")) + "\n")
    cutoff = today - dt.timedelta(days=RETENTION_DAYS)
    for file in directory.glob("samples-*.jsonl"):
        match = re.fullmatch(r"samples-(\d{4}-\d{2}-\d{2})\.jsonl", file.name)
        if match:
            try:
                day = dt.date.fromisoformat(match[1])
            except ValueError:
                continue
            if day < cutoff:
                file.unlink()


if __name__ == "__main__":
    os.umask(0o077)
    write_sample(
        Path(os.environ["STATE_DIRECTORY"]),
        observe(os.environ["UPTIME_PRODUCTION_READONLY_MEET_SLUG"]),
        dt.datetime.now(dt.timezone.utc).date(),
    )
