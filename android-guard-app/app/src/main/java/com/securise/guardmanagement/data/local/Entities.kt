package com.securise.guardmanagement.data.local

import androidx.room.Entity
import androidx.room.PrimaryKey

@Entity(tableName = "sync_queue")
data class SyncQueueEntity(
    @PrimaryKey val id: String,
    val collection: String,
    val payloadJson: String,
    val label: String,
    val createdAtIso: String,
    val synced: Boolean = false
)

@Entity(tableName = "attendance_cache")
data class AttendanceEntity(
    @PrimaryKey val id: String,
    val uid: String,
    val empCode: String,
    val empName: String,
    val branchId: String,
    val dateStr: String,
    val checkInTime: String,
    val checkOutTime: String,
    val method: String,
    val status: String,
    val lat: Double,
    val lng: Double,
    val withinGeofence: Boolean,
    val assignedDutyHours: Double,
    val workedMinutes: Int
)

@Entity(tableName = "patrol_cache")
data class PatrolEntity(
    @PrimaryKey val id: String,
    val guardName: String,
    val branchId: String,
    val checkpointName: String,
    val mode: String,
    val lat: Double,
    val lng: Double,
    val withinGeofence: Boolean,
    val notes: String,
    val timestamp: String
)

@Entity(tableName = "incident_cache")
data class IncidentEntity(
    @PrimaryKey val id: String,
    val branchId: String,
    val reportedBy: String,
    val severity: String,
    val title: String,
    val description: String,
    val status: String,
    val timestamp: String
)

@Entity(tableName = "visitor_cache")
data class VisitorEntity(
    @PrimaryKey val id: String,
    val branchId: String,
    val passType: String,
    val visitorName: String,
    val phone: String,
    val purpose: String,
    val qrCode: String,
    val status: String,
    val checkInTime: String,
    val checkOutTime: String
)

@Entity(tableName = "checklist_cache")
data class ChecklistEntity(
    @PrimaryKey val id: String,
    val checklistType: String, // CCTV or AUDIT
    val siteName: String,
    val completedCount: Int,
    val totalCount: Int,
    val notes: String,
    val submittedAt: String
)
