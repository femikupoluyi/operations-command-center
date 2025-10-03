const express = require('express');
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const WebSocket = require('ws');
const http = require('http');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 9000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Database connection
const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
});

// JWT Secret
const JWT_SECRET = process.env.JWT_SECRET || 'command-center-secret-2024';

// Create HTTP server
const server = http.createServer(app);

// WebSocket setup for real-time updates
const wss = new WebSocket.Server({ server });

// Broadcast function for WebSocket
function broadcast(data) {
    wss.clients.forEach(client => {
        if (client.readyState === WebSocket.OPEN) {
            client.send(JSON.stringify(data));
        }
    });
}

// WebSocket connection handler
wss.on('connection', (ws) => {
    console.log('New WebSocket connection');
    
    ws.on('message', (message) => {
        console.log('Received:', message);
    });
    
    ws.on('close', () => {
        console.log('WebSocket connection closed');
    });
});

// Middleware to verify JWT token
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    
    if (!token) {
        return res.status(401).json({ error: 'Access denied' });
    }
    
    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) return res.status(403).json({ error: 'Invalid token' });
        req.user = user;
        next();
    });
};

// Authentication endpoints
app.post('/api/auth/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        
        const result = await pool.query(
            'SELECT * FROM occ_command_center_users WHERE email = $1 AND is_active = true',
            [email]
        );
        
        if (result.rows.length === 0) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }
        
        const user = result.rows[0];
        const validPassword = await bcrypt.compare(password, user.password_hash);
        
        if (!validPassword) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }
        
        // Update last login
        await pool.query(
            'UPDATE occ_command_center_users SET last_login = CURRENT_TIMESTAMP WHERE id = $1',
            [user.id]
        );
        
        const token = jwt.sign(
            { id: user.id, email: user.email, role: user.role },
            JWT_SECRET,
            { expiresIn: '24h' }
        );
        
        res.json({
            token,
            user: {
                id: user.id,
                email: user.email,
                full_name: user.full_name,
                role: user.role,
                hospitals_access: user.hospitals_access
            }
        });
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ error: 'Login failed' });
    }
});

// Hospital Management
app.get('/api/hospitals', authenticateToken, async (req, res) => {
    try {
        const result = await pool.query(
            'SELECT * FROM hospitals ORDER BY name'
        );
        res.json(result.rows);
    } catch (error) {
        console.error('Error fetching hospitals:', error);
        res.status(500).json({ error: 'Failed to fetch hospitals' });
    }
});

