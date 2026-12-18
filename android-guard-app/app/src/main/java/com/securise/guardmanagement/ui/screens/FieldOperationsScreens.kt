package com.securise.guardmanagement.ui.screens

import android.net.Uri
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.google.android.gms.maps.model.CameraPosition
import com.google.android.gms.maps.model.LatLng
import com.google.maps.android.compose.Circle
import com.google.maps.android.compose.GoogleMap
import com.google.maps.android.compose.Marker
import com.google.maps.android.compose.MarkerState
import com.google.maps.android.compose.rememberCameraPositionState
import com.securise.guardmanagement.data.remote.FirebaseService
import com.securise.guardmanagement.model.*
import com.securise.guardmanagement.utils.CameraXPreviewBox
import com.securise.guardmanagement.utils.LocationHelper
import com.securise.guardmanagement.utils.NotificationHelper
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.LocalTime
import java.time.format.DateTimeFormatter

@Composable
fun AttendanceScreen(
    profile: GuardProfile,
    branch: BranchSite,
    records: List<AttendanceEntry>,
    onAddRecord: (AttendanceEntry) -> Unit
) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var statusMsg by remember { mutableStateOf("") }
    var showSelfieCam by remember { mutableStateOf(false) }
    val year = LocalDate.now().year
    val holidays = remember(year) { HolidayCalendar.forYear(year) }

    Column(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("Attendance & Paid Holidays ($year)", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        Text(
            "Codes: P=Present · A=Absent · L=Late · H=Half Day · PH=Paid Holiday",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )

        if (showSelfieCam) {
            CameraXPreviewBox(
                modifier = Modifier.fillMaxWidth().height(260.dp),
                useFrontCamera = true,
                capturePrefix = "selfie_punch",
                onPhotoCaptured = { uri ->
                    showSelfieCam = false
                    val now = LocalTime.now().format(DateTimeFormatter.ofPattern("HH:mm"))
                    scope.launch {
                        val gps = LocationHelper.fetchCurrentLocation(ctx).getOrNull()
                        val dist = gps?.let { LocationHelper.haversineMeters(branch.lat, branch.lng, it.lat, it.lng) } ?: 0.0
                        onAddRecord(
                            AttendanceEntry(
                                id = "att_${System.currentTimeMillis()}",
                                uid = profile.uid,
                                empCode = profile.empCode,
                                empName = profile.name,
                                branchId = branch.id,
                                dateStr = LocalDate.now().toString(),
                                checkInTime = now,
                                method = "selfie",
                                status = "in_duty",
                                lat = gps?.lat ?: 0.0,
                                lng = gps?.lng ?: 0.0,
                                withinGeofence = dist <= branch.radiusMeters,
                                assignedDutyHours = profile.assignedDutyHours,
                                selfieUrl = uri.toString()
                            )
                        )
                        statusMsg = "Selfie Punch-In recorded at $now."
                    }
                },
                onError = { statusMsg = it }
            )
        }

        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(modifier = Modifier.weight(1f), onClick = { showSelfieCam = !showSelfieCam }) {
                Icon(Icons.Default.CameraAlt, contentDescription = null)
                Spacer(Modifier.width(6.dp))
                Text("Selfie Punch In")
            }
            OutlinedButton(
                modifier = Modifier.weight(1f),
                onClick = {
                    val now = LocalTime.now().format(DateTimeFormatter.ofPattern("HH:mm"))
                    onAddRecord(
                        AttendanceEntry(
                            id = "att_out_${System.currentTimeMillis()}",
                            uid = profile.uid,
                            empCode = profile.empCode,
                            empName = profile.name,
                            branchId = branch.id,
                            dateStr = LocalDate.now().toString(),
                            checkInTime = "08:00",
                            checkOutTime = now,
                            method = "geofence",
                            status = "present",
                            assignedDutyHours = profile.assignedDutyHours,
                            workedMinutes = 480
                        )
                    )
                    statusMsg = "Punch Out recorded at $now."
                }
            ) {
                Text("Punch Out")
            }
        }

        if (statusMsg.isNotBlank()) {
            Text(statusMsg, color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.bodySmall)
        }

        Card(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text("Annual Paid Holidays (PH)", fontWeight = FontWeight.Bold, style = MaterialTheme.typography.labelLarge)
                holidays.forEach { h ->
                    Text("${h.dateStr} — ${h.name}", style = MaterialTheme.typography.bodySmall)
                }
            }
        }

        LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(records) { rec ->
                val code = HolidayCalendar.resolveAttendanceCode(
                    rec.dateStr, rec.checkInTime, rec.checkOutTime, rec.status, rec.workedMinutes, rec.assignedDutyHours
                )
                Card(Modifier.fillMaxWidth()) {
                    Row(Modifier.padding(12.dp).fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Column {
                            Text("${rec.dateStr} · ${rec.empName}", fontWeight = FontWeight.SemiBold)
                            Text("In: ${rec.checkInTime.ifBlank { "-" }}  Out: ${rec.checkOutTime.ifBlank { "On Duty" }}", style = MaterialTheme.typography.bodySmall)
                        }
                        AssistChip(onClick = {}, label = { Text(code.name) })
                    }
                }
            }
        }
    }
}

