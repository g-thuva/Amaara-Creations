import importlib.util
from email.message import Message
from pathlib import Path
from types import SimpleNamespace
import unittest

spec = importlib.util.spec_from_file_location('smoke_release', Path(__file__).resolve().parents[2] / 'scripts/smoke-release.py')
smoke = importlib.util.module_from_spec(spec)
spec.loader.exec_module(smoke)


class SmokeDeploymentTests(unittest.TestCase):
    def test_builder_must_work_even_when_its_html_route_loads(self):
        args = SimpleNamespace(api_origin='https://api.example.test', site_origin='https://store.example.test',
                               product_id=None, content_slug=None, authenticated=False, admin=False)
        checks = {path: expected for _, path, expected, _ in smoke.smoke_checks(args)}
        self.assertEqual((200,), checks['/api/v1/custom-builder/config'])
        self.assertEqual((200, 204), checks['/api/v1/content/pages/home?optional=true'])

    def test_compatible_policy_passes(self):
        headers = Message()
        headers['Permissions-Policy'] = 'camera=(), microphone=(), geolocation=()'
        self.assertEqual([], smoke.permissions_policy_errors(headers))

    def test_missing_duplicate_and_unsupported_policies_fail(self):
        headers = Message()
        self.assertEqual(['missing_permissions_policy'], smoke.permissions_policy_errors(headers))
        headers['Permissions-Policy'] = 'camera=()'
        headers['Permissions-Policy'] = 'browsing-topics=(), private-aggregation=()'
        self.assertEqual(['duplicate_permissions_policy', 'unsupported_permissions_feature:browsing-topics',
                          'unsupported_permissions_feature:private-aggregation'], smoke.permissions_policy_errors(headers))


if __name__ == '__main__':
    unittest.main()
