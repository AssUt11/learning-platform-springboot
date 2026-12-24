package com.learning.platform.controller;

import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import com.learning.platform.exception.*;
import com.learning.platform.service.*;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class StudentLearningDashboardControllerTest {
    @Test void alwaysUsesAuthenticatedAccountAndRejectsAnonymousRequests() throws Exception {
        var users=mock(CurrentUserService.class);
        var service=mock(StudentLearningDashboardService.class);
        when(users.requireLearner("Bearer student-token")).thenReturn(Map.of("id",7L,"role","student"));
        when(users.requireLearner(null)).thenThrow(new BusinessException(401,"请先登录"));
        when(service.dashboard(7,30)).thenReturn(Map.of("period",30));
        var mvc=MockMvcBuilders.standaloneSetup(new StudentLearningDashboardController(users,service)).setControllerAdvice(new GlobalExceptionHandler()).build();
        mvc.perform(get("/api/learning/dashboard?days=30&userId=8").header("Authorization","Bearer student-token"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.period").value(30));
        verify(service).dashboard(7,30); verifyNoMoreInteractions(service);
        mvc.perform(get("/api/learning/dashboard")).andExpect(status().isUnauthorized());
    }
}