app.post('/api/hospitals', authenticateToken, async (req, res) => {
    try {
        const { code, name, address, city, state, country, phone, email, hospital_type, bed_capacity } = req.body;
        
        const result = await pool.query(
            `INSERT INTO hospitals (code, name, address, city, state, country, phone, email, hospital_type, bed_capacity)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
            [code, name, address, city, state, country || 'Nigeria', phone, email, hospital_type, bed_capacity]
        );
        
        broadcast({ type: 'hospital_added', data: result.rows[0] });
        res.status(201).json(result.rows[0]);
    } catch (error) {
        console.error('Error adding hospital:', error);
        res.status(500).json({ error: 'Failed to add hospital' });
    }
});

// Real-time Metrics
app.get('/api/metrics/realtime/:hospitalId?', authenticateToken, async (req, res) => {
    try {
        const { hospitalId } = req.params;
        let query = `
            SELECT h.*, m.*
            FROM hospitals h
            LEFT JOIN LATERAL (
                SELECT *
                FROM occ_hospital_metrics
                WHERE hospital_id = h.id
                ORDER BY metric_timestamp DESC
                LIMIT 1
            ) m ON true
        `;
        
        const params = [];
        if (hospitalId) {
            query += ' WHERE h.id = $1::uuid';
            params.push(hospitalId);
        }
        
        const result = await pool.query(query, params);
        res.json(result.rows);
    } catch (error) {
        console.error('Error fetching real-time metrics:', error);
        res.status(500).json({ error: 'Failed to fetch metrics' });
    }
});

app.post('/api/metrics/update', authenticateToken, async (req, res) => {
    try {
        const metrics = req.body;
        
        const result = await pool.query(
            `INSERT INTO occ_hospital_metrics 
             (hospital_id, patient_inflow, current_admissions, discharges_today, bed_occupancy_rate, 
              available_beds, emergency_cases, surgery_cases, outpatient_visits, revenue_today, 
              pending_payments, staff_on_duty)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
             RETURNING *`,
            [metrics.hospital_id, metrics.patient_inflow, metrics.current_admissions, 
             metrics.discharges_today, metrics.bed_occupancy_rate, metrics.available_beds,
             metrics.emergency_cases, metrics.surgery_cases, metrics.outpatient_visits,
             metrics.revenue_today, metrics.pending_payments, metrics.staff_on_duty]
        );
        
        broadcast({ type: 'metrics_update', data: result.rows[0] });
        res.status(201).json(result.rows[0]);
    } catch (error) {
        console.error('Error updating metrics:', error);
        res.status(500).json({ error: 'Failed to update metrics' });
    }
});

// Staff KPIs
app.get('/api/kpis/staff/:hospitalId', authenticateToken, async (req, res) => {
    try {
        const { hospitalId } = req.params;
        const { date } = req.query;
        
        let query = 'SELECT * FROM occ_staff_kpis WHERE hospital_id = $1';
        const params = [hospitalId];
        
        if (date) {
            query += ' AND kpi_date = $2';
            params.push(date);
        } else {
            query += ' AND kpi_date = CURRENT_DATE';
        }
        
        const result = await pool.query(query, params);
        res.json(result.rows);
    } catch (error) {
        console.error('Error fetching staff KPIs:', error);
        res.status(500).json({ error: 'Failed to fetch KPIs' });
    }
});

// Financial Metrics
app.get('/api/metrics/financial/:hospitalId', authenticateToken, async (req, res) => {
    try {
        const { hospitalId } = req.params;
        const { startDate, endDate } = req.query;
        
        let query = 'SELECT * FROM occ_financial_metrics WHERE hospital_id = $1';
        const params = [hospitalId];
        
        if (startDate && endDate) {
            query += ' AND metric_date BETWEEN $2 AND $3';
            params.push(startDate, endDate);
        }
        
        query += ' ORDER BY metric_date DESC';
        
        const result = await pool.query(query, params);
        res.json(result.rows);
    } catch (error) {
        console.error('Error fetching financial metrics:', error);
        res.status(500).json({ error: 'Failed to fetch financial metrics' });
    }
});

app.post('/api/metrics/financial', authenticateToken, async (req, res) => {
    try {
        const metrics = req.body;
        
        const result = await pool.query(
            `INSERT INTO occ_financial_metrics 
             (hospital_id, metric_date, total_revenue, cash_revenue, insurance_revenue, 
              nhis_revenue, hmo_revenue, total_expenses, staff_costs, supply_costs, 
              operational_costs, profit_margin, outstanding_receivables)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
             RETURNING *`,
            [metrics.hospital_id, metrics.metric_date, metrics.total_revenue, 
             metrics.cash_revenue, metrics.insurance_revenue, metrics.nhis_revenue,
             metrics.hmo_revenue, metrics.total_expenses, metrics.staff_costs,
             metrics.supply_costs, metrics.operational_costs, metrics.profit_margin,
             metrics.outstanding_receivables]
        );
        
        res.status(201).json(result.rows[0]);
    } catch (error) {
        console.error('Error adding financial metrics:', error);
        res.status(500).json({ error: 'Failed to add financial metrics' });
    }
});

// Alerts Management
app.get('/api/alerts/:hospitalId?', authenticateToken, async (req, res) => {
    try {
        const { hospitalId } = req.params;
        const { status, severity } = req.query;
        
        let query = 'SELECT * FROM occ_system_alerts WHERE 1=1';
        const params = [];
        let paramCount = 0;
        
        if (hospitalId) {
            paramCount++;
            query += ` AND hospital_id = $${paramCount}`;
            params.push(hospitalId);
        }
        
        if (status) {
            paramCount++;
            query += ` AND status = $${paramCount}`;
            params.push(status);
        }
        
        if (severity) {
            paramCount++;
            query += ` AND severity = $${paramCount}`;
            params.push(severity);
        }
        
        query += ' ORDER BY created_at DESC LIMIT 100';
        
        const result = await pool.query(query, params);
        res.json(result.rows);
    } catch (error) {
        console.error('Error fetching alerts:', error);
        res.status(500).json({ error: 'Failed to fetch alerts' });
    }
});

app.post('/api/alerts', authenticateToken, async (req, res) => {
    try {
        const alert = req.body;
        
        const result = await pool.query(
            `INSERT INTO occ_system_alerts 
             (hospital_id, alert_type, severity, alert_title, alert_message, metric_value, threshold_value)
             VALUES ($1, $2, $3, $4, $5, $6, $7)
             RETURNING *`,
            [alert.hospital_id, alert.alert_type, alert.severity, alert.alert_title,
             alert.alert_message, alert.metric_value, alert.threshold_value]
        );
        
        broadcast({ type: 'new_alert', data: result.rows[0] });
        res.status(201).json(result.rows[0]);
    } catch (error) {
        console.error('Error creating alert:', error);
        res.status(500).json({ error: 'Failed to create alert' });
    }
});

app.patch('/api/alerts/:id/acknowledge', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        
        const result = await pool.query(
            `UPDATE occ_system_alerts 
             SET status = 'acknowledged', 
                 acknowledged_by = $1, 
                 acknowledged_at = CURRENT_TIMESTAMP 
             WHERE id = $2 
             RETURNING *`,
            [req.user.email, id]
        );
        
        broadcast({ type: 'alert_acknowledged', data: result.rows[0] });
        res.json(result.rows[0]);
    } catch (error) {
        console.error('Error acknowledging alert:', error);
        res.status(500).json({ error: 'Failed to acknowledge alert' });
    }
});

app.patch('/api/alerts/:id/resolve', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        
        const result = await pool.query(
            `UPDATE occ_system_alerts 
             SET status = 'resolved', 
                 resolved_at = CURRENT_TIMESTAMP 
             WHERE id = $1 
             RETURNING *`,
            [id]
        );
        
        broadcast({ type: 'alert_resolved', data: result.rows[0] });
        res.json(result.rows[0]);
    } catch (error) {
        console.error('Error resolving alert:', error);
        res.status(500).json({ error: 'Failed to resolve alert' });
    }
});

// Project Management
app.get('/api/projects/:hospitalId?', authenticateToken, async (req, res) => {
    try {
        const { hospitalId } = req.params;
        const { status, type } = req.query;
        
        let query = 'SELECT * FROM occ_projects WHERE 1=1';
        const params = [];
        let paramCount = 0;
        
        if (hospitalId) {
            paramCount++;
            query += ` AND hospital_id = $${paramCount}`;
            params.push(hospitalId);
        }
        
        if (status) {
            paramCount++;
            query += ` AND status = $${paramCount}`;
            params.push(status);
        }
        
        if (type) {
            paramCount++;
            query += ` AND project_type = $${paramCount}`;
            params.push(type);
        }
        
        query += ' ORDER BY created_at DESC';
        
        const result = await pool.query(query, params);
        res.json(result.rows);
    } catch (error) {
        console.error('Error fetching projects:', error);
        res.status(500).json({ error: 'Failed to fetch projects' });
    }
});

app.post('/api/projects', authenticateToken, async (req, res) => {
    try {
        const project = req.body;
        
        const result = await pool.query(
            `INSERT INTO occ_projects 
             (hospital_id, project_code, project_name, project_type, description, 
              status, priority, budget_allocated, start_date, target_completion, 
              project_manager, created_by)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
             RETURNING *`,
            [project.hospital_id, project.project_code, project.project_name,
             project.project_type, project.description, project.status || 'planning',
             project.priority || 'medium', project.budget_allocated, project.start_date,
             project.target_completion, project.project_manager, req.user.email]
        );
        
        broadcast({ type: 'project_created', data: result.rows[0] });
        res.status(201).json(result.rows[0]);
    } catch (error) {
        console.error('Error creating project:', error);
        res.status(500).json({ error: 'Failed to create project' });
    }
});

app.patch('/api/projects/:id', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const updates = req.body;
        
        const fields = Object.keys(updates);
        const values = Object.values(updates);
        const setClause = fields.map((field, index) => `${field} = $${index + 2}`).join(', ');
        
        const result = await pool.query(
            `UPDATE occ_projects 
             SET ${setClause}, updated_at = CURRENT_TIMESTAMP 
             WHERE id = $1 
             RETURNING *`,
            [id, ...values]
        );
        
        broadcast({ type: 'project_updated', data: result.rows[0] });
        res.json(result.rows[0]);
    } catch (error) {
        console.error('Error updating project:', error);
        res.status(500).json({ error: 'Failed to update project' });
    }
});

// Project Tasks
app.get('/api/projects/:projectId/tasks', authenticateToken, async (req, res) => {
    try {
        const { projectId } = req.params;
        
        const result = await pool.query(
            'SELECT * FROM occ_project_tasks WHERE project_id = $1 ORDER BY created_at',
            [projectId]
        );
        
        res.json(result.rows);
    } catch (error) {
        console.error('Error fetching tasks:', error);
        res.status(500).json({ error: 'Failed to fetch tasks' });
    }
});

app.post('/api/projects/:projectId/tasks', authenticateToken, async (req, res) => {
    try {
        const { projectId } = req.params;
        const task = req.body;
        
        const result = await pool.query(
            `INSERT INTO occ_project_tasks 
             (project_id, task_name, task_description, assigned_to, status, priority, due_date)
             VALUES ($1, $2, $3, $4, $5, $6, $7)
             RETURNING *`,
            [projectId, task.task_name, task.task_description, task.assigned_to,
             task.status || 'pending', task.priority || 'medium', task.due_date]
        );
        
        res.status(201).json(result.rows[0]);
    } catch (error) {
        console.error('Error creating task:', error);
        res.status(500).json({ error: 'Failed to create task' });
    }
});

// Analytics Aggregation
app.get('/api/analytics/overview', authenticateToken, async (req, res) => {
    try {
        // Get overview statistics
        const hospitals = await pool.query('SELECT COUNT(*) as total FROM hospitals WHERE status = $1', ['active']);
        
        const metrics = await pool.query(`
            SELECT 
                SUM(patient_inflow) as total_patients,
                SUM(current_admissions) as total_admissions,
                AVG(bed_occupancy_rate) as avg_occupancy,
                SUM(revenue_today) as total_revenue
            FROM occ_hospital_metrics
            WHERE DATE(metric_timestamp) = CURRENT_DATE
        `);
        
        const alerts = await pool.query(
            'SELECT COUNT(*) as active_alerts FROM occ_system_alerts WHERE status = $1',
            ['active']
        );
        
        const projects = await pool.query(
            'SELECT COUNT(*) as active_projects FROM occ_projects WHERE status = $1',
            ['in_progress']
        );
        
        res.json({
            hospitals: hospitals.rows[0].total,
            total_patients: metrics.rows[0].total_patients || 0,
            total_admissions: metrics.rows[0].total_admissions || 0,
            avg_occupancy: parseFloat(metrics.rows[0].avg_occupancy || 0).toFixed(2),
            total_revenue: metrics.rows[0].total_revenue || 0,
            active_alerts: alerts.rows[0].active_alerts,
            active_projects: projects.rows[0].active_projects
        });
    } catch (error) {
        console.error('Error fetching analytics overview:', error);
        res.status(500).json({ error: 'Failed to fetch analytics' });
    }
});

// Anomaly Detection System
app.post('/api/anomalies/check', authenticateToken, async (req, res) => {
    try {
        const { hospital_id } = req.body;
        const anomalies = [];
        
        // Check for low inventory
        const inventoryCheck = await pool.query(
            `SELECT * FROM occ_inventory_alerts 
             WHERE hospital_id = $1 AND alert_status = 'active'`,
            [hospital_id]
        );
        
        if (inventoryCheck.rows.length > 0) {
            for (const item of inventoryCheck.rows) {
                await pool.query(
                    `INSERT INTO occ_system_alerts 
                     (hospital_id, alert_type, severity, alert_title, alert_message, metric_value, threshold_value)
                     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
                    [hospital_id, 'inventory', 'high', 
                     `Low Stock: ${item.item_name}`,
                     `${item.item_name} stock is below minimum level`,
                     item.current_stock, item.minimum_stock]
                );
                anomalies.push({
                    type: 'inventory',
                    item: item.item_name,
                    current: item.current_stock,
                    minimum: item.minimum_stock
                });
            }
        }
        
        // Check for high bed occupancy
        const occupancyCheck = await pool.query(
            `SELECT bed_occupancy_rate, available_beds 
             FROM occ_hospital_metrics 
             WHERE hospital_id = $1 
             ORDER BY metric_timestamp DESC 
             LIMIT 1`,
            [hospital_id]
        );
        
        if (occupancyCheck.rows.length > 0 && occupancyCheck.rows[0].bed_occupancy_rate > 90) {
            await pool.query(
                `INSERT INTO occ_system_alerts 
                 (hospital_id, alert_type, severity, alert_title, alert_message, metric_value, threshold_value)
                 VALUES ($1, $2, $3, $4, $5, $6, $7)`,
                [hospital_id, 'capacity', 'critical', 
                 'High Bed Occupancy',
                 'Bed occupancy is above 90%, only ' + occupancyCheck.rows[0].available_beds + ' beds available',
                 occupancyCheck.rows[0].bed_occupancy_rate, 90]
            );
            anomalies.push({
                type: 'capacity',
                occupancy_rate: occupancyCheck.rows[0].bed_occupancy_rate,
                available_beds: occupancyCheck.rows[0].available_beds
            });
        }
        
        // Check for revenue gaps
        const revenueCheck = await pool.query(
            `SELECT AVG(total_revenue) as avg_revenue 
             FROM occ_financial_metrics 
             WHERE hospital_id = $1 
             AND metric_date >= CURRENT_DATE - INTERVAL '30 days'`,
            [hospital_id]
        );
        
        const todayRevenue = await pool.query(
            `SELECT total_revenue 
             FROM occ_financial_metrics 
             WHERE hospital_id = $1 AND metric_date = CURRENT_DATE`,
            [hospital_id]
        );
        
        if (revenueCheck.rows.length > 0 && todayRevenue.rows.length > 0) {
            const avgRevenue = revenueCheck.rows[0].avg_revenue;
            const currentRevenue = todayRevenue.rows[0].total_revenue;
            
            if (currentRevenue < avgRevenue * 0.7) {
                await pool.query(
                    `INSERT INTO occ_system_alerts 
                     (hospital_id, alert_type, severity, alert_title, alert_message, metric_value, threshold_value)
                     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
                    [hospital_id, 'financial', 'high', 
                     'Low Revenue Alert',
                     'Today\'s revenue is 30% below average',
                     currentRevenue, avgRevenue]
                );
                anomalies.push({
                    type: 'financial',
                    current_revenue: currentRevenue,
                    average_revenue: avgRevenue
                });
            }
        }
        
        broadcast({ type: 'anomalies_detected', data: anomalies });
        res.json({ anomalies_found: anomalies.length, details: anomalies });
    } catch (error) {
        console.error('Error checking anomalies:', error);
        res.status(500).json({ error: 'Failed to check anomalies' });
    }
});

// Dashboard Configuration
app.get('/api/dashboard/config', authenticateToken, async (req, res) => {
    try {
        const result = await pool.query(
            'SELECT * FROM occ_dashboard_configs WHERE user_id = $1 ORDER BY is_default DESC, created_at DESC',
            [req.user.id]
        );
        
        if (result.rows.length === 0) {
            // Return default configuration
            return res.json({
                dashboard_name: 'Default Dashboard',
                layout_config: JSON.stringify({
                    columns: 3,
                    rows: 4
                }),
                widgets: JSON.stringify([
                    { type: 'overview', position: { x: 0, y: 0, w: 3, h: 1 } },
                    { type: 'alerts', position: { x: 0, y: 1, w: 1, h: 1 } },
                    { type: 'occupancy', position: { x: 1, y: 1, w: 1, h: 1 } },
                    { type: 'revenue', position: { x: 2, y: 1, w: 1, h: 1 } },
                    { type: 'patient_flow', position: { x: 0, y: 2, w: 2, h: 1 } },
                    { type: 'projects', position: { x: 2, y: 2, w: 1, h: 1 } }
                ]),
                refresh_interval: 30
            });
        }
        
        res.json(result.rows[0]);
    } catch (error) {
        console.error('Error fetching dashboard config:', error);
        res.status(500).json({ error: 'Failed to fetch dashboard configuration' });
    }
});

app.post('/api/dashboard/config', authenticateToken, async (req, res) => {
    try {
        const { dashboard_name, layout_config, widgets, refresh_interval, is_default } = req.body;
        
        // If setting as default, remove default from other configs
        if (is_default) {
            await pool.query(
                'UPDATE occ_dashboard_configs SET is_default = false WHERE user_id = $1',
                [req.user.id]
            );
        }
        
        const result = await pool.query(
            `INSERT INTO occ_dashboard_configs 
             (user_id, dashboard_name, layout_config, widgets, refresh_interval, is_default)
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING *`,
            [req.user.id, dashboard_name, layout_config, widgets, refresh_interval, is_default]
        );
        
        res.status(201).json(result.rows[0]);
    } catch (error) {
        console.error('Error saving dashboard config:', error);
        res.status(500).json({ error: 'Failed to save dashboard configuration' });
    }
});

// Audit logging
app.post('/api/audit/log', authenticateToken, async (req, res) => {
    try {
        const { action, entity_type, entity_id, details } = req.body;
        const ip_address = req.ip;
        const user_agent = req.headers['user-agent'];
        
        await pool.query(
            `INSERT INTO occ_command_center_logs 
             (user_id, action, entity_type, entity_id, details, ip_address, user_agent)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [req.user.id, action, entity_type, entity_id, JSON.stringify(details), ip_address, user_agent]
        );
        
        res.status(201).json({ message: 'Audit log created' });
    } catch (error) {
        console.error('Error creating audit log:', error);
        res.status(500).json({ error: 'Failed to create audit log' });
    }
});

