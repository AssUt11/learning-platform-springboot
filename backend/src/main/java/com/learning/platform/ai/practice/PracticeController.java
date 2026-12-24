package com.learning.platform.ai.practice;

import com.learning.platform.common.Result;
import com.learning.platform.service.CurrentUserService;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/practice")
public class PracticeController {

    private final PracticeService practice;
    private final CurrentUserService users;
    private final AssessmentGenerationService assessments;

    public PracticeController(PracticeService practice, CurrentUserService users, AssessmentGenerationService assessments) {
        this.practice = practice;
        this.users = users;
        this.assessments = assessments;
    }

    @GetMapping("/courses/{courseId}/lessons/{lessonId}/latest")
    public Result<Map<String, Object>> latest(
        @RequestHeader(value = "Authorization", required = false) String auth,
        @PathVariable long courseId,
        @PathVariable long lessonId
    ) {
        return Result.success(practice.latest(userId(auth), courseId, lessonId));
    }

    @PostMapping("/courses/{courseId}/lessons/{lessonId}/generate")
    public Result<Map<String, Object>> generate(
        @RequestHeader(value = "Authorization", required = false) String auth,
        @PathVariable long courseId,
        @PathVariable long lessonId
    ) {
        return Result.success(practice.generate(userId(auth), courseId, lessonId));
    }

    @PostMapping("/{quizId}/submit")
    public Result<Map<String, Object>> submit(
        @RequestHeader(value = "Authorization", required = false) String auth,
        @PathVariable String quizId,
        @RequestBody Submission body
    ) {
        return Result.success(practice.submit(userId(auth), quizId, body.answers()));
    }

    public record Submission(List<Integer> answers) {}

    @GetMapping("/courses/{courseId}/lessons/{lessonId}/reinforcement")
    public Result<Map<String, Object>> reinforcement(@RequestHeader(value = "Authorization", required = false) String auth, @PathVariable long courseId, @PathVariable long lessonId) {
        return Result.success(practice.reinforcementState(userId(auth), courseId, lessonId));
    }

    @PostMapping("/courses/{courseId}/lessons/{lessonId}/reinforcement/generate")
    public Result<Map<String, Object>> generateReinforcement(@RequestHeader(value = "Authorization", required = false) String auth, @PathVariable long courseId, @PathVariable long lessonId) {
        return Result.success(practice.generateReinforcement(userId(auth), courseId, lessonId));
    }

    @GetMapping("/courses/{courseId}/assessment")
    public Result<Map<String, Object>> assessment(
        @RequestHeader(value = "Authorization", required = false) String auth,
        @PathVariable long courseId,
        @RequestParam(required = false) Long chapterId,
        @RequestParam(defaultValue = "adaptive") String mode
    ) {
        return Result.success(assessments.state(userId(auth), courseId, new AssessmentScope(chapterId, mode)));
    }

    @PostMapping("/courses/{courseId}/assessment/generate")
    public Result<Map<String, Object>> generateAssessment(
        @RequestHeader(value = "Authorization", required = false) String auth,
        @PathVariable long courseId,
        @RequestBody(required = false) AssessmentRequest body
    ) {
        return Result.success(assessments.start(userId(auth), courseId, body == null ? null : body.difficulty(), body == null ? null : body.questionCount(), body == null ? null : body.focusQuestion(), new AssessmentScope(body == null ? null : body.chapterId(), body == null ? null : body.mode())));
    }

    public record AssessmentRequest(String difficulty, Integer questionCount, String focusQuestion, Long chapterId, String mode) {}

    @PostMapping("/courses/{courseId}/assessment/generations/{generationId}/retry")
    public Result<Map<String,Object>> retryAssessment(
        @RequestHeader(value="Authorization",required=false) String auth,
        @PathVariable long courseId,@PathVariable String generationId
    ) { return Result.success(assessments.retry(userId(auth),courseId,generationId)); }

    @GetMapping("/courses/{courseId}/smart/latest")
    public Result<Map<String, Object>> smartLatest(
        @RequestHeader(value = "Authorization", required = false) String auth,
        @PathVariable long courseId
    ) {
        return Result.success(practice.smartLatest(userId(auth), courseId));
    }

    @PostMapping("/courses/{courseId}/smart/generate")
    public Result<Map<String, Object>> generateSmart(
        @RequestHeader(value = "Authorization", required = false) String auth,
        @PathVariable long courseId
    ) {
        return Result.success(practice.generateSmart(userId(auth), courseId));
    }

    private long userId(String auth) {
        return ((Number) users.requireLearner(auth).get("id")).longValue();
    }
}
