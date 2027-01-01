-- Equipa plan, between Pro and Enterprise. A new enum value cannot be used in
-- the transaction that creates it, so the rules live in the next migration.
alter type public.subscription_plan add value if not exists 'team' before 'enterprise';
