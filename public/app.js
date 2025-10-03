// Global variables
let authToken = localStorage.getItem('commandCenterToken');
let currentUser = null;
let ws = null;
let charts = {};
let updateInterval = null;

// API Base URL
const API_URL = window.location.hostname === 'localhost' 
    ? 'http://localhost:9002' 
    : window.location.origin;

// Initialize application
document.addEventListener('DOMContentLoaded', function() {
    if (!authToken) {
        showLoginModal();
    } else {
        initializeApp();
    }

    // Setup navigation
    document.querySelectorAll('.nav-link').forEach(link => {
        link.addEventListener('click', function(e) {
            e.preventDefault();
            switchSection(this.dataset.section);
        });
    });

    // Logout handler
    document.getElementById('logoutBtn').addEventListener('click', function() {
        logout();
    });
});

// Show login modal
function showLoginModal() {
    const loginModal = new bootstrap.Modal(document.getElementById('loginModal'));
    loginModal.show();
}

// Login function
async function login() {
    const email = document.getElementById('loginEmail').value;
    const password = document.getElementById('loginPassword').value;

    try {
        const response = await fetch(`${API_URL}/api/auth/login`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ email, password })
        });

        if (response.ok) {
            const data = await response.json();
            authToken = data.token;
            currentUser = data.user;
            localStorage.setItem('commandCenterToken', authToken);
            
            // Hide login modal
            bootstrap.Modal.getInstance(document.getElementById('loginModal')).hide();
            
            // Initialize app
            initializeApp();
        } else {
            document.getElementById('loginError').textContent = 'Invalid credentials';
            document.getElementById('loginError').style.display = 'block';
        }
    } catch (error) {
        console.error('Login error:', error);
        document.getElementById('loginError').textContent = 'Login failed. Please try again.';
        document.getElementById('loginError').style.display = 'block';
    }
}

// Logout function
function logout() {
    authToken = null;
    currentUser = null;
    localStorage.removeItem('commandCenterToken');
    if (ws) ws.close();
    if (updateInterval) clearInterval(updateInterval);
    showLoginModal();
}

// Initialize application after login
async function initializeApp() {
    // Set user name
    if (currentUser) {
        document.getElementById('userName').textContent = currentUser.full_name || currentUser.email;
    }

    // Initialize WebSocket
    initWebSocket();

    // Load initial data
    await loadDashboard();
    await loadHospitals();

    // Setup periodic updates
    updateInterval = setInterval(() => {
        updateDashboard();
        updateLastUpdateTime();
    }, 30000); // Update every 30 seconds

    // Initialize charts
    initializeCharts();
}

// Initialize WebSocket connection
function initWebSocket() {
    const wsUrl = API_URL.replace('http', 'ws');
    ws = new WebSocket(wsUrl);

    ws.onopen = () => {
        console.log('WebSocket connected');
    };

    ws.onmessage = (event) => {
        const data = JSON.parse(event.data);
        handleWebSocketMessage(data);
    };

    ws.onerror = (error) => {
        console.error('WebSocket error:', error);
    };

    ws.onclose = () => {
        console.log('WebSocket disconnected');
        // Attempt to reconnect after 5 seconds
        setTimeout(initWebSocket, 5000);
    };
}

// Handle WebSocket messages
function handleWebSocketMessage(data) {
    switch(data.type) {
        case 'metrics_update':
            updateMetricsDisplay(data.data);
            break;
        case 'new_alert':
            displayNewAlert(data.data);
            break;
        case 'project_update':
            updateProjectDisplay(data.data);
            break;
        case 'anomalies_detected':
            handleAnomalies(data.data);
            break;
    }
    updateLastUpdateTime();
}

// Switch between sections
function switchSection(section) {
    // Hide all sections
    document.querySelectorAll('.content-section').forEach(sec => {
        sec.style.display = 'none';
    });

    // Show selected section
    const sectionElement = document.getElementById(`${section}-section`);
    if (sectionElement) {
        sectionElement.style.display = 'block';
    }

    // Update active nav link
    document.querySelectorAll('.nav-link').forEach(link => {
        link.classList.remove('active');
        if (link.dataset.section === section) {
            link.classList.add('active');
        }
    });

    // Load section data
    loadSectionData(section);
}

