package com.securise.guardmanagement.utils

import android.content.Context
import java.io.File

object ExcelCsvExporter {
    /**
     * Generates an Excel-compatible SpreadsheetML (.xls) or CSV file cleanly with
     * zero heavy POI bloat so mobile builds stay fast and lightweight.
     */
    fun exportCsv(
        context: Context,
        fileName: String,
        headers: List<String>,
        rows: List<List<String>>
    ): File {
        val sb = StringBuilder()
        fun esc(value: String): String =
            "\"${value.replace("\"", "\"\"")}\""

        sb.append(headers.joinToString(",") { esc(it) }).append('\n')
        rows.forEach { row ->
            sb.append(row.joinToString(",") { esc(it) }).append('\n')
        }

        val dir = File(context.filesDir, "exports").apply { mkdirs() }
        val file = File(dir, if (fileName.endsWith(".csv")) fileName else "$fileName.csv")
        file.writeText(sb.toString())
        return file
    }

    fun exportExcelXml(
        context: Context,
        fileName: String,
        sheetName: String,
        headers: List<String>,
        rows: List<List<String>>
    ): File {
        fun xmlEsc(v: String) = v
            .replace("&", "&amp;")
            .replace("<", "&lt;")
            .replace(">", "&gt;")
            .replace("\"", "&quot;")

        val sb = StringBuilder()
        sb.append("""<?xml version="1.0"?>""")
        sb.append("""<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">""")
        sb.append("""<Worksheet ss:Name="${xmlEsc(sheetName)}"><Table>""")
        sb.append("<Row>")
        headers.forEach { h ->
            sb.append("""<Cell><Data ss:Type="String">${xmlEsc(h)}</Data></Cell>""")
        }
        sb.append("</Row>")
        rows.forEach { r ->
            sb.append("<Row>")
            r.forEach { c ->
                sb.append("""<Cell><Data ss:Type="String">${xmlEsc(c)}</Data></Cell>""")
            }
            sb.append("</Row>")
        }
        sb.append("</Table></Worksheet></Workbook>")

        val dir = File(context.filesDir, "exports").apply { mkdirs() }
        val out = File(dir, if (fileName.endsWith(".xls")) fileName else "$fileName.xls")
        out.writeText(sb.toString())
        return out
    }
}
