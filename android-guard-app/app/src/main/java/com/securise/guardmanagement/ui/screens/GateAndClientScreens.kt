package com.securise.guardmanagement.ui.screens

import android.graphics.Bitmap
import android.graphics.Color as AndroidColor
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.google.zxing.BarcodeFormat
import com.google.zxing.qrcode.QRCodeWriter
import com.securise.guardmanagement.model.ChecklistItem
import com.securise.guardmanagement.model.ClientSocietyEntry
import com.securise.guardmanagement.model.VisitorPassEntry

@Composable
fun ClientSocietyScreen(
    title: String,
    entries: List<ClientSocietyEntry>,
    onAdd: (ClientSocietyEntry) -> Unit
) {
    var name by remember { mutableStateOf("") }
    var contact by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }

    Column(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        OutlinedTextField(name, { name = it }, label = { Text("Name") }, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(contact, { contact = it }, label = { Text("Contact Person") }, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(phone, { phone = it }, label = { Text("Phone Number") }, modifier = Modifier.fillMaxWidth())
        Button(
            modifier = Modifier.fillMaxWidth(),
            enabled = name.isNotBlank(),
            onClick = {
                onAdd(
                    ClientSocietyEntry(
                        id = "cs_${System.currentTimeMillis()}",
                        name = name,
                        contactPerson = contact,
                        phone = phone
                    )
                )
                name = ""; contact = ""; phone = ""
            }
        ) { Text("Add Entry") }
        LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(entries) { e ->
                Card(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(12.dp)) {
                        Text(e.name, fontWeight = FontWeight.SemiBold)
                        Text("${e.contactPerson} · ${e.phone} · ${e.activeGuards} guards", style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
        }
    }
}

@Composable
fun VisitorManagementScreen(
    passes: List<VisitorPassEntry>,
    onCreate: (VisitorPassEntry) -> Unit,
    onUpdateStatus: (String, String) -> Unit
) {
    var name by remember { mutableStateOf("") }
    var purpose by remember { mutableStateOf("") }
    var host by remember { mutableStateOf("") }

    Column(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("Visitor, Vendor & Delivery Gate Log", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        OutlinedTextField(name, { name = it }, label = { Text("Visitor Name") }, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(purpose, { purpose = it }, label = { Text("Purpose") }, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(host, { host = it }, label = { Text("Concern Person / Flat") }, modifier = Modifier.fillMaxWidth())
        Button(
            modifier = Modifier.fillMaxWidth(),
            enabled = name.isNotBlank(),
            onClick = {
                val id = "vp_${System.currentTimeMillis()}"
                onCreate(
                    VisitorPassEntry(
                        id = id,
                        visitorName = name,
                        purpose = purpose,
                        hostName = host,
                        qrCode = "SEC-GP-${id.takeLast(5).uppercase()}",
                        status = "approved"
                    )
                )
                name = ""; purpose = ""; host = ""
            }
        ) { Text("Create Approved Visitor Pass") }
        LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(passes) { vp ->
                Card(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("${vp.visitorName} · ${vp.qrCode}", fontWeight = FontWeight.SemiBold)
                        Text("${vp.purpose} · Host: ${vp.hostName} · Status: ${vp.status.uppercase()}", style = MaterialTheme.typography.bodySmall)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            if (vp.status == "approved") {
                                Button(onClick = { onUpdateStatus(vp.id, "checked_in") }) { Text("Check In") }
                            }
                            if (vp.status == "checked_in") {
                                OutlinedButton(onClick = { onUpdateStatus(vp.id, "checked_out") }) { Text("Check Out") }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun VisitorPassQrScreen(pass: VisitorPassEntry?) {
    val qrContent = pass?.qrCode ?: "SEC-GP-DEMO"
    val bitmap = remember(qrContent) { generateQrBitmap(qrContent, 420) }

    Column(
        Modifier.fillMaxSize().padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        Text("DIGITAL VISITOR PASS", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
        Spacer(Modifier.height(12.dp))
        bitmap?.let {
            Image(bitmap = it.asImageBitmap(), contentDescription = "Visitor QR Pass", modifier = Modifier.size(220.dp))
        }
        Spacer(Modifier.height(12.dp))
        Text(qrContent, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        pass?.let {
            Text("${it.visitorName} · ${it.purpose}", style = MaterialTheme.typography.bodyMedium)
            Text("Host: ${it.hostName} · Status: ${it.status.uppercase()}", style = MaterialTheme.typography.bodySmall)
        }
    }
}

private fun generateQrBitmap(text: String, size: Int): Bitmap? = runCatching {
    val matrix = QRCodeWriter().encode(text, BarcodeFormat.QR_CODE, size, size)
    val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.RGB_565)
    for (x in 0 until size) {
        for (y in 0 until size) {
            bmp.setPixel(x, y, if (matrix.get(x, y)) AndroidColor.BLACK else AndroidColor.WHITE)
        }
    }
    bmp
}.getOrNull()

@Composable
fun ChecklistScreen(
    title: String,
    initialItems: List<String>,
    onSubmit: (Int, Int, String) -> Unit
) {
    val states = remember {
        mutableStateListOf<ChecklistItem>().apply {
            initialItems.forEachIndexed { idx, label -> add(ChecklistItem("chk_$idx", label)) }
        }
    }
    var notes by remember { mutableStateOf("") }
    var submittedMsg by remember { mutableStateOf("") }

    Column(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        LazyColumn(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            items(states.size) { i ->
                val item = states[i]
                Card(Modifier.fillMaxWidth()) {
                    Row(
                        Modifier.padding(horizontal = 12.dp, vertical = 8.dp).fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Checkbox(
                            checked = item.checked,
                            onCheckedChange = { checked -> states[i] = item.copy(checked = checked) }
                        )
                        Text(item.label, style = MaterialTheme.typography.bodyMedium)
                    }
                }
            }
        }
        OutlinedTextField(notes, { notes = it }, label = { Text("Audit / CCTV Remarks") }, modifier = Modifier.fillMaxWidth())
        Button(
            modifier = Modifier.fillMaxWidth(),
            onClick = {
                val done = states.count { it.checked }
                onSubmit(done, states.size, notes)
                submittedMsg = "Submitted $done/${states.size} verified items."
            }
        ) { Text("Submit Checklist") }
        if (submittedMsg.isNotBlank()) Text(submittedMsg, color = MaterialTheme.colorScheme.primary)
    }
}
