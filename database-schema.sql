-- Operations Command Center Database Schema

-- Hospital Registry
CREATE TABLE IF NOT EXISTS hospitals (
    id SERIAL PRIMARY KEY,
    hospital_code VARCHAR(50) UNIQUE NOT NULL,
    hospital_name VARCHAR(200) NOT NULL,
    location VARCHAR(200),
    region VARCHAR(100),
    country VARCHAR(100),
    status VARCHAR(50) DEFAULT 'active',
    onboarding_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    contact_email VARCHAR(200),
    contact_phone VARCHAR(50),
    total_beds INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Real-time Metrics
CREATE TABLE IF NOT EXISTS hospital_metrics (
    id SERIAL PRIMARY KEY,
    hospital_id INTEGER REFERENCES hospitals(id) ON DELETE CASCADE,
    metric_timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    patient_inflow INTEGER DEFAULT 0,
    current_admissions INTEGER DEFAULT 0,
    discharges_today INTEGER DEFAULT 0,
    bed_occupancy_rate DECIMAL(5,2),
    available_beds INTEGER DEFAULT 0,
    emergency_cases INTEGER DEFAULT 0,
    surgery_cases INTEGER DEFAULT 0,
    outpatient_visits INTEGER DEFAULT 0,
    revenue_today DECIMAL(12,2) DEFAULT 0,
    pending_payments DECIMAL(12,2) DEFAULT 0,
    staff_on_duty INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Staff Performance KPIs
CREATE TABLE IF NOT EXISTS staff_kpis (
    id SERIAL PRIMARY KEY,
    hospital_id INTEGER REFERENCES hospitals(id) ON DELETE CASCADE,
    staff_id INTEGER,
    kpi_date DATE DEFAULT CURRENT_DATE,
    patients_attended INTEGER DEFAULT 0,
    average_consultation_time INTEGER, -- in minutes
    patient_satisfaction_score DECIMAL(3,2), -- 0-5 scale
    attendance_rate DECIMAL(5,2), -- percentage
    tasks_completed INTEGER DEFAULT 0,
    tasks_pending INTEGER DEFAULT 0,
    performance_score DECIMAL(5,2), -- overall score
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Financial Metrics
CREATE TABLE IF NOT EXISTS financial_metrics (
    id SERIAL PRIMARY KEY,
    hospital_id INTEGER REFERENCES hospitals(id) ON DELETE CASCADE,
    metric_date DATE DEFAULT CURRENT_DATE,
    total_revenue DECIMAL(12,2) DEFAULT 0,
    cash_revenue DECIMAL(12,2) DEFAULT 0,
    insurance_revenue DECIMAL(12,2) DEFAULT 0,
    nhis_revenue DECIMAL(12,2) DEFAULT 0,
    hmo_revenue DECIMAL(12,2) DEFAULT 0,
    total_expenses DECIMAL(12,2) DEFAULT 0,
    staff_costs DECIMAL(12,2) DEFAULT 0,
    supply_costs DECIMAL(12,2) DEFAULT 0,
    operational_costs DECIMAL(12,2) DEFAULT 0,
    profit_margin DECIMAL(5,2),
    outstanding_receivables DECIMAL(12,2) DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Alerts and Anomalies
CREATE TABLE IF NOT EXISTS system_alerts (
    id SERIAL PRIMARY KEY,
    hospital_id INTEGER REFERENCES hospitals(id) ON DELETE CASCADE,
    alert_type VARCHAR(100) NOT NULL,
    severity VARCHAR(50) NOT NULL, -- 'critical', 'high', 'medium', 'low'
    alert_title VARCHAR(200) NOT NULL,
    alert_message TEXT,
    metric_value VARCHAR(200),
    threshold_value VARCHAR(200),
    status VARCHAR(50) DEFAULT 'active',
    acknowledged_by VARCHAR(100),
    acknowledged_at TIMESTAMP,
    resolved_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Inventory Alerts
CREATE TABLE IF NOT EXISTS inventory_alerts (
    id SERIAL PRIMARY KEY,
    hospital_id INTEGER REFERENCES hospitals(id) ON DELETE CASCADE,
    item_name VARCHAR(200) NOT NULL,
    item_category VARCHAR(100),
    current_stock INTEGER DEFAULT 0,
    minimum_stock INTEGER DEFAULT 0,
    alert_status VARCHAR(50) DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Project Management
CREATE TABLE IF NOT EXISTS projects (
    id SERIAL PRIMARY KEY,
    hospital_id INTEGER REFERENCES hospitals(id) ON DELETE CASCADE,
    project_code VARCHAR(50) UNIQUE NOT NULL,
    project_name VARCHAR(200) NOT NULL,
    project_type VARCHAR(100), -- 'expansion', 'renovation', 'it_upgrade', 'equipment', 'other'
    description TEXT,
    status VARCHAR(50) DEFAULT 'planning', -- 'planning', 'in_progress', 'on_hold', 'completed', 'cancelled'
    priority VARCHAR(50) DEFAULT 'medium', -- 'critical', 'high', 'medium', 'low'
    budget_allocated DECIMAL(12,2) DEFAULT 0,
    budget_spent DECIMAL(12,2) DEFAULT 0,
    start_date DATE,
    target_completion DATE,
    actual_completion DATE,
    completion_percentage INTEGER DEFAULT 0,
    project_manager VARCHAR(100),
    created_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Project Tasks
CREATE TABLE IF NOT EXISTS project_tasks (
    id SERIAL PRIMARY KEY,
    project_id INTEGER REFERENCES projects(id) ON DELETE CASCADE,
    task_name VARCHAR(200) NOT NULL,
    task_description TEXT,
    assigned_to VARCHAR(100),
    status VARCHAR(50) DEFAULT 'pending',
    priority VARCHAR(50) DEFAULT 'medium',
    due_date DATE,
    completed_date TIMESTAMP,
    completion_percentage INTEGER DEFAULT 0,
    dependencies TEXT, -- JSON array of task IDs
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Project Milestones
CREATE TABLE IF NOT EXISTS project_milestones (
    id SERIAL PRIMARY KEY,
    project_id INTEGER REFERENCES projects(id) ON DELETE CASCADE,
    milestone_name VARCHAR(200) NOT NULL,
    description TEXT,
    target_date DATE,
    achieved_date DATE,
    status VARCHAR(50) DEFAULT 'pending',
    deliverables TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Resource Allocation
CREATE TABLE IF NOT EXISTS resource_allocations (
    id SERIAL PRIMARY KEY,
    project_id INTEGER REFERENCES projects(id) ON DELETE CASCADE,
    resource_type VARCHAR(100), -- 'human', 'equipment', 'material', 'financial'
    resource_name VARCHAR(200),
    quantity INTEGER DEFAULT 1,
    unit_cost DECIMAL(10,2),
    total_cost DECIMAL(12,2),
    allocation_date DATE,
    release_date DATE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Command Center Users
CREATE TABLE IF NOT EXISTS command_center_users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(100) UNIQUE NOT NULL,
    email VARCHAR(200) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(200),
    role VARCHAR(100) NOT NULL, -- 'super_admin', 'admin', 'manager', 'analyst', 'viewer'
    permissions TEXT, -- JSON array of permissions
    hospitals_access TEXT, -- JSON array of hospital IDs user can access
    last_login TIMESTAMP,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Audit Logs
CREATE TABLE IF NOT EXISTS command_center_logs (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES command_center_users(id),
    action VARCHAR(200) NOT NULL,
    entity_type VARCHAR(100),
    entity_id INTEGER,
    details TEXT,
    ip_address VARCHAR(50),
    user_agent TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Dashboard Configurations
CREATE TABLE IF NOT EXISTS dashboard_configs (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES command_center_users(id),
    dashboard_name VARCHAR(100) NOT NULL,
    layout_config TEXT, -- JSON configuration for dashboard layout
    widgets TEXT, -- JSON array of widget configurations
    refresh_interval INTEGER DEFAULT 30, -- seconds
    is_default BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Performance Benchmarks
CREATE TABLE IF NOT EXISTS performance_benchmarks (
    id SERIAL PRIMARY KEY,
    metric_name VARCHAR(100) NOT NULL,
    metric_category VARCHAR(100),
    target_value DECIMAL(12,2),
    warning_threshold DECIMAL(12,2),
    critical_threshold DECIMAL(12,2),
    unit VARCHAR(50),
    description TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for better performance
CREATE INDEX idx_hospital_metrics_hospital_id ON hospital_metrics(hospital_id);
CREATE INDEX idx_hospital_metrics_timestamp ON hospital_metrics(metric_timestamp);
CREATE INDEX idx_staff_kpis_hospital_id ON staff_kpis(hospital_id);
CREATE INDEX idx_staff_kpis_date ON staff_kpis(kpi_date);
CREATE INDEX idx_financial_metrics_hospital_id ON financial_metrics(hospital_id);
CREATE INDEX idx_financial_metrics_date ON financial_metrics(metric_date);
CREATE INDEX idx_system_alerts_hospital_id ON system_alerts(hospital_id);
CREATE INDEX idx_system_alerts_status ON system_alerts(status);
CREATE INDEX idx_projects_hospital_id ON projects(hospital_id);
CREATE INDEX idx_projects_status ON projects(status);
CREATE INDEX idx_project_tasks_project_id ON project_tasks(project_id);
CREATE INDEX idx_command_center_logs_user_id ON command_center_logs(user_id);
CREATE INDEX idx_command_center_logs_timestamp ON command_center_logs(created_at);