// Load section-specific data
async function loadSectionData(section) {
    switch(section) {
        case 'dashboard':
            await loadDashboard();
            break;
        case 'hospitals':
            await loadHospitals();
            break;
        case 'metrics':
            await loadMetrics();
            break;
        case 'alerts':
            await loadAlerts();
            break;
        case 'projects':
            await loadProjects();
            break;
        case 'financial':
            await loadFinancialData();
            break;
        case 'staff-kpis':
            await loadStaffKPIs();
            break;
        case 'analytics':
            await loadAnalytics();
            break;
    }
}

// Load dashboard data
async function loadDashboard() {
    try {
        const response = await fetch(`${API_URL}/api/analytics/overview`, {
            headers: {
                'Authorization': `Bearer ${authToken}`
            }
        });

        if (response.ok) {
            const data = await response.json();
            
            // Update metric cards
            document.getElementById('totalHospitals').textContent = data.hospitals || 0;
            document.getElementById('totalPatients').textContent = data.total_patients || 0;
            document.getElementById('avgOccupancy').textContent = `${data.avg_occupancy || 0}%`;
            document.getElementById('totalRevenue').textContent = `₦${formatNumber(data.total_revenue || 0)}`;

            // Update occupancy status
            const occupancy = parseFloat(data.avg_occupancy) || 0;
            const occupancyChange = document.getElementById('occupancyChange');
            if (occupancy > 90) {
                occupancyChange.innerHTML = '<i class="bi bi-arrow-up"></i> High';
                occupancyChange.className = 'metric-change negative';
            } else if (occupancy > 70) {
                occupancyChange.innerHTML = '<i class="bi bi-arrow-right"></i> Optimal';
                occupancyChange.className = 'metric-change positive';
            } else {
                occupancyChange.innerHTML = '<i class="bi bi-arrow-down"></i> Low';
                occupancyChange.className = 'metric-change';
            }
        }

        // Load hospital grid
        await loadHospitalGrid();
        
        // Load recent alerts
        await loadRecentAlerts();

    } catch (error) {
        console.error('Error loading dashboard:', error);
    }
}

// Load hospital grid for dashboard
async function loadHospitalGrid() {
    try {
        const response = await fetch(`${API_URL}/api/metrics/realtime`, {
            headers: {
                'Authorization': `Bearer ${authToken}`
            }
        });

        if (response.ok) {
            const hospitals = await response.json();
            const gridContainer = document.getElementById('hospitalGrid');
            gridContainer.innerHTML = '';

            hospitals.forEach(hospital => {
                const card = document.createElement('div');
                card.className = 'col-md-6 mb-3';
                card.innerHTML = `
                    <div class="hospital-card">
                        <h5>${hospital.name}</h5>
                        <div class="hospital-metric">
                            <span>Patients Today</span>
                            <strong>${hospital.patient_inflow || 0}</strong>
                        </div>
                        <div class="hospital-metric">
                            <span>Bed Occupancy</span>
                            <strong>${hospital.bed_occupancy_rate || 0}%</strong>
                        </div>
                        <div class="hospital-metric">
                            <span>Available Beds</span>
                            <strong>${hospital.available_beds || hospital.bed_capacity || 0}</strong>
                        </div>
                        <div class="hospital-metric">
                            <span>Revenue Today</span>
                            <strong>₦${formatNumber(hospital.revenue_today || 0)}</strong>
                        </div>
                    </div>
                `;
                gridContainer.appendChild(card);
            });
        }
    } catch (error) {
        console.error('Error loading hospital grid:', error);
    }
}

// Load recent alerts
async function loadRecentAlerts() {
    try {
        const response = await fetch(`${API_URL}/api/alerts?status=active&limit=5`, {
            headers: {
                'Authorization': `Bearer ${authToken}`
            }
        });

        if (response.ok) {
            const alerts = await response.json();
            const alertsList = document.getElementById('alertsList');
            alertsList.innerHTML = '';

            if (alerts.length === 0) {
                alertsList.innerHTML = '<p class="text-muted">No active alerts</p>';
            } else {
                alerts.forEach(alert => {
                    const alertCard = document.createElement('div');
                    alertCard.className = `alert-card ${alert.severity}`;
                    alertCard.innerHTML = `
                        <div class="d-flex justify-content-between">
                            <strong>${alert.alert_title}</strong>
                            <span class="badge badge-${alert.severity}">${alert.severity}</span>
                        </div>
                        <small class="text-muted">${alert.alert_message}</small>
                        <div class="mt-2">
                            <button class="btn btn-sm btn-outline-success" onclick="acknowledgeAlert(${alert.id})">
                                Acknowledge
                            </button>
                        </div>
                    `;
                    alertsList.appendChild(alertCard);
                });
            }
        }
    } catch (error) {
        console.error('Error loading alerts:', error);
    }
}

