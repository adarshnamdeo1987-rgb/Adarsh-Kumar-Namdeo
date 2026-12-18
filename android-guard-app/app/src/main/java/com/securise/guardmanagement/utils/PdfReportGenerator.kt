package com.securise.guardmanagement.utils

import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.Paint
import android.graphics.pdf.PdfDocument
import androidx.core.content.FileProvider
import com.securise.guardmanagement.model.AttendanceEntry
import com.securise.guardmanagement.model.HolidayCalendar
import java.io.File
import java.io.FileOutputStream

object PdfReportGenerator {
    fun generateAttendancePdf(
        context: Context,
        branchName: String,
        dateLabel: String,
        entries: List<AttendanceEntry>
    ): File {
        val doc = PdfDocument()
        val pageInfo = PdfDocument.PageInfo.Builder(842, 595, 1).create() // A4 Landscape
        val page = doc.startPage(pageInfo)
        val canvas = page.canvas

        val titlePaint = Paint().apply {
            color = Color.rgb(15, 23, 42)
            textSize = 18f
            isFakeBoldText = true
        }
        val subPaint = Paint().apply {
            color = Color.rgb(71, 85, 105)
            textSize = 11f
        }
        val headerBg = Paint().apply { color = Color.rgb(15, 23, 42) }
        val headerText = Paint().apply {
            color = Color.WHITE
            textSize = 10f
            isFakeBoldText = true
        }
        val bodyPaint = Paint().apply {
            color = Color.rgb(30, 41, 59)
            textSize = 9.5f
        }

        canvas.drawText("SECURISE SERVICES — ATTENDANCE REGISTER", 32f, 40f, titlePaint)
        canvas.drawText(
            "Branch: $branchName  |  Date: $dateLabel  |  Codes: P=Present, A=Absent, L=Late, H=Half Day, PH=Paid Holiday (26 Jan, 1 May, 15 Aug, 2 Oct)",
            32f,
            58f,
            subPaint
        )

        var y = 84f
        canvas.drawRect(32f, y - 14f, 810f, y + 6f, headerBg)
        canvas.drawText("Emp ID", 40f, y, headerText)
        canvas.drawText("Guard Name", 110f, y, headerText)
        canvas.drawText("Date", 280f, y, headerText)
        canvas.drawText("Punch In", 370f, y, headerText)
        canvas.drawText("Punch Out", 450f, y, headerText)
        canvas.drawText("Duty Hrs", 535f, y, headerText)
        canvas.drawText("Code", 615f, y, headerText)
        canvas.drawText("Remarks", 675f, y, headerText)

        y += 20f
        entries.take(24).forEach { e ->
            val code = HolidayCalendar.resolveAttendanceCode(
                dateStr = e.dateStr,
                checkIn = e.checkInTime,
                checkOut = e.checkOutTime,
                status = e.status,
                workedMinutes = e.workedMinutes,
                assignedHours = e.assignedDutyHours
            )
            val holiday = HolidayCalendar.getHoliday(e.dateStr)
            val remark = holiday?.let { "Paid Holiday: ${it.name}" } ?: code.label

            canvas.drawText(e.empCode.ifBlank { "-" }, 40f, y, bodyPaint)
            canvas.drawText(e.empName.take(24), 110f, y, bodyPaint)
            canvas.drawText(e.dateStr, 280f, y, bodyPaint)
            canvas.drawText(e.checkInTime.ifBlank { "-" }, 370f, y, bodyPaint)
            canvas.drawText(e.checkOutTime.ifBlank { "On Duty" }, 450f, y, bodyPaint)
            canvas.drawText("${e.assignedDutyHours}h", 535f, y, bodyPaint)
            canvas.drawText(code.name, 615f, y, bodyPaint)
            canvas.drawText(remark.take(26), 675f, y, bodyPaint)
            y += 18f
        }

        doc.finishPage(page)

        val dir = File(context.cacheDir, "reports").apply { mkdirs() }
        val outFile = File(dir, "attendance_${branchName.replace(" ", "_")}_${System.currentTimeMillis()}.pdf")
        FileOutputStream(outFile).use { doc.writeTo(it) }
        doc.close()
        return outFile
    }

    fun generateGenericReportPdf(
        context: Context,
        title: String,
        subtitle: String,
        rows: List<List<String>>
    ): File {
        val doc = PdfDocument()
        val pageInfo = PdfDocument.PageInfo.Builder(595, 842, 1).create()
        val page = doc.startPage(pageInfo)
        val canvas = page.canvas

        val titlePaint = Paint().apply {
            color = Color.rgb(15, 23, 42)
            textSize = 16f
            isFakeBoldText = true
        }
        val bodyPaint = Paint().apply {
            color = Color.rgb(30, 41, 59)
            textSize = 9.5f
        }

        canvas.drawText("SECURISE SERVICES — $title", 32f, 42f, titlePaint)
        canvas.drawText(subtitle, 32f, 60f, bodyPaint)

        var y = 88f
        rows.take(36).forEach { row ->
            canvas.drawText(row.joinToString("  |  ").take(92), 32f, y, bodyPaint)
            y += 18f
        }

        doc.finishPage(page)
        val dir = File(context.cacheDir, "reports").apply { mkdirs() }
        val outFile = File(dir, "${title.lowercase().replace(" ", "_")}_${System.currentTimeMillis()}.pdf")
        FileOutputStream(outFile).use { doc.writeTo(it) }
        doc.close()
        return outFile
    }

    fun shareFile(context: Context, file: File, mimeType: String) {
        val uri = FileProvider.getUriForFile(
            context,
            "${context.packageName}.fileprovider",
            file
        )
        val intent = Intent(Intent.ACTION_SEND).apply {
            type = mimeType
            putExtra(Intent.EXTRA_STREAM, uri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        context.startActivity(Intent.createChooser(intent, "Share Report"))
    }
}
