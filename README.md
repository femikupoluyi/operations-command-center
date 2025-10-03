# Operations Command Center - GrandPro HMSO

A real-time monitoring and management platform for multi-hospital operations, providing centralized oversight, analytics, and project management capabilities.

## Features

### 🏥 Real-time Hospital Monitoring
- Live metrics across all hospitals
- Patient flow tracking (admissions, discharges, emergency cases)
- Bed occupancy monitoring
- Staff performance KPIs
- Revenue and financial metrics

### 📊 Analytics Dashboard
- Overview statistics and trends
- Hospital performance comparison
- Patient flow analytics
- Financial analytics by revenue source
- Occupancy trends and forecasting

### 🚨 Alert Management System
- Automatic anomaly detection
- Multi-severity alerts (Critical, High, Medium, Low)
- Alert acknowledgment and resolution tracking
- Inventory alerts for low stock
- Capacity alerts for high occupancy
- Financial alerts for revenue gaps

### 📋 Project Management
- Hospital expansion and renovation tracking
- IT upgrade project management
- Task and milestone tracking
- Resource allocation management
- Budget tracking and progress monitoring

### 💰 Financial Metrics
- Revenue breakdown by source (Cash, Insurance, NHIS, HMO)
- Expense tracking (Staff, Supplies, Operations)
- Profit margin analysis
- Outstanding receivables monitoring
- Daily, weekly, and monthly financial reports

### 👥 Staff KPI Tracking
- Individual performance metrics
- Patient consultation metrics
- Attendance tracking
- Task completion rates
- Patient satisfaction scores

## Technology Stack

- **Backend**: Node.js, Express.js
- **Database**: PostgreSQL (Neon Cloud)
- **Real-time**: WebSocket
- **Authentication**: JWT
- **Frontend**: HTML5, Bootstrap 5, Chart.js
- **Data Visualization**: Chart.js

## Installation

### Prerequisites
- Node.js 16+ 
- PostgreSQL database (Neon Cloud recommended)
- npm or yarn

### Setup

1. Clone the repository:
```bash
git clone https://github.com/yourusername/operations-command-center.git
cd operations-command-center
```

2. Install dependencies:
```bash
npm install
```

3. Create a `.env` file:
```env
PORT=9002
DATABASE_URL=your_postgresql_connection_string
JWT_SECRET=your_jwt_secret
SYSTEM_TOKEN=your_system_token
```

4. Initialize the database (tables are auto-created on first run)

5. Start the server:
```bash
npm start
```

6. Access the application at `http://localhost:9002`

## Default Login Credentials

- **Email**: admin@command.center
- **Password**: admin123

## API Endpoints

### Authentication
- `POST /api/auth/login` - User login

### Hospitals
- `GET /api/hospitals` - List all hospitals
- `POST /api/hospitals` - Add new hospital

### Real-time Metrics
- `GET /api/metrics/realtime` - Get real-time metrics for all hospitals
- `GET /api/metrics/realtime/:hospitalId` - Get metrics for specific hospital
- `POST /api/metrics/update` - Update hospital metrics

### Financial Metrics
- `GET /api/metrics/financial/:hospitalId` - Get financial metrics
- `POST /api/metrics/financial` - Add financial metrics

### Staff KPIs
- `GET /api/kpis/staff/:hospitalId` - Get staff KPIs

### Alerts
- `GET /api/alerts` - List all alerts
- `POST /api/alerts` - Create new alert
- `PATCH /api/alerts/:id/acknowledge` - Acknowledge alert
- `PATCH /api/alerts/:id/resolve` - Resolve alert

### Projects
- `GET /api/projects` - List all projects
- `POST /api/projects` - Create new project
- `PATCH /api/projects/:id` - Update project
- `GET /api/projects/:projectId/tasks` - Get project tasks
- `POST /api/projects/:projectId/tasks` - Add task to project

### Analytics
- `GET /api/analytics/overview` - Get overview statistics

### Anomaly Detection
- `POST /api/anomalies/check` - Check for anomalies

## Database Schema

The system uses the following main tables:
- `hospitals` - Hospital registry (uses existing table)
- `occ_hospital_metrics` - Real-time hospital metrics
- `occ_staff_kpis` - Staff performance KPIs
- `occ_financial_metrics` - Financial metrics
- `occ_system_alerts` - System alerts and anomalies
- `occ_projects` - Project management
- `occ_project_tasks` - Project tasks
- `occ_command_center_users` - User management
- `occ_dashboard_configs` - Dashboard configurations

## WebSocket Events

The application uses WebSocket for real-time updates:
- `metrics_update` - Hospital metrics updated
- `new_alert` - New alert created
- `alert_acknowledged` - Alert acknowledged
- `alert_resolved` - Alert resolved
- `project_update` - Project status updated
- `anomalies_detected` - Anomalies detected

## Features in Detail

### Anomaly Detection
The system automatically checks for:
- Low inventory levels
- High bed occupancy (>90%)
- Revenue drops (>30% below average)
- Staff performance issues

### Dashboard Customization
Users can:
- Configure dashboard layouts
- Set refresh intervals
- Save multiple dashboard configurations
- Set default dashboards

### Performance Benchmarks
System includes pre-configured benchmarks for:
- Bed occupancy targets
- Patient wait times
- Revenue collection efficiency
- Staff utilization rates
- Inventory turnover

## Deployment

### Production Deployment

1. Set environment variables for production
2. Use PM2 or similar process manager:
```bash
pm2 start server.js --name operations-command-center
```

3. Configure reverse proxy (nginx/Apache)
4. Enable SSL/TLS certificates
5. Set up monitoring and logging

## Security Features

- JWT-based authentication
- Role-based access control (RBAC)
- Audit logging for all actions
- Encrypted sensitive data
- Session management
- Failed login attempt tracking

## External Access

The application is accessible at:
https://operations-command-center-morphvm-mkofwuzh.http.cloud.morph.so

## License

MIT

## Support

For support and questions, contact: support@grandpro-hmso.com