// Load hospitals
async function loadHospitals() {
    try {
        const response = await fetch(`${API_URL}/api/hospitals`, {
            headers: {
                'Authorization': `Bearer ${authToken}`
            }
        });

        if (response.ok) {
            const hospitals = await response.json();
            const tableBody = document.querySelector('#hospitalsTable tbody');
            tableBody.innerHTML = '';

            hospitals.forEach(hospital => {
                const row = document.createElement('tr');
                row.innerHTML = `
                    <td>${hospital.code}</td>
                    <td>${hospital.name}</td>
                    <td>${hospital.city || '-'}</td>
                    <td>${hospital.state || '-'}</td>
                    <td>${hospital.bed_capacity || 0}</td>
                    <td><span class="badge badge-${hospital.status === 'active' ? 'active' : 'pending'}">${hospital.status}</span></td>
                    <td>
                        <button class="btn btn-sm btn-outline-info" onclick="viewHospital('${hospital.id}')">
                            <i class="bi bi-eye"></i>
                        </button>
                    </td>
                `;
                tableBody.appendChild(row);
            });

            // Initialize DataTable
            if ($.fn.DataTable.isDataTable('#hospitalsTable')) {
                $('#hospitalsTable').DataTable().destroy();
            }
            $('#hospitalsTable').DataTable({
                pageLength: 10,
                order: [[1, 'asc']]
            });

            // Populate hospital select in project form
            const hospitalSelect = document.querySelector('#addProjectForm select[name="hospital_id"]');
            hospitalSelect.innerHTML = '<option value="">Select Hospital</option>';
            hospitals.forEach(hospital => {
                hospitalSelect.innerHTML += `<option value="${hospital.id}">${hospital.name}</option>`;
            });
        }
    } catch (error) {
        console.error('Error loading hospitals:', error);
    }
}

