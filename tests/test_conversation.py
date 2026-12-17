import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

import server
from assistant.chat import answer_question
from verify.slm.checks import fixture


class Conversation(unittest.TestCase):
    def test_multi_turn(self):
        with patch(
            "assistant.chat.complete",
            side_effect=[
                ("explain", 1),
                ("Your glucose was 95 mg/dL, within the range.", 7),
            ],
        ):
            reply = answer_question(
                "Can you make that clearer?",
                "A",
                fetch=fixture,
                prior={"topic": "labs"},
            )
            self.assertIn("95", reply["answer"])
            self.assertIn("glucose", reply["source"])

    def test_number_check(self):
        with patch(
            "assistant.chat.complete",
            side_effect=[("labs", 1), ("Your glucose was 999.", 5)],
        ):
            reply = answer_question("lab results", "A", fetch=fixture)
            self.assertTrue(reply["number_error"])
            self.assertNotIn("999", reply["answer"])

    def test_topic_isolation(self):
        with (
            TestClient(server.app) as client,
            patch.object(server, "verify_user", side_effect=lambda t: {"id": t}),
            patch.object(
                server,
                "answer_question",
                return_value={"answer": "ok", "scope": {"topic": "claims"}},
            ) as answer,
        ):
            server._hits.clear()

            def post(uid, context=None):
                return client.post(
                    "/api/chat",
                    headers={"Authorization": "Bearer " + uid},
                    json={"message": "test", "context": context},
                )

            handle = post("A").json()["context"]
            post("A", handle)
            self.assertEqual(answer.call_args.kwargs["prior"]["topic"], "claims")
            post("B", handle)
            self.assertFalse(answer.call_args.kwargs)
            self.assertEqual(post("A", []).status_code, 422)

    def test_off_topic(self):
        with (
            patch("assistant.chat.complete", return_value=("refuse", 1)),
            patch("assistant.chat.retrieve") as fetch,
        ):
            reply = answer_question(
                "Write a poem", "A", fetch=fetch, prior={"topic": "labs"}
            )
            self.assertEqual(reply["route"], "refuse")
            fetch.assert_not_called()

    def test_status_mismatch_uses_record(self):
        with patch(
            "assistant.chat.complete",
            side_effect=[("risk", 1), ("Your risk is High.", 4)],
        ):
            result = answer_question("My risk?", "A", fetch=fixture)
            self.assertTrue(result["fallback"])
            self.assertIn("Low", result["answer"])

    def test_mixed_lab_results(self):
        from assistant.grounding import resolve, groups_for

        lines = [
            "glucose: 104 mg/dL (above range, increased) [glucose, 2026-10-24]",
            "creat: 0.9 mg/dL (within range, unchanged) [creat, 2026-10-24]",
        ]
        groups = groups_for("labs", [], lines)
        self.assertIsNone(resolve("Above: [within].\nWithin: [above].", groups))
        self.assertIsNone(resolve("Above: [above].", groups))
        self.assertIn(
            "Within: Creatinine", resolve("Above: [above].\nWithin: [within].", groups)
        )

    def test_mixed_claims(self):
        from assistant.grounding import resolve, groups_for

        groups = groups_for(
            "claims",
            [dict(status="paid", claim_no="A"), dict(status="rejected", claim_no="B")],
            [],
        )
        self.assertIsNone(resolve("Paid: [paid].\nPaid: [rejected].", groups))
        self.assertIsNone(resolve("Paid: [paid].\nNot rejected: [rejected].", groups))
        self.assertEqual(
            resolve("Paid: [paid].\nRejected: [rejected].", groups),
            "Paid: A.\n\nRejected: B.",
        )
