package com.securise.guardmanagement.ui.screens

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.securise.guardmanagement.data.remote.FirebaseService
import com.securise.guardmanagement.model.AppModuleRoute
import com.securise.guardmanagement.model.GuardProfile
import kotlinx.coroutines.launch

@Composable
fun LoginScreen(
    onSignedIn: (GuardProfile) -> Unit
) {
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var status by remember { mutableStateOf("") }
    var loading by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    Surface(modifier = Modifier.fillMaxSize()) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(24.dp),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Icon(
                imageVector = Icons.Default.Security,
                contentDescription = "SECURISE Logo",
                tint = MaterialTheme.colorScheme.primary,
                modifier = Modifier.size(64.dp)
            )
            Spacer(Modifier.height(12.dp))
            Text(
                "SECURISE SERVICES",
                style = MaterialTheme.typography.headlineSmall,
                fontWeight = FontWeight.Bold
            )
            Text(
                "Security Guard & Field Operations",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            Spacer(Modifier.height(28.dp))

            OutlinedTextField(
                value = email,
                onValueChange = { email = it },
                label = { Text("Email or Guard Joining ID") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(12.dp))
            OutlinedTextField(
                value = password,
                onValueChange = { password = it },
                label = { Text("Password") },
                singleLine = true,
                visualTransformation = PasswordVisualTransformation(),
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(20.dp))

            Button(
                modifier = Modifier.fillMaxWidth().height(50.dp),
                shape = RoundedCornerShape(12.dp),
                enabled = !loading && email.isNotBlank(),
                onClick = {
                    loading = true
                    status = ""
                    scope.launch {
                        if (FirebaseService.isConfigured && email.contains("@")) {
                            val res = FirebaseService.signInWithEmail(email, password)
                            res.onSuccess { uid ->
                                onSignedIn(
                                    GuardProfile(
                                        uid = uid,
                                        empCode = "SEC-${uid.take(4).uppercase()}",
                                        name = email.substringBefore("@"),
                                        email = email,
                                        role = "guard"
                                    )
                                )
                            }.onFailure {
                                status = it.message ?: "Sign-in failed"
                            }
                        } else {
                            // Offline / Room-first local session when google-services.json is not yet attached
                            onSignedIn(
                                GuardProfile(
                                    uid = "local_${email.hashCode()}",
                                    empCode = email.uppercase().take(10),
                                    name = email.substringBefore("@").ifBlank { "Security Officer" },
                                    email = email,
                                    role = if (email.contains("admin", true)) "admin" else "guard"
                                )
                            )
                        }
                        loading = false
                    }
                }
            ) {
                Text(if (loading) "Signing In..." else "Sign In")
            }

            if (status.isNotBlank()) {
                Spacer(Modifier.height(12.dp))
                Text(status, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
            }
        }
    }
}

@Composable
fun DashboardScreen(
    profile: GuardProfile,
    attendanceCount: Int,
    patrolCount: Int,
    incidentCount: Int,
    visitorCount: Int,
    onNavigate: (AppModuleRoute) -> Unit
) {
    val modules = remember {
        AppModuleRoute.entries.filter {
            it != AppModuleRoute.LOGIN && it != AppModuleRoute.DASHBOARD
        }
    }
    val grouped = remember(modules) { modules.groupBy { it.group } }

    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Card(
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer),
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(Modifier.padding(16.dp)) {
                    Text(
                        "Welcome, ${profile.name}",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        "${profile.empCode} · ${profile.designation}",
                        style = MaterialTheme.typography.bodySmall
                    )
                    Spacer(Modifier.height(12.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        StatBadge("Attendance", attendanceCount.toString())
                        StatBadge("Patrols", patrolCount.toString())
                        StatBadge("Incidents", incidentCount.toString())
                        StatBadge("Visitors", visitorCount.toString())
                    }
                }
            }
        }

        grouped.forEach { (group, itemsInGroup) ->
            item {
                Text(
                    group,
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.padding(top = 6.dp)
                )
            }
            items(itemsInGroup.chunked(2)) { pair ->
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    pair.forEach { route ->
                        ElevatedCard(
                            modifier = Modifier
                                .weight(1f)
                                .clickable { onNavigate(route) },
                            shape = RoundedCornerShape(14.dp)
                        ) {
                            Row(
                                modifier = Modifier.padding(14.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Icon(
                                    imageVector = when (route) {
                                        AppModuleRoute.EMERGENCY_SOS -> Icons.Default.Warning
                                        AppModuleRoute.ATTENDANCE -> Icons.Default.Fingerprint
                                        AppModuleRoute.GPS_PATROL -> Icons.Default.Map
                                        AppModuleRoute.QR_PATROL -> Icons.Default.QrCodeScanner
                                        AppModuleRoute.REPORTS -> Icons.Default.PictureAsPdf
                                        AppModuleRoute.ANALYTICS -> Icons.Default.BarChart
                                        AppModuleRoute.SETTINGS -> Icons.Default.Settings
                                        else -> Icons.Default.Shield
                                    },
                                    contentDescription = route.title,
                                    tint = if (route == AppModuleRoute.EMERGENCY_SOS)
                                        MaterialTheme.colorScheme.error
                                    else MaterialTheme.colorScheme.primary
                                )
                                Text(
                                    route.title,
                                    style = MaterialTheme.typography.bodySmall,
                                    fontWeight = FontWeight.SemiBold
                                )
                            }
                        }
                    }
                    if (pair.size == 1) Spacer(Modifier.weight(1f))
                }
            }
        }
    }
}

@Composable
private fun StatBadge(label: String, value: String) {
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Text(value, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
        Text(label, style = MaterialTheme.typography.labelSmall)
    }
}

@Composable
fun NotificationsScreen(alerts: List<Pair<String, String>>) {
    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        item {
            Text("Notifications & Broadcasts", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        }
        items(alerts) { (title, body) ->
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(14.dp)) {
                    Text(title, fontWeight = FontWeight.Bold)
                    Spacer(Modifier.height(4.dp))
                    Text(body, style = MaterialTheme.typography.bodySmall)
                }
            }
        }
    }
}

@Composable
fun SettingsScreen(
    onSignOut: () -> Unit
) {
    var strictGeofence by remember { mutableStateOf(false) }
    var notificationsEnabled by remember { mutableStateOf(true) }
    var biometricEnabled by remember { mutableStateOf(true) }

    Column(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("Application Settings", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        Card(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                SettingToggle("Strict Geofence Punch-In", strictGeofence) { strictGeofence = it }
                SettingToggle("Push & SOS Notifications", notificationsEnabled) { notificationsEnabled = it }
                SettingToggle("Biometric / Face Check", biometricEnabled) { biometricEnabled = it }
            }
        }
        Text(
            "Firebase Project: gen-lang-client-0810041273\nFirestore DB: ai-studio-a77043ca-5363-44aa-b980-a8862d6b9f95",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        Spacer(Modifier.weight(1f))
        OutlinedButton(
            modifier = Modifier.fillMaxWidth().height(48.dp),
            onClick = {
                FirebaseService.signOut()
                onSignOut()
            }
        ) {
            Icon(Icons.AutoMirrored.Filled.Logout, contentDescription = null)
            Spacer(Modifier.width(8.dp))
            Text("Sign Out")
        }
    }
}

@Composable
private fun SettingToggle(label: String, checked: Boolean, onChange: (Boolean) -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Text(label, style = MaterialTheme.typography.bodyMedium)
        Switch(checked = checked, onCheckedChange = onChange)
    }
}