// Add hospital
async function addHospital() {
    const form = document.getElementById('addHospitalForm');
    const formData = new FormData(form);
    const rawData = Object.fromEntries(formData);
    
    // Map form fields to database fields
    const data = {
        code: rawData.hospital_code,
        name: rawData.hospital_name,
        address: rawData.location,
        city: rawData.city || rawData.location,
        state: rawData.region,
        country: rawData.country,
        phone: rawData.contact_phone,
        email: rawData.contact_email,
        bed_capacity: parseInt(rawData.total_beds) || 0
    };

    try {
        const response = await fetch(`${API_URL}/api/hospitals`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${authToken}`
            },
            body: JSON.stringify(data)
        });

        if (response.ok) {
            bootstrap.Modal.getInstance(document.getElementById('addHospitalModal')).hide();
            form.reset();
            await loadHospitals();
            showNotification('Hospital added successfully', 'success');
        } else {
            showNotification('Failed to add hospital', 'error');
        }
    } catch (error) {
        console.error('Error adding hospital:', error);
        showNotification('Failed to add hospital', 'error');
    }
}

// Load real-time metrics
async function loadMetrics() {
    try {
        const response = await fetch(`${API_URL}/api/metrics/realtime`, {
            headers: {
                'Authorization': `Bearer ${authToken}`
            }
        });

        if (response.ok) {
            const metrics = await response.json();
            const metricsGrid = document.getElementById('metricsGrid');
            metricsGrid.innerHTML = '';

            metrics.forEach(hospital => {
                const col = document.createElement('div');
                col.className = 'col-md-4 mb-4';
                col.innerHTML = `
                    <div class="hospital-card">
                        <h5>${hospital.hospital_name}</h5>
                        <div class="row mt-3">
                            <div class="col-6">
                                <div class="metric-label">Patient Inflow</div>
                                <div class="h4 text-primary">${hospital.patient_inflow || 0}</div>
                            </div>
                            <div class="col-6">
                                <div class="metric-label">Admissions</div>
                                <div class="h4 text-info">${hospital.current_admissions || 0}</div>
                            </div>
                            <div class="col-6 mt-3">
                                <div class="metric-label">Bed Occupancy</div>
                                <div class="h4 text-warning">${hospital.bed_occupancy_rate || 0}%</div>
                            </div>
                            <div class="col-6 mt-3">
                                <div class="metric-label">Available Beds</div>
                                <div class="h4 text-success">${hospital.available_beds || 0}</div>
                            </div>
                            <div class="col-6 mt-3">
                                <div class="metric-label">Emergency Cases</div>
                                <div class="h4 text-danger">${hospital.emergency_cases || 0}</div>
                            </div>
                            <div class="col-6 mt-3">
                                <div class="metric-label">Staff on Duty</div>
                                <div class="h4">${hospital.staff_on_duty || 0}</div>
                            </div>
                        </div>
                        <div class="mt-3">
                            <small class="text-muted">Last updated: ${new Date(hospital.metric_timestamp || Date.now()).toLocaleTimeString()}</small>
                        </div>
                    </div>
                `;
                metricsGrid.appendChild(col);
            });
        }
    } catch (error) {
        console.error('Error loading metrics:', error);
    }
}

// Load alerts
async function loadAlerts() {
    try {
        const filter = document.getElementById('alertFilter').value;
        let url = `${API_URL}/api/alerts`;
        if (filter !== 'all') {
            url += `?severity=${filter}`;
        }

        const response = await fetch(url, {
            headers: {
                'Authorization': `Bearer ${authToken}`
            }
        });

        if (response.ok) {
            const alerts = await response.json();
            const tableBody = document.querySelector('#alertsTable tbody');
            tableBody.innerHTML = '';

            alerts.forEach(alert => {
                const row = document.createElement('tr');
                row.innerHTML = `
                    <td><span class="badge badge-${alert.severity}">${alert.severity}</span></td>
                    <td>${alert.hospital_id ? `Hospital ${alert.hospital_id}` : 'System'}</td>
                    <td>${alert.alert_type}</td>
                    <td>${alert.alert_title}</td>
                    <td>${alert.metric_value || '-'}</td>
                    <td>${new Date(alert.created_at).toLocaleString()}</td>
                    <td><span class="badge badge-${alert.status}">${alert.status}</span></td>
                    <td>
                        ${alert.status === 'active' ? `
                            <button class="btn btn-sm btn-outline-success" onclick="acknowledgeAlert(${alert.id})">
                                Acknowledge
                            </button>
                            <button class="btn btn-sm btn-outline-primary" onclick="resolveAlert(${alert.id})">
                                Resolve
                            </button>
                        ` : '-'}
                    </td>
                `;
                tableBody.appendChild(row);
            });

            // Initialize or reinitialize DataTable
            if ($.fn.DataTable.isDataTable('#alertsTable')) {
                $('#alertsTable').DataTable().destroy();
            }
            $('#alertsTable').DataTable({
                pageLength: 25,
                order: [[5, 'desc']]
            });
        }
    } catch (error) {
        console.error('Error loading alerts:', error);
    }
}

// Acknowledge alert
async function acknowledgeAlert(alertId) {
    try {
        const response = await fetch(`${API_URL}/api/alerts/${alertId}/acknowledge`, {
            method: 'PATCH',
            headers: {
                'Authorization': `Bearer ${authToken}`
            }
        });

        if (response.ok) {
            await loadAlerts();
            await loadRecentAlerts();
            showNotification('Alert acknowledged', 'success');
        }
    } catch (error) {
        console.error('Error acknowledging alert:', error);
    }
}

// Resolve alert
async function resolveAlert(alertId) {
    try {
        const response = await fetch(`${API_URL}/api/alerts/${alertId}/resolve`, {
            method: 'PATCH',
            headers: {
                'Authorization': `Bearer ${authToken}`
            }
        });

        if (response.ok) {
            await loadAlerts();
            await loadRecentAlerts();
            showNotification('Alert resolved', 'success');
        }
    } catch (error) {
        console.error('Error resolving alert:', error);
    }
}

// Load projects
async function loadProjects() {
    try {
        const response = await fetch(`${API_URL}/api/projects`, {
            headers: {
                'Authorization': `Bearer ${authToken}`
            }
        });

        if (response.ok) {
            const projects = await response.json();
            const projectsGrid = document.getElementById('projectsGrid');
            projectsGrid.innerHTML = '';

            projects.forEach(project => {
                const card = document.createElement('div');
                card.className = 'col-md-6 mb-4';
                card.innerHTML = `
                    <div class="project-card">
                        <div class="d-flex justify-content-between mb-2">
                            <h5>${project.project_name}</h5>
                            <span class="badge badge-${project.priority}">${project.priority}</span>
                        </div>
                        <p class="text-muted">${project.description || 'No description'}</p>
                        <div class="mb-3">
                            <small>Type: ${project.project_type}</small><br>
                            <small>Status: ${project.status}</small><br>
                            <small>Budget: ₦${formatNumber(project.budget_allocated || 0)}</small>
                        </div>
                        <div class="d-flex justify-content-between align-items-center mb-2">
                            <small>Progress</small>
                            <small>${project.completion_percentage || 0}%</small>
                        </div>
                        <div class="project-progress">
                            <div class="project-progress-bar" style="width: ${project.completion_percentage || 0}%"></div>
                        </div>
                        <div class="mt-3">
                            <button class="btn btn-sm btn-outline-info" onclick="viewProject(${project.id})">
                                View Details
                            </button>
                            <button class="btn btn-sm btn-outline-primary" onclick="updateProject(${project.id})">
                                Update
                            </button>
                        </div>
                    </div>
                `;
                projectsGrid.appendChild(card);
            });
        }
    } catch (error) {
        console.error('Error loading projects:', error);
    }
}

// Add project
async function addProject() {
    const form = document.getElementById('addProjectForm');
    const formData = new FormData(form);
    const data = Object.fromEntries(formData);

    try {
        const response = await fetch(`${API_URL}/api/projects`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${authToken}`
            },
            body: JSON.stringify(data)
        });

        if (response.ok) {
            bootstrap.Modal.getInstance(document.getElementById('addProjectModal')).hide();
            form.reset();
            await loadProjects();
            showNotification('Project created successfully', 'success');
        } else {
            showNotification('Failed to create project', 'error');
        }
    } catch (error) {
        console.error('Error creating project:', error);
        showNotification('Failed to create project', 'error');
    }
}

