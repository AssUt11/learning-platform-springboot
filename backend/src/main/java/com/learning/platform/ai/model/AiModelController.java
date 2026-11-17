package com.learning.platform.ai.model;

import com.learning.platform.service.CurrentUserService;
import java.util.Map;
import javax.servlet.http.HttpServletRequest;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController @RequestMapping("/api/ai/models")
public class AiModelController {
    private final CurrentUserService users;
    private final AiModelCatalog catalog;
    public AiModelController(CurrentUserService users, AiModelCatalog catalog) { this.users = users; this.catalog = catalog; }
    @GetMapping public ResponseEntity<Map<String, Object>> list(@RequestHeader(value="Authorization", required=false) String auth, HttpServletRequest request) {
        users.requireLogin(auth);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(catalog.list(request));
    }
    @PostMapping("/{id}/start") public ResponseEntity<Map<String, Object>> start(@RequestHeader(value="Authorization", required=false) String auth, @PathVariable String id, HttpServletRequest request) {
        users.requireLogin(auth);
        return ResponseEntity.accepted().cacheControl(CacheControl.noStore()).body(catalog.start(request, id));
    }
}