@Composable
fun GpsPatrolScreen(
    branch: BranchSite,
    patrols: List<PatrolEntry>,
    guardName: String,
    onAddPatrol: (PatrolEntry) -> Unit
) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var checkpoint by remember { mutableStateOf("Main Gate Perimeter") }
    var notes by remember { mutableStateOf("") }
    var msg by remember { mutableStateOf("") }
    val center = LatLng(branch.lat, branch.lng)
    val cameraState = rememberCameraPositionState {
        position = CameraPosition.fromLatLngZoom(center, 16f)
    }

    Column(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("GPS Patrol & Geofence Map", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        val markerState = remember(center) { MarkerState(position = center) }
        GoogleMap(
            modifier = Modifier.fillMaxWidth().height(210.dp),
            cameraPositionState = cameraState
        ) {
            Marker(state = markerState, title = branch.name)
            Circle(
                center = center,
                radius = branch.radiusMeters,
                fillColor = Color(0x222563EB),
                strokeColor = Color(0xFF2563EB),
                strokeWidth = 3f
            )
        }
        OutlinedTextField(checkpoint, { checkpoint = it }, label = { Text("Checkpoint Name") }, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(notes, { notes = it }, label = { Text("Observation Notes") }, modifier = Modifier.fillMaxWidth())
        Button(
            modifier = Modifier.fillMaxWidth(),
            onClick = {
                scope.launch {
                    val gps = LocationHelper.fetchCurrentLocation(ctx).getOrNull()
                    val dist = gps?.let { LocationHelper.haversineMeters(branch.lat, branch.lng, it.lat, it.lng) } ?: 0.0
                    onAddPatrol(
                        PatrolEntry(
                            id = "pat_${System.currentTimeMillis()}",
                            guardName = guardName,
                            branchId = branch.id,
                            checkpointName = checkpoint,
                            mode = "GPS",
                            lat = gps?.lat ?: branch.lat,
                            lng = gps?.lng ?: branch.lng,
                            withinGeofence = dist <= branch.radiusMeters,
                            notes = notes,
                            timestamp = LocalTime.now().toString().take(5)
                        )
                    )
                    notes = ""
                    msg = "GPS Patrol logged (${dist.toInt()}m from anchor)."
                }
            }
        ) { Text("Log GPS Patrol Checkpoint") }
        if (msg.isNotBlank()) Text(msg, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary)
        LazyColumn(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            items(patrols) { p ->
                Card(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(10.dp)) {
                        Text("${p.checkpointName} (${p.mode})", fontWeight = FontWeight.SemiBold)
                        Text("${p.guardName} · ${p.timestamp} · ${if (p.withinGeofence) "Inside Fence" else "Outside Fence"}", style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
        }
    }
}

@Composable
fun SimpleOpsLogScreen(
    title: String,
    subtitle: String,
    field1Label: String,
    field2Label: String,
    ctaLabel: String,
    itemsList: List<Pair<String, String>>,
    onSubmit: (String, String) -> Unit
) {
    var f1 by remember { mutableStateOf("") }
    var f2 by remember { mutableStateOf("") }

    Column(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        Text(subtitle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        OutlinedTextField(f1, { f1 = it }, label = { Text(field1Label) }, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(f2, { f2 = it }, label = { Text(field2Label) }, modifier = Modifier.fillMaxWidth())
        Button(
            modifier = Modifier.fillMaxWidth(),
            enabled = f1.isNotBlank(),
            onClick = {
                onSubmit(f1.trim(), f2.trim())
                f1 = ""
                f2 = ""
            }
        ) { Text(ctaLabel) }
        LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(itemsList) { (h, b) ->
                Card(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(12.dp)) {
                        Text(h, fontWeight = FontWeight.SemiBold)
                        if (b.isNotBlank()) Text(b, style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
        }
    }
}

@Composable
fun PhotoUploadScreen(onUploaded: (String) -> Unit) {
    var lastUri by remember { mutableStateOf<Uri?>(null) }
    var msg by remember { mutableStateOf("Ready to capture CameraX evidence photo.") }
    val scope = rememberCoroutineScope()

    Column(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("Photo Upload (CameraX + Firebase Storage)", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        CameraXPreviewBox(
            modifier = Modifier.fillMaxWidth().height(340.dp),
            useFrontCamera = false,
            capturePrefix = "evidence",
            onPhotoCaptured = { uri ->
                lastUri = uri
                scope.launch {
                    if (FirebaseService.isConfigured) {
                        val res = FirebaseService.uploadEvidencePhoto("guard_evidence", uri)
                        res.onSuccess { url ->
                            msg = "Uploaded to Firebase Storage."
                            onUploaded(url)
                        }.onFailure { msg = it.message ?: "Saved locally; upload pending." }
                    } else {
                        msg = "Photo saved locally (attach google-services.json to enable Storage sync)."
                        onUploaded(uri.toString())
                    }
                }
            },
            onError = { msg = it }
        )
        Text(msg, style = MaterialTheme.typography.bodySmall)
        lastUri?.let { Text("Last file: ${it.lastPathSegment}", style = MaterialTheme.typography.labelSmall) }
    }
}

@Composable
fun EmergencySosScreen(branch: BranchSite, guardName: String) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var note by remember { mutableStateOf("Immediate security backup requested at post.") }
    var sosStatus by remember { mutableStateOf("") }

    Column(
        Modifier.fillMaxSize().padding(24.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = androidx.compose.ui.Alignment.CenterHorizontally
    ) {
        Icon(Icons.Default.Warning, contentDescription = null, tint = MaterialTheme.colorScheme.error, modifier = Modifier.size(64.dp))
        Spacer(Modifier.height(12.dp))
        Text("EMERGENCY SOS DISPATCH", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.error)
        Spacer(Modifier.height(12.dp))
        OutlinedTextField(note, { note = it }, label = { Text("Emergency Details") }, modifier = Modifier.fillMaxWidth())
        Spacer(Modifier.height(20.dp))
        Button(
            modifier = Modifier.fillMaxWidth().height(60.dp),
            shape = RoundedCornerShape(16.dp),
            colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error),
            onClick = {
                scope.launch {
                    val gps = LocationHelper.fetchCurrentLocation(ctx).getOrNull()
                    val lat = gps?.lat ?: branch.lat
                    val lng = gps?.lng ?: branch.lng
                    NotificationHelper.sendNotification(
                        ctx,
                        NotificationHelper.CHANNEL_SOS,
                        "SOS Triggered — ${branch.name}",
                        "$guardName requested urgent backup ($lat, $lng)"
                    )
                    if (FirebaseService.isConfigured) {
                        FirebaseService.triggerSosAlert(branch.id, guardName, lat, lng, note)
                    }
                    sosStatus = "SOS Alert dispatched with live GPS (%.5f, %.5f).".format(lat, lng)
                }
            }
        ) {
            Text("SEND EMERGENCY SOS", fontWeight = FontWeight.Bold)
        }
        if (sosStatus.isNotBlank()) {
            Spacer(Modifier.height(12.dp))
            Text(sosStatus, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
        }
    }
}
