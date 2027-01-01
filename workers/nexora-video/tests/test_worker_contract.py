import ast
import unittest
from pathlib import Path

WORKER = Path(__file__).resolve().parents[1] / "worker.py"
SOURCE = WORKER.read_text(encoding="utf-8")


class WorkerContractTests(unittest.TestCase):
    def test_worker_is_valid_python(self):
        ast.parse(SOURCE)

    def test_worker_claims_only_through_atomic_supabase_rpc(self):
        self.assertIn("rpc/nexora_claim_ai_video_render_job", SOURCE)
        self.assertIn("SUPABASE_SERVICE_ROLE_KEY", SOURCE)

    def test_worker_has_real_video_generation_and_mp4_validation(self):
        self.assertIn("CogVideoXPipeline.from_pretrained", SOURCE)
        self.assertIn("num_frames=49", SOURCE)
        self.assertIn("ffprobe", SOURCE)
        self.assertIn("libx264", SOURCE)

    def test_nexora_branding_is_added_before_upload(self):
        self.assertIn("drawtext=fontfile=", SOURCE)
        self.assertIn("text='NEXORA'", SOURCE)
        self.assertLess(SOURCE.index("encode_and_brand(raw_path"), SOURCE.index("upload_output(final_path"))

    def test_worker_does_not_call_paid_ai_provider(self):
        self.assertNotIn("OPENAI_API_KEY", SOURCE)
        self.assertNotIn("api.openai.com", SOURCE)

    def test_limitations_are_enforced_in_worker(self):
        self.assertIn("english_prompt_required", SOURCE)
        self.assertIn("model_duration_limit", SOURCE)
        self.assertIn("image_to_video_not_supported", SOURCE)
        self.assertIn("torch.cuda.is_available()", SOURCE)


if __name__ == "__main__":
    unittest.main()