// Load financial data
async function loadFinancialData() {
    try {
        // Get all hospitals first
        const hospitalsResponse = await fetch(`${API_URL}/api/hospitals`, {
            headers: {
                'Authorization': `Bearer ${authToken}`
            }
        });

        if (hospitalsResponse.ok) {
            const hospitals = await hospitalsResponse.json();
            const tableBody = document.querySelector('#financialTable tbody');
            tableBody.innerHTML = '';

            // Fetch financial metrics for each hospital
            for (const hospital of hospitals) {
                const metricsResponse = await fetch(`${API_URL}/api/metrics/financial/${hospital.id}?limit=1`, {
                    headers: {
                        'Authorization': `Bearer ${authToken}`
                    }
                });

                if (metricsResponse.ok) {
                    const metrics = await metricsResponse.json();
                    if (metrics.length > 0) {
                        const metric = metrics[0];
                        const row = document.createElement('tr');
                        row.innerHTML = `
                            <td>${hospital.hospital_name}</td>
                            <td>₦${formatNumber(metric.total_revenue || 0)}</td>
                            <td>₦${formatNumber(metric.cash_revenue || 0)}</td>
                            <td>₦${formatNumber(metric.insurance_revenue || 0)}</td>
                            <td>₦${formatNumber(metric.nhis_revenue || 0)}</td>
                            <td>₦${formatNumber(metric.hmo_revenue || 0)}</td>
                            <td>₦${formatNumber(metric.total_expenses || 0)}</td>
                            <td>${metric.profit_margin || 0}%</td>
                        `;
                        tableBody.appendChild(row);
                    }
                }
            }

            // Update revenue source chart
            updateRevenueSourceChart();
        }
    } catch (error) {
        console.error('Error loading financial data:', error);
    }
}

