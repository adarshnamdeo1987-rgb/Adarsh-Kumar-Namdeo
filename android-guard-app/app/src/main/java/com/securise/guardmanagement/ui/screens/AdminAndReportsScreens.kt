package com.securise.guardmanagement.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.securise.guardmanagement.model.*
import com.securise.guardmanagement.utils.ExcelCsvExporter
import com.securise.guardmanagement.utils.PdfReportGenerator
import java.time.LocalDate

@Composable
fun AdminPanelScreen(
    branch: BranchSite,
    guardCount: Int,
    pendingVisitors: Int,
    openIncidents: Int,
    onOpenModule: (AppModuleRoute) -> Unit
) {
    Column(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("Admin Control Panel", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        Card(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("Active Site: ${branch.name} (${branch.code})", fontWeight = FontWeight.Bold)
                Text("Active Guards: $guardCount")
                Text("Pending Gate Passes: $pendingVisitors")
                Text("Open Incidents: $openIncidents")
            }
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(modifier = Modifier.weight(1f), onClick = { onOpenModule(AppModuleRoute.REPORTS) }) {
                Text("Reports")
            }
            OutlinedButton(modifier = Modifier.weight(1f), onClick = { onOpenModule(AppModuleRoute.ANALYTICS) }) {
                Text("Analytics")
            }
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(modifier = Modifier.weight(1f), onClick = { onOpenModule(AppModuleRoute.SHIFT_MANAGEMENT) }) {
                Text("Shifts")
            }
            OutlinedButton(modifier = Modifier.weight(1f), onClick = { onOpenModule(AppModuleRoute.AUDIT_CHECKLIST) }) {
                Text("Audits")
            }
        }
    }
}

@Composable
fun ReportsExportScreen(
    branch: BranchSite,
    attendance: List<AttendanceEntry>,
    patrols: List<PatrolEntry>,
    visitors: List<VisitorPassEntry>
) {
    val ctx = LocalContext.current
    var reportDate by remember { mutableStateOf(LocalDate.now().toString()) }
    var status by remember { mutableStateOf("") }

    Column(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("Reports (PDF & Excel Export)", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        OutlinedTextField(reportDate, { reportDate = it }, label = { Text("Report Date (YYYY-MM-DD)") }, modifier = Modifier.fillMaxWidth())
        Text(
            "Attendance PDF exports assigned branch staff in P / A / L / H / PH codes including Paid Holidays (26 Jan, 1 May, 15 Aug, 2 Oct).",
            style = MaterialTheme.typography.bodySmall
        )
        Button(
            modifier = Modifier.fillMaxWidth(),
            onClick = {
                val pdf = PdfReportGenerator.generateAttendancePdf(ctx, branch.name, reportDate, attendance)
                PdfReportGenerator.shareFile(ctx, pdf, "application/pdf")
                status = "Generated ${pdf.name}"
            }
        ) { Text("Generate & Share Attendance PDF") }

        OutlinedButton(
            modifier = Modifier.fillMaxWidth(),
            onClick = {
                val xls = ExcelCsvExporter.exportExcelXml(
                    context = ctx,
                    fileName = "attendance_${branch.code}_$reportDate.xls",
                    sheetName = "Attendance",
                    headers = listOf("Emp ID", "Name", "Date", "In", "Out", "Code"),
                    rows = attendance.map { a ->
                        val code = HolidayCalendar.resolveAttendanceCode(a.dateStr, a.checkInTime, a.checkOutTime, a.status, a.workedMinutes, a.assignedDutyHours)
                        listOf(a.empCode, a.empName, a.dateStr, a.checkInTime, a.checkOutTime, code.name)
                    }
                )
                PdfReportGenerator.shareFile(ctx, xls, "application/vnd.ms-excel")
                status = "Generated ${xls.name}"
            }
        ) { Text("Export Attendance Excel (.xls)") }

        OutlinedButton(
            modifier = Modifier.fillMaxWidth(),
            onClick = {
                val csv = ExcelCsvExporter.exportCsv(
                    context = ctx,
                    fileName = "gate_visitors_$reportDate.csv",
                    headers = listOf("Pass Code", "Visitor", "Purpose", "Status", "In", "Out"),
                    rows = visitors.map { v -> listOf(v.qrCode, v.visitorName, v.purpose, v.status, v.checkInTime, v.checkOutTime) }
                )
                PdfReportGenerator.shareFile(ctx, csv, "text/csv")
                status = "Exported ${csv.name}"
            }
        ) { Text("Export Visitor Gate Pass CSV") }

        OutlinedButton(
            modifier = Modifier.fillMaxWidth(),
            onClick = {
                val pdf = PdfReportGenerator.generateGenericReportPdf(
                    ctx,
                    "PATROL REPORT",
                    "Branch: ${branch.name} | Date: $reportDate",
                    patrols.map { listOf(it.timestamp, it.guardName, it.checkpointName, it.mode, if (it.withinGeofence) "OK" else "OUT") }
                )
                PdfReportGenerator.shareFile(ctx, pdf, "application/pdf")
                status = "Generated ${pdf.name}"
            }
        ) { Text("Generate Patrol Report PDF") }

        if (status.isNotBlank()) Text(status, color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.bodySmall)
    }
}

@Composable
fun AnalyticsScreen(
    attendanceCount: Int,
    patrolCount: Int,
    incidentCount: Int,
    visitorCount: Int
) {
    val maxVal = listOf(attendanceCount, patrolCount, incidentCount, visitorCount, 1).max().toFloat()
    val metrics = listOf(
        "Attendance Logs" to attendanceCount,
        "Patrol Scans" to patrolCount,
        "Incident Reports" to incidentCount,
        "Visitor Passes" to visitorCount
    )

    Column(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Text("Operations Analytics", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        metrics.forEach { (label, value) ->
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text(label, fontWeight = FontWeight.Medium)
                    Text(value.toString(), fontWeight = FontWeight.Bold)
                }
                Box(
                    Modifier
                        .fillMaxWidth()
                        .height(14.dp)
                        .background(MaterialTheme.colorScheme.surfaceVariant, RoundedCornerShape(8.dp))
                ) {
                    Box(
                        Modifier
                            .fillMaxWidth((value / maxVal).coerceIn(0.05f, 1f))
                            .fillMaxHeight()
                            .background(MaterialTheme.colorScheme.primary, RoundedCornerShape(8.dp))
                    )
                }
            }
        }
    }
}