// Health check
app.get('/api/health', (req, res) => {
    res.json({ status: 'OK', service: 'Operations Command Center', timestamp: new Date() });
});

// Initialize database
async function initDatabase() {
    try {
        // Schema already created manually, skip automatic creation
        console.log('Using existing database schema');
        
        // Create default admin user if not exists
        const userCheck = await pool.query(
            'SELECT * FROM occ_command_center_users WHERE email = $1',
            ['admin@command.center']
        );
        
        if (userCheck.rows.length === 0) {
            const hashedPassword = await bcrypt.hash('admin123', 10);
            await pool.query(
                `INSERT INTO occ_command_center_users 
                 (username, email, password_hash, full_name, role, permissions, hospitals_access)
                 VALUES ($1, $2, $3, $4, $5, $6, $7)`,
                ['admin', 'admin@command.center', hashedPassword, 'System Administrator',
                 'super_admin', JSON.stringify(['all']), JSON.stringify(['all'])]
            );
            console.log('Default admin user created');
        }
        
        // Insert sample hospitals if none exist
        const hospitalCheck = await pool.query('SELECT COUNT(*) FROM hospitals');
        if (hospitalCheck.rows[0].count == 0) {
            await pool.query(`
                INSERT INTO hospitals (code, name, address, city, state, country, phone, email, bed_capacity)
                VALUES 
                ('HOS001', 'Central Medical Center', 'Victoria Island', 'Lagos', 'Lagos State', 'Nigeria', '+234-1234567', 'contact@central.med', 250),
                ('HOS002', 'Unity Hospital', 'Wuse District', 'Abuja', 'FCT', 'Nigeria', '+234-2345678', 'info@unity.hospital', 180),
                ('HOS003', 'Premier Healthcare', 'Trans Amadi', 'Port Harcourt', 'Rivers State', 'Nigeria', '+234-3456789', 'admin@premier.health', 200)
            `);
            console.log('Sample hospitals added');
        }
        
        // Add sample performance benchmarks
        const benchmarkCheck = await pool.query('SELECT COUNT(*) FROM occ_performance_benchmarks');
        if (benchmarkCheck.rows[0].count == 0) {
            await pool.query(`
                INSERT INTO occ_performance_benchmarks (metric_name, metric_category, target_value, warning_threshold, critical_threshold, unit, description)
                VALUES 
                ('Bed Occupancy', 'Capacity', 75, 85, 95, '%', 'Optimal bed occupancy rate'),
                ('Patient Wait Time', 'Service', 30, 45, 60, 'minutes', 'Average patient waiting time'),
                ('Revenue Collection', 'Financial', 85, 75, 60, '%', 'Revenue collection efficiency'),
                ('Staff Utilization', 'HR', 80, 70, 60, '%', 'Staff productivity rate'),
                ('Inventory Turnover', 'Supply', 12, 8, 4, 'times/year', 'Inventory turnover rate')
            `);
            console.log('Performance benchmarks added');
        }
        
        console.log('Database initialized successfully');
    } catch (error) {
        console.error('Database initialization error:', error);
    }
}

// Start server
server.listen(PORT, () => {
    console.log(`Operations Command Center running on port ${PORT}`);
    initDatabase();
});

// Periodic anomaly checking (every 5 minutes)
setInterval(async () => {
    try {
        const hospitals = await pool.query('SELECT id FROM hospitals WHERE status = $1', ['active']);
        
        for (const hospital of hospitals.rows) {
            // Simulate anomaly checking for each hospital
            const response = await fetch('http://localhost:' + PORT + '/api/anomalies/check', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': 'Bearer ' + process.env.SYSTEM_TOKEN
                },
                body: JSON.stringify({ hospital_id: hospital.id })
            });
        }
    } catch (error) {
        console.error('Periodic anomaly check error:', error);
    }
}, 5 * 60 * 1000); // 5 minutes