// Load staff KPIs
async function loadStaffKPIs() {
    try {
        // Get all hospitals first
        const hospitalsResponse = await fetch(`${API_URL}/api/hospitals`, {
            headers: {
                'Authorization': `Bearer ${authToken}`
            }
        });

        if (hospitalsResponse.ok) {
            const hospitals = await hospitalsResponse.json();
            const tableBody = document.querySelector('#staffKpisTable tbody');
            tableBody.innerHTML = '';

            // Fetch KPIs for each hospital
            for (const hospital of hospitals) {
                const kpisResponse = await fetch(`${API_URL}/api/kpis/staff/${hospital.id}`, {
                    headers: {
                        'Authorization': `Bearer ${authToken}`
                    }
                });

                if (kpisResponse.ok) {
                    const kpis = await kpisResponse.json();
                    kpis.forEach(kpi => {
                        const row = document.createElement('tr');
                        row.innerHTML = `
                            <td>${hospital.hospital_name}</td>
                            <td>${kpi.staff_id}</td>
                            <td>${kpi.patients_attended}</td>
                            <td>${kpi.average_consultation_time || '-'} min</td>
                            <td>${kpi.patient_satisfaction_score || '-'}/5</td>
                            <td>${kpi.attendance_rate || '-'}%</td>
                            <td>${kpi.performance_score || '-'}%</td>
                            <td>${new Date(kpi.kpi_date).toLocaleDateString()}</td>
                        `;
                        tableBody.appendChild(row);
                    });
                }
            }

            // Initialize DataTable
            if ($.fn.DataTable.isDataTable('#staffKpisTable')) {
                $('#staffKpisTable').DataTable().destroy();
            }
            $('#staffKpisTable').DataTable({
                pageLength: 25,
                order: [[7, 'desc']]
            });
        }
    } catch (error) {
        console.error('Error loading staff KPIs:', error);
    }
}

// Load analytics
async function loadAnalytics() {
    updateOccupancyTrendChart();
    updatePatientDistributionChart();
}

