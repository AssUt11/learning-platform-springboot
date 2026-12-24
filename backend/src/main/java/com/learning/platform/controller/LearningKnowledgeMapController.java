package com.learning.platform.controller;

import com.learning.platform.common.Result;
import com.learning.platform.service.CourseKnowledgeMapService;
import com.learning.platform.service.CurrentUserService;
import com.learning.platform.service.StudentLearningPathService;
import java.util.Map;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/learning")
public class LearningKnowledgeMapController {
    private final CurrentUserService users;
    private final StudentLearningPathService paths;
    private final CourseKnowledgeMapService maps;

    public LearningKnowledgeMapController(CurrentUserService users, StudentLearningPathService paths, CourseKnowledgeMapService maps) {
        this.users = users;
        this.paths = paths;
        this.maps = maps;
    }

    @GetMapping("/knowledge-map")
    public Result<Map<String, Object>> map(
        @RequestHeader(value = "Authorization", required = false) String authorization,
        @RequestParam(required = false) String pathId, @RequestParam(required = false) Long courseId) {
        long userId = ((Number) users.requireLearner(authorization).get("id")).longValue();
        Map<String, Object> path = pathId == null || pathId.isBlank() ? paths.activeOrLatest(userId) : paths.get(userId, pathId);
        return Result.success(maps.build(userId, path, courseId));
    }
}
