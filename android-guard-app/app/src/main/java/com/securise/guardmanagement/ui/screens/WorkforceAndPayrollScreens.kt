package com.securise.guardmanagement.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.securise.guardmanagement.model.*

@Composable
fun ShiftManagementScreen(shifts: List<ShiftEntry>, onAddShift: (ShiftEntry) -> Unit) {
    var title by remember { mutableStateOf("Day Gate Shift") }
    var guard by remember { mutableStateOf("") }
    var hours by remember { mutableStateOf("8") }

    Column(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("Shift Management", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        OutlinedTextField(title, { title = it }, label = { Text("Shift Title") }, modifier = Modifier.fillMaxWidth())
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(guard, { guard = it }, label = { Text("Assigned Guard") }, modifier = Modifier.weight(1f))
            OutlinedTextField(hours, { hours = it }, label = { Text("Duty Hrs") }, modifier = Modifier.width(100.dp))
        }
        Button(
            modifier = Modifier.fillMaxWidth(),
            enabled = guard.isNotBlank(),
            onClick = {
                onAddShift(
                    ShiftEntry(
                        id = "sh_${System.currentTimeMillis()}",
                        title = title,
                        guardName = guard,
                        dutyHours = hours.toDoubleOrNull() ?: 8.0
                    )
                )
                guard = ""
            }
        ) { Text("Assign Shift") }
        LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(shifts) { s ->
                Card(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(12.dp)) {
                        Text("${s.title} · ${s.guardName}", fontWeight = FontWeight.SemiBold)
                        Text("${s.startTime}–${s.endTime} (${s.dutyHours}h duty)", style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
        }
    }
}

@Composable
fun LeaveManagementScreen(leaves: List<LeaveEntry>, guardName: String, onApply: (LeaveEntry) -> Unit) {
    var type by remember { mutableStateOf("casual") }
    var dates by remember { mutableStateOf("2026-12-20 to 2026-12-21") }
    var reason by remember { mutableStateOf("") }

    Column(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("Leave Management", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        OutlinedTextField(type, { type = it }, label = { Text("Leave Type (casual/sick/earned)") }, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(dates, { dates = it }, label = { Text("Date Range") }, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(reason, { reason = it }, label = { Text("Reason") }, modifier = Modifier.fillMaxWidth())
        Button(
            modifier = Modifier.fillMaxWidth(),
            enabled = reason.isNotBlank(),
            onClick = {
                val parts = dates.split(" to ")
                onApply(
                    LeaveEntry(
                        id = "lv_${System.currentTimeMillis()}",
                        guardName = guardName,
                        leaveType = type,
                        startDate = parts.getOrNull(0) ?: dates,
                        endDate = parts.getOrNull(1) ?: dates,
                        reason = reason
                    )
                )
                reason = ""
            }
        ) { Text("Submit Leave Request") }
        LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(leaves) { lv ->
                Card(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(12.dp)) {
                        Text("${lv.guardName} · ${lv.leaveType.uppercase()} (${lv.status})", fontWeight = FontWeight.SemiBold)
                        Text("${lv.startDate} → ${lv.endDate} · ${lv.reason}", style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
        }
    }
}

@Composable
fun SalaryScreen(slips: List<SalarySlip>) {
    LazyColumn(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item {
            Text("Salary & Payroll Slips", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
            Text("Includes Paid Holidays (PH) and Half-Day duty hours adjustments.", style = MaterialTheme.typography.bodySmall)
        }
        items(slips) { s ->
            Card(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text("${s.guardName} (${s.empCode}) · ${s.monthStr}", fontWeight = FontWeight.Bold)
                    Text("Present: ${s.presentDays}d · PH: ${s.paidHolidayDays}d", style = MaterialTheme.typography.bodySmall)
                    Text("Basic: ₹${s.basicPay} · Allow: ₹${s.allowances} · Ded: ₹${s.deductions}", style = MaterialTheme.typography.bodySmall)
                    Text("Net Pay: ₹${s.netPay}", fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                }
            }
        }
    }
}

@Composable
fun GuardProfileScreen(profile: GuardProfile) {
    Column(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("Guard Profile", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        Card(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(profile.name, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                Text("Employee ID: ${profile.empCode}")
                Text("Designation: ${profile.designation}")
                Text("Role: ${profile.role.uppercase()}")
                Text("Email: ${profile.email}")
                Text("Phone: ${profile.phone.ifBlank { "-" }}")
                Text("Assigned Duty Hours: ${profile.assignedDutyHours} hrs/day")
                Text("Account Status: ${profile.status.uppercase()}")
            }
        }
    }
}

@Composable
fun DocumentsTrainingScreen(title: String, items: List<DocumentTrainingEntry>) {
    LazyColumn(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item {
            Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        }
        items(items) { doc ->
            Card(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(12.dp)) {
                    Text(doc.title, fontWeight = FontWeight.SemiBold)
                    Text("${doc.category} · ${doc.status.uppercase()} · Updated ${doc.updatedAt}", style = MaterialTheme.typography.bodySmall)
                }
            }
        }
    }
}
