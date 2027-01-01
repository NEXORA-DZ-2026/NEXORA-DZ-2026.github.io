import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from validate_snapshot import validate_snapshot


def valid_payload():
    return {
        "campaign_id": "test-campaign",
        "platform": "instagram",
        "captured_at": "2027-01-01T00:00:00Z",
        "source": "official_api",
        "integration": {
            "verified": True,
            "connection_status": "connected",
            "external_account_id": "test-account",
            "granted_scopes": ["insights.read"],
        },
        "metrics": {
            "reach": {"status": "available", "value": 120, "source_metric": "reach"},
            "orders": {"status": "not_supported"},
        },
        "requested_action": "report_only",
    }


class SnapshotContractTests(unittest.TestCase):
    def test_valid_official_snapshot(self):
        self.assertEqual(validate_snapshot(valid_payload()), [])

    def test_unverified_integration_is_blocked(self):
        p = valid_payload()
        p["integration"]["verified"] = False
        self.assertTrue(any("verified" in e for e in validate_snapshot(p)))

    def test_no_fake_zero_for_unavailable_metric(self):
        p = valid_payload()
        p["metrics"]["orders"] = {"status": "not_supported", "value": 0}
        self.assertTrue(any("omit value" in e for e in validate_snapshot(p)))

    def test_official_metric_requires_source_name(self):
        p = valid_payload()
        p["metrics"]["reach"].pop("source_metric")
        self.assertTrue(any("source_metric" in e for e in validate_snapshot(p)))

    def test_negative_metric_blocked(self):
        p = valid_payload()
        p["metrics"]["reach"]["value"] = -1
        self.assertTrue(any("finite non-negative" in e for e in validate_snapshot(p)))

    def test_non_finite_metrics_blocked(self):
        for value in (float("nan"), float("inf"), float("-inf")):
            with self.subTest(value=value):
                p = valid_payload()
                p["metrics"]["reach"]["value"] = value
                self.assertTrue(any("finite non-negative" in e for e in validate_snapshot(p)))

    def test_timezone_naive_timestamp_blocked(self):
        p = valid_payload()
        p["captured_at"] = "2027-01-01T00:00:00"
        self.assertTrue(any("explicit timezone" in e for e in validate_snapshot(p)))

    def test_empty_campaign_id_blocked(self):
        p = valid_payload()
        p["campaign_id"] = "  "
        self.assertTrue(any("campaign_id" in e for e in validate_snapshot(p)))

    def test_official_api_requires_granted_scope(self):
        p = valid_payload()
        p["integration"]["granted_scopes"] = []
        self.assertTrue(any("at least one granted scope" in e for e in validate_snapshot(p)))

    def test_unknown_platform_blocked(self):
        p = valid_payload()
        p["platform"] = "unknown_social"
        self.assertTrue(any("unsupported platform" in e for e in validate_snapshot(p)))

    def test_paid_action_requires_owner_approval(self):
        p = valid_payload()
        p["requested_action"] = "boost"
        self.assertTrue(any("owner approval" in e for e in validate_snapshot(p)))

    def test_approved_action_passes_contract(self):
        p = valid_payload()
        p["requested_action"] = "spend"
        p["owner_approval"] = True
        self.assertEqual(validate_snapshot(p), [])

    def test_first_party_metric_requires_definition_version(self):
        p = valid_payload()
        p["source"] = "nexora_first_party"
        p["metrics"]["reach"] = {"status": "available", "value": 30}
        p.pop("event_definition_version", None)
        self.assertTrue(any("event_definition_version" in e for e in validate_snapshot(p)))

    def test_missing_metric_must_not_be_reported_as_zero(self):
        p = valid_payload()
        p["metrics"]["clicks"] = {"status": "permission_missing"}
        self.assertEqual(validate_snapshot(p), [])


if __name__ == "__main__":
    unittest.main()
