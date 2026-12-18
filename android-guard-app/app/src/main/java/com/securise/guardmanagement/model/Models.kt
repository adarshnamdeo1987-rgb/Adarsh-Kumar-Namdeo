package com.securise.guardmanagement.model

import java.time.LocalDate

enum class UserRole(val label: String) {
    ADMIN("Admin"),
    HR("HR"),
    BRANCH_MANAGER("Branch Manager"),
    FIELD_OFFICER("Field Officer"),
    SUPERVISOR("Supervisor"),
    GUARD("Security Guard"),
    CLIENT("Client")
}

enum class AttendanceCode(val label: String) {
    P("Present"),
    A("Absent"),
    L("Late Coming"),
    H("Half Day"),
    PH("Paid Holiday")
}

data class PaidHoliday(
    val monthDay: String,
    val name: String,
    val dateStr: String
)

object HolidayCalendar {
    val recurringHolidays = listOf(
        "01-26" to "Republic Day",
        "05-01" to "Labor Day",
        "08-15" to "Independence Day",
        "10-02" to "Gandhi Jayanti"
    )

    fun forYear(year: Int): List<PaidHoliday> =
        recurringHolidays.map { (md, name) ->
            PaidHoliday(md, name, "$year-$md")
        }

    fun getHoliday(dateStr: String): PaidHoliday? {
        if (dateStr.length < 10) return null
        val md = dateStr.substring(5, 10)
        val match = recurringHolidays.firstOrNull { it.first == md } ?: return null
        return PaidHoliday(md, match.second, dateStr.substring(0, 10))
    }

    fun resolveAttendanceCode(
        dateStr: String,
        checkIn: String?,
        checkOut: String?,
        status: String?,
        workedMinutes: Int?,
        assignedHours: Double = 8.0
    ): AttendanceCode {
        if (getHoliday(dateStr) != null) return AttendanceCode.PH
        return when (status?.lowercase()) {
            "absent" -> AttendanceCode.A
            "late" -> AttendanceCode.L
            "half_day" -> AttendanceCode.H
            else -> {
                if (checkIn.isNullOrBlank()) {
                    if (dateStr > LocalDate.now().toString()) AttendanceCode.P else AttendanceCode.A
                } else if (!checkOut.isNullOrBlank() && workedMinutes != null) {
                    val targetMins = (assignedHours * 60).toInt()
                    val halfMins = (assignedHours * 30).toInt()
                    when {
                        workedMinutes >= targetMins -> AttendanceCode.P
                        workedMinutes >= halfMins -> AttendanceCode.H
                        else -> AttendanceCode.A
                    }
                } else {
                    AttendanceCode.P
                }
            }
        }
    }
}

data class GuardProfile(
    val uid: String = "",
    val empCode: String = "",
    val name: String = "",
    val email: String = "",
    val phone: String = "",
    val role: String = "guard",
    val branchId: String = "",
    val designation: String = "Security Guard",
    val assignedDutyHours: Double = 8.0,
    val baseSalary: Double = 0.0,
    val status: String = "active"
)

data class BranchSite(
    val id: String = "",
    val name: String = "",
    val code: String = "",
    val address: String = "",
    val lat: Double = 0.0,
    val lng: Double = 0.0,
    val radiusMeters: Double = 150.0,
    val qrToken: String = ""
)

data class AttendanceEntry(
    val id: String = "",
    val uid: String = "",
    val empCode: String = "",
    val empName: String = "",
    val branchId: String = "",
    val dateStr: String = "",
    val checkInTime: String = "",
    val checkOutTime: String = "",
    val method: String = "selfie",
    val status: String = "in_duty",
    val lat: Double = 0.0,
    val lng: Double = 0.0,
    val withinGeofence: Boolean = true,
    val assignedDutyHours: Double = 8.0,
    val workedMinutes: Int = 0,
    val selfieUrl: String = ""
)

data class PatrolEntry(
    val id: String = "",
    val guardUid: String = "",
    val guardName: String = "",
    val branchId: String = "",
    val checkpointName: String = "",
    val mode: String = "GPS", // GPS or QR
    val qrCode: String = "",
    val lat: Double = 0.0,
    val lng: Double = 0.0,
    val withinGeofence: Boolean = true,
    val notes: String = "",
    val timestamp: String = ""
)

data class IncidentEntry(
    val id: String = "",
    val branchId: String = "",
    val reportedBy: String = "",
    val severity: String = "medium", // low, medium, high, critical
    val title: String = "",
    val description: String = "",
    val photoUrl: String = "",
    val status: String = "open",
    val timestamp: String = ""
)

