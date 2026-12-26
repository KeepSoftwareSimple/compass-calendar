import json
import datetime as dt
import tempfile
import unittest
from pathlib import Path

from booking_availability_sampler import (
    ROOT, observe, classify_shell, classify_profile, write_sample,
)

class ProbeTests(unittest.TestCase):
    def test_guest_shell(self):
        self.assertEqual(classify_shell(200, b'<script src="/meet/index.js">'), "ok")
        self.assertEqual(classify_shell(200, b"wrong page"), "probe-failed")
        self.assertEqual(classify_shell(503, b""), "probe-failed")
        self.assertEqual(classify_shell(None, b""), "probe-failed")

    def test_profile_distinguishes_fixture_from_failure(self):
        self.assertEqual(classify_profile(200, b'{"enabled":true}'), "ok")
        self.assertEqual(classify_profile(200, b'{"enabled":false}'), "coverage-gap")
        self.assertEqual(classify_profile(404, b""), "coverage-gap")
        self.assertEqual(classify_profile(409, b""), "coverage-gap")
        self.assertEqual(classify_profile(503, b""), "probe-failed")
        self.assertEqual(classify_profile(200, b'{"enabled":"true"}'), "probe-failed")
        self.assertEqual(classify_profile(200, b"<html>"), "probe-failed")
        self.assertEqual(classify_profile(None, b""), "probe-failed")

    def test_observe_gets_only_public_shell_and_profile(self):
        urls = []
        def request(url):
            urls.append(url)
            return (200, b'/meet/index.js' if len(urls) == 1 else b'{"enabled":true}')
        sample = observe('dedicated-fixture', request)
        self.assertEqual(urls, [
            f"{ROOT}/meet/dedicated-fixture", f"{ROOT}/api/booking/pages/dedicated-fixture",
        ])
        for key in ("shell", "profile"):
            self.assertEqual(sample[key]["result"], "ok")
            self.assertEqual(sample[key]["http_status"], 200)
            self.assertTrue(sample[key]["started_at"].endswith("+00:00"))
            self.assertTrue(sample[key]["finished_at"].endswith("+00:00"))
            self.assertLessEqual(sample[key]["started_at"], sample[key]["finished_at"])
        self.assertNotIn("enabled", json.dumps(sample))

    def test_rejects_bad_fixture_without_request(self):
        for fixture in ('', '../tyler', 'https://example.com', 'name?secret=1'):
            with self.assertRaises(ValueError):
                observe(fixture, lambda url: self.fail('unexpected request'))

    def test_retention_preserves_recent_and_unrelated_files(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)
            old = path / "samples-2026-11-01.jsonl"
            old.write_text("old")
            recent = path / "samples-2026-12-01.jsonl"
            recent.write_text("recent")
            unrelated = path / "operator-notes.txt"
            unrelated.write_text("keep")
            sample = {"shell": {"started_at": "2026-12-26T00:00:00+00:00"}}
            today = dt.date(2026, 12, 26)
            write_sample(path, sample, today)
            write_sample(path, sample, today)
            self.assertFalse(old.exists())
            self.assertTrue(recent.exists())
            self.assertTrue(unrelated.exists())
            lines = (path / "samples-2026-12-26.jsonl").read_text().splitlines()
            self.assertEqual([json.loads(line) for line in lines], [sample, sample])

if __name__ == "__main__":
    unittest.main()
