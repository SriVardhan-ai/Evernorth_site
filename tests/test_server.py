import os
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

import server


class Routes(unittest.TestCase):
    def setUp(self):
        self.c = TestClient(server.app)
        server._hits.clear()

    def test_denials(self):
        for token in ["", "Basic abc", "Bearer invalid"]:
            with patch.object(server, "verify_user", return_value=None):
                self.assertEqual(
                    self.c.post(
                        "/api/chat", headers={"Authorization": token}
                    ).status_code,
                    401,
                )
                self.assertEqual(
                    self.c.get(
                        "/api/verify/summary", headers={"Authorization": token}
                    ).status_code,
                    403,
                )

    def test_public_config(self):
        with patch.dict(os.environ, SUPABASE_ANON_KEY="sb_secret_fixture"):
            self.assertEqual(self.c.get("/api/config").json()["anonKey"], "")

    def test_metrics(self):
        with patch.dict(os.environ, METRICS_TOKEN="private-test"):
            self.assertEqual(self.c.get("/api/metrics").status_code, 403)
            self.assertEqual(
                self.c.get(
                    "/api/metrics", headers={"X-Metrics-Token": "private-test"}
                ).status_code,
                200,
            )

    def test_member(self):
        headers = {"Authorization": "Bearer fixture"}
        with (
            patch.object(server, "verify_user", return_value={"id": "a"}),
            patch.object(
                server, "answer_question", return_value={"answer": "ok"}
            ) as answer,
        ):
            self.assertEqual(
                self.c.post(
                    "/api/chat", headers=headers, json={"message": "my labs"}
                ).json(),
                {"answer": "ok"},
            )
            answer.assert_called_once_with("my labs", "fixture")
            for route in ("/api/metrics", "/api/verify/summary"):
                self.assertEqual(self.c.get(route, headers=headers).status_code, 403)
                with patch.dict(os.environ, METRICS_TOKEN=""):
                    self.assertEqual(
                        self.c.get(route, headers={"X-Metrics-Token": "x"}).status_code,
                        403,
                    )
            if (server.DIST.parents[1] / "reports/latest.json").exists():
                with patch.dict(os.environ, METRICS_TOKEN="private-test"):
                    response = self.c.get(
                        "/api/verify/summary",
                        headers={"X-Metrics-Token": "private-test"},
                    )
                    self.assertIn("results", response.json())


if __name__ == "__main__":
    unittest.main()
