package com.learning.platform.ai.practice;

import com.learning.platform.exception.BusinessException;

/** A course test is isolated by its published chapter and generation method. */
public record AssessmentScope(Long chapterId, String mode) {
    public AssessmentScope {
        if (chapterId != null && chapterId <= 0) throw new BusinessException(400, "请选择有效的章节。");
        mode = mode == null || mode.isBlank() ? "adaptive" : mode;
        if (!mode.equals("normal") && !mode.equals("adaptive")) throw new BusinessException(400, "出题方式只能是常规出题或按学习情况出题。");
    }
    public long chapterKey() { return chapterId == null ? 0 : chapterId; }
    public boolean adaptive() { return mode.equals("adaptive"); }
}
