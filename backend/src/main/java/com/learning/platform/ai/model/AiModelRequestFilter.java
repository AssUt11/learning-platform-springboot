package com.learning.platform.ai.model;

import java.io.IOException;
import javax.servlet.*;
import javax.servlet.http.*;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

@Component
public class AiModelRequestFilter extends OncePerRequestFilter {
    @Override protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
        throws ServletException, IOException {
        String selected = request.getHeader("X-AI-Model");
        // Malformed selections are rejected by the AI endpoint; ordinary login/navigation stays usable.
        if (selected != null && !selected.matches("[A-Za-z0-9_-]{1,200}")) {
            response.setStatus(400); response.setContentType("application/json;charset=UTF-8");
            response.getWriter().write("{\"code\":400,\"message\":\"模型选择无效，请重新选择。\"}"); return;
        }
        try { AiModelContext.withModel(selected, () -> { chain.doFilter(request, response); return null; }); }
        catch (ServletException | IOException error) { throw error; }
        catch (Exception error) { throw new ServletException(error); }
    }
}
