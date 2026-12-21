package com.learning.platform.controller;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import com.learning.platform.exception.BusinessException;
import com.learning.platform.service.*;
import java.util.Map;
import org.junit.jupiter.api.Test;

class LearningKnowledgeMapControllerTest {
    @Test void onlyTheAuthenticatedOwnerCanReadPathAndProgress() {
        var users = mock(CurrentUserService.class);
        var paths = mock(StudentLearningPathService.class);
        var maps = mock(CourseKnowledgeMapService.class);
        var controller = new LearningKnowledgeMapController(users, paths, maps);
        when(users.requireLearner("Bearer current")).thenReturn(Map.of("id", 7L));
        when(paths.get(7L, "foreign-path")).thenThrow(new BusinessException(404, "学习路径不存在"));
        assertThrows(BusinessException.class, () -> controller.map("Bearer current", "foreign-path", 12L));
        verifyNoInteractions(maps);
        var owned = Map.<String, Object>of("available", true);
        when(paths.activeOrLatest(7L)).thenReturn(owned);
        controller.map("Bearer current", null, 12L);
        verify(maps).build(7L, owned, 12L);
    }
}
