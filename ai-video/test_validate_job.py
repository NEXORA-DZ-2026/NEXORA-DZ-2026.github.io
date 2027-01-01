import unittest

from validate_job import load_presets, validate_job


OWNER_ID = "owner-account-id-from-server-auth-context"


def validate(job, authenticated_user_id=OWNER_ID, owner_user_id=OWNER_ID):
    return validate_job(job, authenticated_user_id=authenticated_user_id, owner_user_id=owner_user_id)


def valid_job():
    return {
        "actor_role": "owner",
        "project_id": "nexora-demo-001",
        "idempotency_key": "video-job-0001",
        "pages": ["login", "home", "delivery"],
        "platforms": ["tiktok", "instagram_reels", "facebook_reels", "youtube_shorts"],
        "redaction": True,
        "source_mode": "authorized_nexora_browser",
    }


class VideoJobContractTests(unittest.TestCase):
    def test_all_four_profiles_exist_and_are_vertical(self):
        profiles = load_presets()["profiles"]
        self.assertEqual(
            set(profiles),
            {"tiktok", "instagram_reels", "facebook_reels", "youtube_shorts"},
        )
        for profile in profiles.values():
            self.assertEqual(profile["width"], 1080)
            self.assertEqual(profile["height"], 1920)
            self.assertEqual(profile["aspect_ratio"], "9:16")
            self.assertEqual(profile["container"], "mp4")

    def test_valid_owner_job_is_accepted(self):
        self.assertEqual(validate(valid_job()), [])

    def test_non_owner_is_rejected(self):
        job = valid_job()
        job["actor_role"] = "member"
        self.assertIn("owner authorization is required", validate(job))

    def test_secrets_are_rejected_recursively(self):
        job = valid_job()
        job["metadata"] = {"session": "must-not-be-here"}
        self.assertTrue(any("session is forbidden" in e for e in validate_job(job)))

    def test_server_authenticated_non_owner_is_rejected_even_if_payload_claims_owner(self):
        self.assertIn("authenticated user is not the platform owner", validate(valid_job(), authenticated_user_id="ordinary-member-id"))

    def test_missing_server_auth_context_fails_closed(self):
        self.assertIn("server-authenticated owner context is required", validate_job(valid_job()))

    def test_redaction_cannot_be_disabled(self):
        job = valid_job()
        job["redaction"] = False
        self.assertIn("redaction must remain enabled for capture jobs", validate_job(job))

    def test_external_source_is_rejected(self):
        job = valid_job()
        job["source_mode"] = "external_video_api"
        self.assertIn(
            "source_mode must use the authorized NEXORA browser",
            validate_job(job),
        )

    def test_unknown_platform_is_rejected(self):
        job = valid_job()
        job["platforms"] = ["some_other_app"]
        self.assertIn("platforms contains an unsupported target", validate_job(job))

    def test_non_string_platform_is_rejected(self):
        job = valid_job()
        job["platforms"] = [None]
        self.assertIn("platforms contains an unsupported target", validate_job(job))

    def test_empty_page_identifier_is_rejected(self):
        job = valid_job()
        job["pages"] = ["home", "   "]
        self.assertIn(
            "pages must be a non-empty list of page identifiers",
            validate_job(job),
        )

    def test_duplicate_platforms_are_rejected(self):
        job = valid_job()
        job["platforms"] = ["tiktok", "tiktok"]
        self.assertIn("platforms must not contain duplicates", validate_job(job))

    def test_credential_aliases_are_rejected(self):
        job = valid_job()
        job["metadata"] = {"api_key": "hidden", "sessionToken": "hidden"}
        errors = validate_job(job)
        self.assertTrue(any("api_key is forbidden" in error for error in errors))
        self.assertTrue(any("sessionToken is forbidden" in error for error in errors))

    def test_external_urls_are_rejected_recursively(self):
        job = valid_job()
        job["capture"] = {"reference": "https://example.com/login"}
        self.assertTrue(any("contains a URL or data URI" in error for error in validate_job(job)))

    def test_data_uri_is_rejected(self):
        job = valid_job()
        job["metadata"] = {"image": "data:image/png;base64,AAAA"}
        self.assertTrue(any("contains a URL or data URI" in error for error in validate_job(job)))


if __name__ == "__main__":
    unittest.main()