data class VisitorPassEntry(
    val id: String = "",
    val branchId: String = "",
    val passType: String = "visitor", // visitor, vendor, delivery
    val visitorName: String = "",
    val phone: String = "",
    val company: String = "",
    val purpose: String = "",
    val hostName: String = "",
    val vehicleNo: String = "",
    val qrCode: String = "",
    val status: String = "pending", // pending, approved, checked_in, checked_out, declined
    val checkInTime: String = "",
    val checkOutTime: String = ""
)

data class ChecklistItem(
    val id: String,
    val label: String,
    val checked: Boolean = false,
    val remarks: String = ""
)

data class ShiftEntry(
    val id: String = "",
    val branchId: String = "",
    val title: String = "",
    val guardName: String = "",
    val startTime: String = "08:00",
    val endTime: String = "20:00",
    val dutyHours: Double = 12.0,
    val dateStr: String = ""
)

data class LeaveEntry(
    val id: String = "",
    val uid: String = "",
    val guardName: String = "",
    val leaveType: String = "casual",
    val startDate: String = "",
    val endDate: String = "",
    val reason: String = "",
    val status: String = "pending"
)

data class SalarySlip(
    val id: String = "",
    val empCode: String = "",
    val guardName: String = "",
    val monthStr: String = "",
    val presentDays: Double = 0.0,
    val paidHolidayDays: Int = 0,
    val basicPay: Double = 0.0,
    val allowances: Double = 0.0,
    val deductions: Double = 0.0,
    val netPay: Double = 0.0,
    val status: String = "processed"
)

data class ClientSocietyEntry(
    val id: String = "",
    val type: String = "society", // client or society
    val name: String = "",
    val contactPerson: String = "",
    val phone: String = "",
    val address: String = "",
    val activeGuards: Int = 0,
    val status: String = "active"
)

data class DocumentTrainingEntry(
    val id: String = "",
    val title: String = "",
    val category: String = "Document", // Document or Training
    val status: String = "verified",
    val updatedAt: String = ""
)

enum class AppModuleRoute(
    val route: String,
    val title: String,
    val group: String
) {
    LOGIN("login", "Login", "Core"),
    DASHBOARD("dashboard", "Dashboard", "Core"),
    ATTENDANCE("attendance", "Attendance", "Field Operations"),
    GPS_PATROL("gps_patrol", "GPS Patrol", "Field Operations"),
    QR_PATROL("qr_patrol", "QR Patrol", "Field Operations"),
    SITE_VISIT("site_visit", "Site Visit", "Field Operations"),
    INCIDENT_REPORT("incident_report", "Incident Report", "Field Operations"),
    DAILY_REPORT("daily_report", "Daily Report", "Field Operations"),
    PHOTO_UPLOAD("photo_upload", "Photo Upload", "Field Operations"),
    NIGHT_SURPRISE_VISIT("night_surprise_visit", "Night Surprise Visit", "Field Operations"),
    FIELD_OFFICER_APP("field_officer_app", "Field Officer App", "Field Operations"),
    EMERGENCY_SOS("emergency_sos", "Emergency SOS", "Safety"),
    NOTIFICATIONS("notifications", "Notifications", "Safety"),
    SHIFT_MANAGEMENT("shift_management", "Shift Management", "Workforce"),
    LEAVE_MANAGEMENT("leave_management", "Leave Management", "Workforce"),
    SALARY("salary", "Salary", "Workforce"),
    GUARD_PROFILE("guard_profile", "Guard Profile", "Workforce"),
    DOCUMENTS("documents", "Documents", "Workforce"),
    TRAINING("training", "Training", "Workforce"),
    CLIENT_MANAGEMENT("client_management", "Client Management", "Gate & Sites"),
    SOCIETY_MANAGEMENT("society_management", "Society Management", "Gate & Sites"),
    VISITOR_MANAGEMENT("visitor_management", "Visitor Management", "Gate & Sites"),
    VISITOR_PASS("visitor_pass", "Visitor Pass", "Gate & Sites"),
    CCTV_CHECKLIST("cctv_checklist", "CCTV Checklist", "Compliance"),
    AUDIT_CHECKLIST("audit_checklist", "Audit Checklist", "Compliance"),
    ADMIN_PANEL("admin_panel", "Admin Panel", "Administration"),
    REPORTS("reports", "Reports (PDF & Excel)", "Administration"),
    ANALYTICS("analytics", "Analytics", "Administration"),
    SETTINGS("settings", "Settings", "Administration")
}
