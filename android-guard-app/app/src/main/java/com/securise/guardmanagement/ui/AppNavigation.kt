package com.securise.guardmanagement.ui

import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.securise.guardmanagement.model.*
import com.securise.guardmanagement.ui.screens.*
import java.time.LocalDate
import java.time.LocalTime

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AppNavigation() {
    val navController = rememberNavController()
    val backStack by navController.currentBackStackEntryAsState()
    val currentRouteName = backStack?.destination?.route ?: AppModuleRoute.LOGIN.route
    val currentRoute = AppModuleRoute.entries.firstOrNull { it.route == currentRouteName }
        ?: AppModuleRoute.DASHBOARD

    var profile by remember {
        mutableStateOf(
            GuardProfile(
                uid = "guard_01",
                empCode = "SEC-101",
                name = "Duty Officer",
                email = "guard@securise.in",
                role = "guard",
                branchId = "hq_branch",
                designation = "Security Guard",
                assignedDutyHours = 8.0
            )
        )
    }

    val defaultBranch = remember {
        BranchSite(
            id = "hq_branch",
            name = "SECURISE HQ Site",
            code = "HQ-01",
            address = "Operations Hub",
            lat = 28.6139,
            lng = 77.2090,
            radiusMeters = 200.0,
            qrToken = "SEC-HQ-QR-2026"
        )
    }

    val attendance = remember {
        mutableStateListOf(
            AttendanceEntry("a1", "guard_01", "SEC-101", "Duty Officer", defaultBranch.id, LocalDate.now().toString(), "08:00", "", "selfie", "in_duty", defaultBranch.lat, defaultBranch.lng, true, 8.0, 0)
        )
    }
    val patrols = remember { mutableStateListOf<PatrolEntry>() }
    val incidents = remember { mutableStateListOf<IncidentEntry>() }
    val dailyReports = remember { mutableStateListOf<Pair<String, String>>() }
    val siteVisits = remember { mutableStateListOf<Pair<String, String>>() }
    val surpriseVisits = remember { mutableStateListOf<Pair<String, String>>() }
    val shifts = remember { mutableStateListOf<ShiftEntry>() }
    val leaves = remember { mutableStateListOf<LeaveEntry>() }
    val clients = remember { mutableStateListOf<ClientSocietyEntry>() }
    val societies = remember { mutableStateListOf<ClientSocietyEntry>() }
    val visitors = remember { mutableStateListOf<VisitorPassEntry>() }
    val notifications = remember {
        mutableStateListOf("Shift Reminder" to "Complete perimeter QR patrol every 2 hours.")
    }
    val salarySlips = remember {
        mutableStateListOf(
            SalarySlip("sal1", "SEC-101", "Duty Officer", "Dec 2026", 22.0, 4, 18000.0, 2500.0, 1200.0, 19300.0, "processed")
        )
    }
    val documents = remember {
        mutableStateListOf(
            DocumentTrainingEntry("d1", "Aadhaar & Police Verification", "Document", "verified", "2026-12-01"),
            DocumentTrainingEntry("d2", "PSARA Guard License", "Document", "active", "2026-11-15")
        )
    }
    val trainings = remember {
        mutableStateListOf(
            DocumentTrainingEntry("t1", "Fire Safety & Evacuation Drill", "Training", "completed", "2026-10-12"),
            DocumentTrainingEntry("t2", "Gate Pass & Visitor Etiquette", "Training", "assigned", "2026-12-10")
        )
    }

    Scaffold(
        topBar = {
            if (currentRoute != AppModuleRoute.LOGIN) {
                TopAppBar(
                    title = { Text(currentRoute.title) },
                    navigationIcon = {
                        if (currentRoute != AppModuleRoute.DASHBOARD) {
                            IconButton(onClick = { navController.popBackStack() }) {
                                Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                            }
                        }
                    },
                    actions = {
                        if (currentRoute != AppModuleRoute.EMERGENCY_SOS) {
                            IconButton(onClick = { navController.navigate(AppModuleRoute.EMERGENCY_SOS.route) }) {
                                Icon(
                                    Icons.Default.Warning,
                                    contentDescription = "Emergency SOS",
                                    tint = MaterialTheme.colorScheme.error
                                )
                            }
                        }
                    }
                )
            }
        }
    ) { padding ->
        NavHost(
            navController = navController,
            startDestination = AppModuleRoute.LOGIN.route,
            modifier = Modifier.padding(padding)
        ) {
            composable(AppModuleRoute.LOGIN.route) {
                LoginScreen(onSignedIn = { signed ->
                    profile = signed
                    navController.navigate(AppModuleRoute.DASHBOARD.route) {
                        popUpTo(AppModuleRoute.LOGIN.route) { inclusive = true }
                    }
                })
            }
            composable(AppModuleRoute.DASHBOARD.route) {
                DashboardScreen(
                    profile = profile,
                    attendanceCount = attendance.size,
                    patrolCount = patrols.size,
                    incidentCount = incidents.size,
                    visitorCount = visitors.size,
                    onNavigate = { navController.navigate(it.route) }
                )
            }
            composable(AppModuleRoute.ATTENDANCE.route) {
                AttendanceScreen(profile, defaultBranch, attendance) { attendance.add(0, it) }
            }
            composable(AppModuleRoute.GPS_PATROL.route) {
                GpsPatrolScreen(defaultBranch, patrols, profile.name) { patrols.add(0, it) }
            }
            composable(AppModuleRoute.QR_PATROL.route) {
                SimpleOpsLogScreen(
                    "QR Patrol Scan", "Scan or enter checkpoint QR code",
                    "Checkpoint QR Code", "Observation Notes", "Verify QR Patrol",
                    patrols.filter { it.mode == "QR" }.map { it.checkpointName to it.notes }
                ) { code, notes ->
                    patrols.add(0, PatrolEntry("qr_${System.currentTimeMillis()}", profile.uid, profile.name, defaultBranch.id, code, "QR", code, defaultBranch.lat, defaultBranch.lng, true, notes, LocalTime.now().toString().take(5)))
                }
            }
            composable(AppModuleRoute.SITE_VISIT.route) {
                SimpleOpsLogScreen(
                    "Site Visit Report", "Log client & site inspection visits",
                    "Client / Site Name", "Discussion & Action Items", "Log Site Visit",
                    siteVisits
                ) { h, b -> siteVisits.add(0, h to b) }
            }
            composable(AppModuleRoute.INCIDENT_REPORT.route) {
                SimpleOpsLogScreen(
                    "Incident Report", "Record security breaches, damage, or safety events",
                    "Incident Title", "Severity & Description", "Submit Incident",
                    incidents.map { it.title to it.description }
                ) { t, d ->
                    incidents.add(0, IncidentEntry("inc_${System.currentTimeMillis()}", defaultBranch.id, profile.name, "high", t, d))
                }
            }
            composable(AppModuleRoute.DAILY_REPORT.route) {
                SimpleOpsLogScreen(
                    "Daily Report", "Shift handover and daily summary log",
                    "Shift Summary Title", "Key Observations", "Submit Daily Report",
                    dailyReports
                ) { h, b -> dailyReports.add(0, h to b) }
            }
            composable(AppModuleRoute.NIGHT_SURPRISE_VISIT.route) {
                SimpleOpsLogScreen(
                    "Night Surprise Visit", "Log unannounced night checks & alertness status",
                    "Site / Guard Post", "Alertness, Uniform & Findings", "Log Surprise Check",
                    surpriseVisits
                ) { h, b -> surpriseVisits.add(0, h to b) }
            }
            composable(AppModuleRoute.FIELD_OFFICER_APP.route) {
                SimpleOpsLogScreen(
                    "Field Officer Supervision", "Quick multi-site supervision notes",
                    "Assigned Site", "Supervisor Inspection Notes", "Save Field Note",
                    siteVisits
                ) { h, b -> siteVisits.add(0, "FO: $h" to b) }
            }
            composable(AppModuleRoute.PHOTO_UPLOAD.route) {
                PhotoUploadScreen { url ->
                    dailyReports.add(0, "Evidence Photo Captured" to url)
                }
            }
            composable(AppModuleRoute.EMERGENCY_SOS.route) {
                EmergencySosScreen(defaultBranch, profile.name)
            }
            composable(AppModuleRoute.NOTIFICATIONS.route) {
                NotificationsScreen(notifications)
            }
            composable(AppModuleRoute.SHIFT_MANAGEMENT.route) {
                ShiftManagementScreen(shifts) { shifts.add(0, it) }
            }
            composable(AppModuleRoute.LEAVE_MANAGEMENT.route) {
                LeaveManagementScreen(leaves, profile.name) { leaves.add(0, it) }
            }
            composable(AppModuleRoute.SALARY.route) {
                SalaryScreen(salarySlips)
            }
            composable(AppModuleRoute.GUARD_PROFILE.route) {
                GuardProfileScreen(profile)
            }
            composable(AppModuleRoute.DOCUMENTS.route) {
                DocumentsTrainingScreen("Guard Documents", documents)
            }
            composable(AppModuleRoute.TRAINING.route) {
                DocumentsTrainingScreen("Training & Certifications", trainings)
            }
            composable(AppModuleRoute.CLIENT_MANAGEMENT.route) {
                ClientSocietyScreen("Client Management", clients) { clients.add(0, it) }
            }
            composable(AppModuleRoute.SOCIETY_MANAGEMENT.route) {
                ClientSocietyScreen("Society Management", societies) { societies.add(0, it) }
            }
            composable(AppModuleRoute.VISITOR_MANAGEMENT.route) {
                VisitorManagementScreen(
                    visitors,
                    onCreate = { visitors.add(0, it) },
                    onUpdateStatus = { id, status ->
                        val idx = visitors.indexOfFirst { it.id == id }
                        if (idx >= 0) {
                            val now = LocalTime.now().toString().take(5)
                            visitors[idx] = visitors[idx].copy(
                                status = status,
                                checkInTime = if (status == "checked_in") now else visitors[idx].checkInTime,
                                checkOutTime = if (status == "checked_out") now else visitors[idx].checkOutTime
                            )
                        }
                    }
                )
            }
            composable(AppModuleRoute.VISITOR_PASS.route) {
                VisitorPassQrScreen(visitors.firstOrNull())
            }
            composable(AppModuleRoute.CCTV_CHECKLIST.route) {
                ChecklistScreen(
                    "CCTV Checklist",
                    listOf("All cameras online & recording", "DVR/NVR storage > 20% free", "Night IR LEDs working", "Gate & perimeter blind spots clear", "Date/time sync verified")
                ) { done, total, note -> notifications.add(0, "CCTV Check ($done/$total)" to note) }
            }
            composable(AppModuleRoute.AUDIT_CHECKLIST.route) {
                ChecklistScreen(
                    "Security Audit Checklist",
                    listOf("Guards in proper uniform", "Visitor register updated", "Emergency exits unobstructed", "Fire extinguishers valid", "Patrol QR checkpoints intact")
                ) { done, total, note -> notifications.add(0, "Audit Check ($done/$total)" to note) }
            }
            composable(AppModuleRoute.ADMIN_PANEL.route) {
                AdminPanelScreen(defaultBranch, 12, visitors.count { it.status == "pending" }, incidents.size) {
                    navController.navigate(it.route)
                }
            }
            composable(AppModuleRoute.REPORTS.route) {
                ReportsExportScreen(defaultBranch, attendance, patrols, visitors)
            }
            composable(AppModuleRoute.ANALYTICS.route) {
                AnalyticsScreen(attendance.size, patrols.size, incidents.size, visitors.size)
            }
            composable(AppModuleRoute.SETTINGS.route) {
                SettingsScreen {
                    navController.navigate(AppModuleRoute.LOGIN.route) {
                        popUpTo(0) { inclusive = true }
                    }
                }
            }
        }
    }
}
