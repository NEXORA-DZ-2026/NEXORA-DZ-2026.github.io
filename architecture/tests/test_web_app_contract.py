import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
HTML = (ROOT / "index.html").read_text(encoding="utf-8")
MANIFEST = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))


class WebAppCrossDeviceContract(unittest.TestCase):
    def test_viewport_is_configured_for_device_width(self):
        self.assertRegex(HTML, r'<meta[^>]+name=["\']viewport["\'][^>]+content=["\'][^"\']*width=device-width')

    def test_document_declares_arabic_rtl(self):
        self.assertRegex(HTML, r'<html[^>]+lang=["\']ar["\'][^>]+dir=["\']rtl["\']')

    def test_manifest_supports_standalone_installation(self):
        self.assertEqual(MANIFEST.get("display"), "standalone")
        self.assertEqual(MANIFEST.get("dir"), "rtl")
        self.assertEqual(MANIFEST.get("lang"), "ar")

    def test_manifest_has_any_orientation(self):
        self.assertEqual(MANIFEST.get("orientation"), "any")

    def test_responsive_media_queries_exist(self):
        self.assertRegex(HTML, r'@media\s*\(')

    def test_css_has_box_sizing_reset(self):
        self.assertRegex(HTML, r'\*\s*\{[^}]*box-sizing\s*:\s*border-box')

    def test_critical_controls_inherit_font(self):
        self.assertRegex(HTML, r'button\s*,\s*input\s*,\s*textarea\s*,\s*select\s*\{[^}]*font\s*:\s*inherit')

    def test_theme_color_is_declared(self):
        self.assertIn('name="theme-color"', HTML)


if __name__ == "__main__":
    unittest.main()
