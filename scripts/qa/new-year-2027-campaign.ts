import assert from 'node:assert/strict';
import {
  getNewYear2027CampaignStatus,
  isNewYear2027CampaignActive,
  NEW_YEAR_2027_PRO_CAMPAIGN,
} from '../../lib/billing/new-year-2027-campaign';

assert.equal(NEW_YEAR_2027_PRO_CAMPAIGN.promotionalMonthlyPrice, 4.5);
assert.equal(NEW_YEAR_2027_PRO_CAMPAIGN.regularMonthlyPrice, 9.9);
assert.equal(NEW_YEAR_2027_PRO_CAMPAIGN.promotionalCycles, 3);

// Europe/Lisbon boundaries: the promotion is inclusive through 15 January.
assert.equal(
  getNewYear2027CampaignStatus(new Date('2026-12-31T23:59:59.000Z')),
  'scheduled',
);
assert.equal(
  getNewYear2027CampaignStatus(new Date('2027-01-01T00:00:00.000Z')),
  'active',
);
assert.equal(
  getNewYear2027CampaignStatus(new Date('2027-01-15T23:59:59.000Z')),
  'active',
);
assert.equal(
  getNewYear2027CampaignStatus(new Date('2027-01-16T00:00:00.000Z')),
  'ended',
);

// Verify timezone conversion around midnight in mainland Portugal.
assert.equal(
  isNewYear2027CampaignActive(new Date('2027-01-01T00:30:00.000Z')),
  true,
);
assert.equal(
  isNewYear2027CampaignActive(new Date('2027-01-15T23:30:00.000Z')),
  false,
);

console.log('New Year 2027 campaign date-boundary checks passed.');
