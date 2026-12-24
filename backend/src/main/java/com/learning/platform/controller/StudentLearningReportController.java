package com.learning.platform.controller;

import com.learning.platform.common.Result;
import com.learning.platform.service.CurrentUserService;
import com.learning.platform.service.StudentLearningReportService;
import com.learning.platform.service.StudentLearningReportExportService;
import org.springframework.http.*;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/learning/report")
public class StudentLearningReportController {
    private final CurrentUserService users;
    private final StudentLearningReportService reports;
    private final StudentLearningReportExportService exports;

    public StudentLearningReportController(CurrentUserService users, StudentLearningReportService reports, StudentLearningReportExportService exports) {
        this.users = users;
        this.reports = reports;
        this.exports = exports;
    }

    @GetMapping
    public Result<Map<String, Object>> report(@RequestHeader(value="Authorization", required=false) String authorization,
        @RequestParam(defaultValue="7") int days) {
        long userId = ((Number) users.requireLearner(authorization).get("id")).longValue();
        return Result.success(reports.report(userId, days));
    }

    @GetMapping("/download")
    public ResponseEntity<byte[]> download(@RequestHeader(value="Authorization", required=false) String authorization,
        @RequestParam(defaultValue="7") int days) throws Exception {
        var student = users.requireLearner(authorization);
        var report = reports.report(((Number)student.get("id")).longValue(), days);
        return ResponseEntity.ok().contentType(MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.wordprocessingml.document"))
            .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename("知度课堂-学情报告-" + report.get("endDate") + ".docx", StandardCharsets.UTF_8).build().toString())
            .cacheControl(CacheControl.noStore()).body(exports.export(student, report));
    }
}
