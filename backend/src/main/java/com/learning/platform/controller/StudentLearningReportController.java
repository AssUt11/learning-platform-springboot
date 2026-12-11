package com.learning.platform.controller;

import com.learning.platform.common.Result;
import com.learning.platform.service.CurrentUserService;
import com.learning.platform.service.StudentLearningReportService;
import java.util.Map;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/learning/report")
public class StudentLearningReportController {
    private final CurrentUserService users;
    private final StudentLearningReportService reports;

    public StudentLearningReportController(CurrentUserService users, StudentLearningReportService reports) {
        this.users = users;
        this.reports = reports;
    }

    @GetMapping
    public Result<Map<String, Object>> report(@RequestHeader(value="Authorization", required=false) String authorization,
        @RequestParam(defaultValue="7") int days) {
        long userId = ((Number) users.requireLearner(authorization).get("id")).longValue();
        return Result.success(reports.report(userId, days));
    }
}
