package com.learning.platform.controller;

import com.learning.platform.common.Result;
import com.learning.platform.service.CurrentUserService;
import com.learning.platform.service.StudentLearningDashboardService;
import java.util.Map;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/learning/dashboard")
public class StudentLearningDashboardController {
    private final CurrentUserService users;
    private final StudentLearningDashboardService dashboard;
    public StudentLearningDashboardController(CurrentUserService users, StudentLearningDashboardService dashboard) {
        this.users = users; this.dashboard = dashboard;
    }
    @GetMapping
    public Result<Map<String,Object>> dashboard(@RequestHeader(value="Authorization",required=false) String authorization,
            @RequestParam(defaultValue="7") int days) {
        long userId = ((Number)users.requireLearner(authorization).get("id")).longValue();
        return Result.success(dashboard.dashboard(userId, days));
    }
}