// Initialize charts
function initializeCharts() {
    // Patient Flow Chart
    const patientFlowCtx = document.getElementById('patientFlowChart');
    if (patientFlowCtx) {
        charts.patientFlow = new Chart(patientFlowCtx.getContext('2d'), {
            type: 'line',
            data: {
                labels: generateTimeLabels(),
                datasets: [{
                    label: 'Patient Inflow',
                    data: generateRandomData(24, 50, 200),
                    borderColor: '#60a5fa',
                    backgroundColor: 'rgba(96, 165, 250, 0.1)',
                    tension: 0.3
                }, {
                    label: 'Admissions',
                    data: generateRandomData(24, 10, 50),
                    borderColor: '#10b981',
                    backgroundColor: 'rgba(16, 185, 129, 0.1)',
                    tension: 0.3
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        labels: {
                            color: '#e5e7eb'
                        }
                    }
                },
                scales: {
                    x: {
                        grid: {
                            color: 'rgba(75, 85, 99, 0.3)'
                        },
                        ticks: {
                            color: '#9ca3af'
                        }
                    },
                    y: {
                        grid: {
                            color: 'rgba(75, 85, 99, 0.3)'
                        },
                        ticks: {
                            color: '#9ca3af'
                        }
                    }
                }
            }
        });
    }

    // Revenue Chart
    const revenueCtx = document.getElementById('revenueChart');
    if (revenueCtx) {
        charts.revenue = new Chart(revenueCtx.getContext('2d'), {
            type: 'bar',
            data: {
                labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
                datasets: [{
                    label: 'Revenue (₦)',
                    data: generateRandomData(7, 1000000, 3000000),
                    backgroundColor: '#3b82f6'
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        labels: {
                            color: '#e5e7eb'
                        }
                    }
                },
                scales: {
                    x: {
                        grid: {
                            color: 'rgba(75, 85, 99, 0.3)'
                        },
                        ticks: {
                            color: '#9ca3af'
                        }
                    },
                    y: {
                        grid: {
                            color: 'rgba(75, 85, 99, 0.3)'
                        },
                        ticks: {
                            color: '#9ca3af',
                            callback: function(value) {
                                return '₦' + formatNumber(value);
                            }
                        }
                    }
                }
            }
        });
    }

    // Revenue Source Chart
    const revenueSourceCtx = document.getElementById('revenueSourceChart');
    if (revenueSourceCtx) {
        charts.revenueSource = new Chart(revenueSourceCtx.getContext('2d'), {
            type: 'doughnut',
            data: {
                labels: ['Cash', 'Insurance', 'NHIS', 'HMO'],
                datasets: [{
                    data: [45, 25, 20, 10],
                    backgroundColor: ['#3b82f6', '#10b981', '#f59e0b', '#ef4444']
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        labels: {
                            color: '#e5e7eb'
                        }
                    }
                }
            }
        });
    }

    // Occupancy Trend Chart
    const occupancyTrendCtx = document.getElementById('occupancyTrendChart');
    if (occupancyTrendCtx) {
        charts.occupancyTrend = new Chart(occupancyTrendCtx.getContext('2d'), {
            type: 'line',
            data: {
                labels: generateDateLabels(7),
                datasets: [{
                    label: 'Bed Occupancy (%)',
                    data: generateRandomData(7, 60, 95),
                    borderColor: '#f59e0b',
                    backgroundColor: 'rgba(245, 158, 11, 0.1)',
                    tension: 0.3
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        labels: {
                            color: '#e5e7eb'
                        }
                    }
                },
                scales: {
                    x: {
                        grid: {
                            color: 'rgba(75, 85, 99, 0.3)'
                        },
                        ticks: {
                            color: '#9ca3af'
                        }
                    },
                    y: {
                        grid: {
                            color: 'rgba(75, 85, 99, 0.3)'
                        },
                        ticks: {
                            color: '#9ca3af',
                            callback: function(value) {
                                return value + '%';
                            }
                        }
                    }
                }
            }
        });
    }

    // Patient Distribution Chart
    const patientDistCtx = document.getElementById('patientDistChart');
    if (patientDistCtx) {
        charts.patientDist = new Chart(patientDistCtx.getContext('2d'), {
            type: 'pie',
            data: {
                labels: ['Emergency', 'Outpatient', 'Inpatient', 'Surgery'],
                datasets: [{
                    data: [15, 45, 30, 10],
                    backgroundColor: ['#ef4444', '#3b82f6', '#10b981', '#f59e0b']
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        labels: {
                            color: '#e5e7eb'
                        }
                    }
                }
            }
        });
    }
}

// Update charts
function updateDashboard() {
    loadDashboard();
}

function updateRevenueSourceChart() {
    // This would fetch real data and update the chart
    if (charts.revenueSource) {
        charts.revenueSource.data.datasets[0].data = generateRandomData(4, 1000000, 5000000);
        charts.revenueSource.update();
    }
}

function updateOccupancyTrendChart() {
    if (charts.occupancyTrend) {
        charts.occupancyTrend.data.datasets[0].data = generateRandomData(7, 60, 95);
        charts.occupancyTrend.update();
    }
}

function updatePatientDistributionChart() {
    if (charts.patientDist) {
        const newData = generateRandomData(4, 10, 50);
        charts.patientDist.data.datasets[0].data = newData;
        charts.patientDist.update();
    }
}

// Utility functions
function formatNumber(num) {
    return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function generateTimeLabels() {
    const labels = [];
    for (let i = 0; i < 24; i++) {
        labels.push(`${i}:00`);
    }
    return labels;
}

function generateDateLabels(days) {
    const labels = [];
    const date = new Date();
    for (let i = days - 1; i >= 0; i--) {
        const d = new Date(date);
        d.setDate(d.getDate() - i);
        labels.push(d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }));
    }
    return labels;
}

function generateRandomData(count, min, max) {
    const data = [];
    for (let i = 0; i < count; i++) {
        data.push(Math.floor(Math.random() * (max - min + 1)) + min);
    }
    return data;
}

function updateLastUpdateTime() {
    document.getElementById('lastUpdate').textContent = new Date().toLocaleTimeString();
}

function showNotification(message, type) {
    // This would show a toast notification
    console.log(`${type}: ${message}`);
}

// Handle alert filter change
document.getElementById('alertFilter')?.addEventListener('change', loadAlerts);
