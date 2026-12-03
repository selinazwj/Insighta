"""Registration and public estimates: regressions for the approved UI changes."""
import os
import unittest
from datetime import datetime
from unittest.mock import AsyncMock, patch

os.environ.setdefault('DATABASE_URL', 'sqlite:////private/tmp/insighta_ui_release_test.db')
os.environ.setdefault('INSIGHTA_AUTO_SCHEMA_BOOTSTRAP', '1')
os.environ.setdefault('INSIGHTA_ENABLE_SETTLEMENT_WORKER', '0')

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from api import main
from app.models import User, Survey
from app.wallet_models import WalletLedger
from app.pricing import calculate_quote


class UIReleaseTest(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine('sqlite://', connect_args={'check_same_thread': False}, poolclass=StaticPool)
        main.Base.metadata.create_all(self.engine)
        self.db = sessionmaker(bind=self.engine)()
        main.app.dependency_overrides[main.get_db] = lambda: self.db
        self.client = TestClient(main.app)
        self.addCleanup(self.engine.dispose)
        self.addCleanup(self.db.close)
        self.addCleanup(main.app.dependency_overrides.clear)
        self.addCleanup(self.client.close)
        self.data = dict(email='new@ui-test.invalid', first_name='New', last_name='Member',
                         username='new-member', birth_year='1995', birth_month='1',
                         password='A-good-password1!', confirm='A-good-password1!',
                         verification_code='123456', role='participant')

    def register(self, data):
        with patch.object(main, 'check_rate_limit', return_value=True), \
             patch.object(main, 'verify_bot_challenge', new=AsyncMock(return_value=True)), \
             patch.object(main, '_consume_verification_code', return_value=True) as verify:
            result = self.client.post('/register', data=data, follow_redirects=False)
        return result, verify

    def test_registration_without_matching_fields_reaches_role_dashboard(self):
        for role, target in [('participant', '/dashboard'), ('researcher', '/publisher')]:
            with self.subTest(role=role):
                result, verify = self.register({**self.data, 'role': role, 'email': f'{role}@ui-test.invalid'})
                self.assertEqual(result.status_code, 303, result.text[:500])
                self.assertEqual(result.headers['location'], target)
                verify.assert_called_once()
                user = self.db.query(User).filter_by(email=f'{role}@ui-test.invalid').one()
                self.assertFalse(main._needs_identity_onboarding(user))
                self.assertFalse(user.education_level)
                self.assertTrue(main.pwd_context.verify(self.data['password'], user.password))

    def test_age_and_identity_are_still_required(self):
        for changes in [{'first_name': ''}, {'username': ''}, {'birth_month': ''},
                        {'birth_year': str(datetime.now().year)}, {'birth_month': '13'}]:
            result, verify = self.register({**self.data, **changes})
            self.assertEqual(result.status_code, 200)
            self.assertIn('id="step2"', result.text)
            self.assertEqual(self.db.query(User).count(), 0)
            verify.assert_not_called()

    def test_verification_and_bot_check_are_not_bypassed(self):
        with patch.object(main, 'check_rate_limit', return_value=True), \
             patch.object(main, 'verify_bot_challenge', new=AsyncMock(return_value=False)):
            result = self.client.post('/register', data=self.data)
        self.assertIn('anti-bot check', result.text)
        with patch.object(main, 'check_rate_limit', return_value=True), \
             patch.object(main, 'verify_bot_challenge', new=AsyncMock(return_value=True)), \
             patch.object(main, '_consume_verification_code', return_value=False):
            result = self.client.post('/register', data=self.data)
        self.assertIn('Invalid or expired verification code', result.text)
        self.assertEqual(self.db.query(User).count(), 0)

    def test_identity_onboarding_does_not_require_or_erase_matching_data(self):
        user = User(email='oauth@ui-test.invalid', password='x', education_level='Graduate',
                    state='Massachusetts', current_province='Massachusetts',
                    welcome_email_sent_at=datetime.now())
        self.db.add(user); self.db.commit()
        self.client.cookies.set('user_id', main.sign_session(user.id))
        page = self.client.get('/complete-profile?role=researcher').text
        self.assertNotIn('name="education_level"', page)
        result = self.client.post('/complete-profile', data={**self.data, 'role': 'researcher'}, follow_redirects=False)
        self.assertEqual(result.headers['location'], '/publisher')
        self.db.refresh(user)
        self.assertEqual(user.education_level, 'Graduate')
        self.assertEqual(user.state, 'Massachusetts')
        self.assertFalse(main._needs_identity_onboarding(user))

    def test_public_estimates_match_publication_without_creating_state(self):
        for kind in ['survey', 'interview', 'in_person']:
            for urgency in ['flexible', 'within_1_month', 'within_1_week']:
                params = dict(study_type=kind, per_person='25.03', target_responses='3', urgency_level=urgency)
                response = self.client.get('/api/pricing/estimate', params=params)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json(), calculate_quote(kind, 'cash', '25.03', '3', urgency))
        self.assertEqual(self.db.query(User).count(), 0)
        self.assertEqual(self.db.query(Survey).count(), 0)
        self.assertEqual(self.db.query(WalletLedger).count(), 0)
        for invalid in [{'per_person': 'NaN'}, {'target_responses': '1.5'}, {'urgency_level': 'invalid'}, {'study_type': 'niche'}]:
            self.assertEqual(self.client.get('/api/pricing/estimate', params=invalid).status_code, 400)

    def test_pricing_page_has_server_rendered_example_and_current_rates(self):
        response = self.client.get('/pricing')
        self.assertEqual(response.status_code, 200)
        self.assertIn('id="estimateTotal">$300.00', response.text)
        self.assertIn('id="publicEstimateForm"', response.text)
        self.assertIn('Original card:', response.text)
        self.assertIn('Promotional credit:', response.text)


if __name__ == '__main__':
    unittest.main()
