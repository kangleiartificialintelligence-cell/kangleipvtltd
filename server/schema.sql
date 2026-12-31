CREATE TABLE IF NOT EXISTS administrators (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('founder', 'admin')),
  password_hash TEXT NOT NULL,
  allowed_site_ids UUID[] NOT NULL DEFAULT '{}',
  permissions TEXT[] NOT NULL DEFAULT '{}',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS websites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  url TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'Pending setup' CHECK (state IN ('Pending setup', 'Connected')),
  reported_user_count INTEGER CHECK (reported_user_count IS NULL OR reported_user_count >= 0),
  reported_user_count_updated_at TIMESTAMPTZ,
  reported_user_count_updated_by UUID REFERENCES administrators(id) ON DELETE SET NULL,
  created_by UUID NOT NULL REFERENCES administrators(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE websites ADD COLUMN IF NOT EXISTS reported_user_count INTEGER CHECK (reported_user_count IS NULL OR reported_user_count >= 0);
ALTER TABLE websites ADD COLUMN IF NOT EXISTS reported_user_count_updated_at TIMESTAMPTZ;
ALTER TABLE websites ADD COLUMN IF NOT EXISTS reported_user_count_updated_by UUID REFERENCES administrators(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS platform_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  website_id UUID NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
  external_id TEXT NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  UNIQUE (website_id, external_id)
);

CREATE TABLE IF NOT EXISTS website_monthly_reports (
  website_id UUID NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
  report_month DATE NOT NULL CHECK (EXTRACT(DAY FROM report_month) = 1),
  monthly_revenue NUMERIC(14, 2) CHECK (monthly_revenue IS NULL OR monthly_revenue >= 0),
  monthly_investment NUMERIC(14, 2) CHECK (monthly_investment IS NULL OR monthly_investment >= 0),
  monthly_transactions INTEGER CHECK (monthly_transactions IS NULL OR monthly_transactions >= 0),
  currency TEXT NOT NULL DEFAULT 'INR' CHECK (currency IN ('INR', 'USD', 'EUR', 'GBP')),
  monthly_registrations INTEGER CHECK (monthly_registrations IS NULL OR monthly_registrations >= 0),
  updated_by UUID REFERENCES administrators(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (website_id, report_month)
);

ALTER TABLE website_monthly_reports ADD COLUMN IF NOT EXISTS monthly_investment NUMERIC(14, 2) CHECK (monthly_investment IS NULL OR monthly_investment >= 0);
ALTER TABLE website_monthly_reports ADD COLUMN IF NOT EXISTS monthly_transactions INTEGER CHECK (monthly_transactions IS NULL OR monthly_transactions >= 0);

CREATE TABLE IF NOT EXISTS website_monthly_report_history (
  id BIGSERIAL PRIMARY KEY,
  website_id UUID NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
  report_month DATE NOT NULL,
  previous_revenue NUMERIC(14, 2),
  new_revenue NUMERIC(14, 2),
  previous_investment NUMERIC(14, 2),
  new_investment NUMERIC(14, 2),
  previous_transactions INTEGER,
  new_transactions INTEGER,
  previous_currency TEXT,
  new_currency TEXT,
  previous_registrations INTEGER,
  new_registrations INTEGER,
  changed_by UUID REFERENCES administrators(id) ON DELETE SET NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE website_monthly_report_history ADD COLUMN IF NOT EXISTS previous_investment NUMERIC(14, 2);
ALTER TABLE website_monthly_report_history ADD COLUMN IF NOT EXISTS new_investment NUMERIC(14, 2);
ALTER TABLE website_monthly_report_history ADD COLUMN IF NOT EXISTS previous_transactions INTEGER;
ALTER TABLE website_monthly_report_history ADD COLUMN IF NOT EXISTS new_transactions INTEGER;

CREATE TABLE IF NOT EXISTS login_activity (
  id BIGSERIAL PRIMARY KEY,
  administrator_id UUID REFERENCES administrators(id) ON DELETE SET NULL,
  email TEXT NOT NULL,
  succeeded BOOLEAN NOT NULL,
  ip_address INET,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS workspace_customizations (
  administrator_id UUID NOT NULL REFERENCES administrators(id) ON DELETE CASCADE,
  workspace_key TEXT NOT NULL,
  config JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (administrator_id, workspace_key)
);

CREATE TABLE IF NOT EXISTS workspace_customization_history (
  id BIGSERIAL PRIMARY KEY,
  administrator_id UUID NOT NULL REFERENCES administrators(id) ON DELETE CASCADE,
  workspace_key TEXT NOT NULL,
  config JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS custom_workspaces (
  administrator_id UUID NOT NULL REFERENCES administrators(id) ON DELETE CASCADE,
  workspace_key TEXT NOT NULL,
  name TEXT NOT NULL,
  preset TEXT NOT NULL DEFAULT 'Custom Layout',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (administrator_id, workspace_key)
);

CREATE INDEX IF NOT EXISTS platform_users_website_id_idx ON platform_users(website_id);
CREATE INDEX IF NOT EXISTS login_activity_created_at_idx ON login_activity(created_at DESC);
CREATE INDEX IF NOT EXISTS workspace_customization_history_idx ON workspace_customization_history(administrator_id, workspace_key, created_at DESC);
